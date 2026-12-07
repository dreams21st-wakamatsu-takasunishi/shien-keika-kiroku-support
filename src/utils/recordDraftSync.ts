// Device-local view position is not a change to a child's support record.
const localKeys = new Set(['updatedAt', 'currentStepIndex', 'activeChildId', 'childStepIds', '__cloudSync']);
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function canonical(v: unknown): string | undefined {
  return JSON.stringify(v, (_key, item) => plain(item) ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
}
export interface SharedDraftBase<T> { revision: number; payload: T }
export function withoutDraftSyncMetadata<T extends object>(value: T): T {
  const copy = { ...value } as T & { __cloudSync?: unknown }; delete copy.__cloudSync; return copy;
}
function content<T extends object>(value: T) {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !localKeys.has(key)));
}
export function sameDraftContent<T extends object>(left: T, right: T): boolean { return canonical(content(left)) === canonical(content(right)); }

export function sharedDraftFailure(error: unknown) {
  const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
  if (message.includes('DRAFT_CHILD_LOCKED')) return 'locked';
  if (message.includes('DRAFT_TAKEN_OVER') || message.includes('DRAFT_OWNED_BY_ANOTHER_RECORDER')) return 'taken-over';
  if (message.includes('DRAFT_MISSING')) return 'missing';
  if (message.includes('DRAFT_CONFLICT')) return 'conflict';
  return null;
}

type DraftVersion<T> = SharedDraftBase<T> & { updatedAt: string };
type DraftReceipt = Pick<DraftVersion<never>, 'revision' | 'updatedAt'>;

/** Keep the explicit local choice, but never retry over newly seen content. */
export async function savePreferredRecordDraft<T extends object>(options: {
  base: T | null;
  local: T;
  load: () => Promise<DraftVersion<T> | null>;
  write: (payload: T, expectedRevision: number) => Promise<DraftReceipt>;
  prepare: (payload: T) => T;
}): Promise<DraftVersion<T>> {
  const remote = await options.load();
  if (!remote) throw Error('DRAFT_MISSING');
  const result = reconcileRecordDraft(options.base, options.local, remote.payload);
  if (!result.dirty) return { ...remote, payload: result.payload };
  const payload = options.prepare(result.payload);
  try {
    return { ...await options.write(payload, remote.revision), payload };
  } catch (error) {
    if (sharedDraftFailure(error) !== 'conflict') throw error;
    const latest = await options.load();
    if (!latest) throw Error('DRAFT_MISSING');
    // The server may have applied the same content just before the response
    // was lost. Acknowledge it without creating a newer revision.
    if (sameDraftContent(payload, latest.payload)) return { ...latest, payload };
    if (latest.revision <= remote.revision || !sameDraftContent(remote.payload, latest.payload)) throw error;
    // The revision moved but the data is identical (e.g. another tab saved
    // the same input). Retry once, still with the latest guarded revision.
    return { ...await options.write(payload, latest.revision), payload };
  }
}

/** A missing source is never recreated. Recover into a separate guarded row. */
export async function recoverMissingRecordDraft<T extends { selectedChildIds: string[] }>(options: {
  payload: T;
  loadSource: () => Promise<DraftVersion<T> | null>;
  loadRecovery: () => Promise<DraftVersion<T> | null>;
  loadSavedChildIds: () => Promise<string[]>;
  createRecovery: () => Promise<unknown>;
}) {
  const source = await options.loadSource();
  if (source) return { kind: 'source-found' as const, source };
  const savedChildIds = new Set(await options.loadSavedChildIds());
  if (options.payload.selectedChildIds.some(id => savedChildIds.has(id))) return { kind: 'already-saved' as const };

  // Reuse the same recovery key after an uncertain response. If anyone has
  // since edited the new row, don't overwrite it or start another copy.
  const previous = await options.loadRecovery();
  if (previous) return sameDraftContent(options.payload, previous.payload)
    ? { kind: 'recovered' as const, draft: previous }
    : { kind: 'recovery-changed' as const };

  try {
    await options.createRecovery();
  } catch (error) {
    const failure = sharedDraftFailure(error);
    if (failure === 'locked' || failure === 'taken-over') throw error;
    const afterError = await options.loadRecovery();
    if (!afterError) throw error;
    return sameDraftContent(options.payload, afterError.payload)
      ? { kind: 'recovered' as const, draft: afterError }
      : { kind: 'recovery-changed' as const };
  }
  const verified = await options.loadRecovery();
  if (!verified) throw Error('DRAFT_RECOVERY_UNCONFIRMED');
  return sameDraftContent(options.payload, verified.payload)
    ? { kind: 'recovered' as const, draft: verified }
    : { kind: 'recovery-changed' as const };
}

export function reconcileRecordDraft<T extends object>(base: T | null, local: T, remote: T): { payload: T; conflicts: string[]; dirty: boolean } {
  const conflicts: string[] = [];
  const equal = (a: unknown, b: unknown) => canonical(a) === canonical(b);
  const merge = (before: unknown, here: unknown, there: unknown, path: string): unknown => {
    if (equal(here, there)) return here;
    if (equal(here, before)) return there;
    if (equal(there, before)) return here;
    // Missing objects may be independently extended. Deletion versus editing is
    // a conflict; never revive a removed child/answer or combine arbitrary arrays.
    if ((plain(before) || before === undefined) && plain(here) && plain(there)) {
      const result: Record<string, unknown> = {};
      for (const key of new Set([...Object.keys(plain(before) ? before : {}), ...Object.keys(here), ...Object.keys(there)])) {
        const value = merge(plain(before) ? before[key] : undefined, here[key], there[key], path ? `${path}.${key}` : key);
        if (value !== undefined) result[key] = value;
      }
      return result;
    }
    conflicts.push(path); return here;
  };
  let merged: Record<string, unknown>;
  if (!base) {
    if (!sameDraftContent(local, remote) && (local as { selectedChildIds?: string[] }).selectedChildIds?.length) conflicts.push('unknown-baseline');
    merged = conflicts.length ? content(local) : content(remote);
  } else merged = merge(content(base), content(local), content(remote), '') as Record<string, unknown>;
  const payload = { ...remote, ...merged } as T;
  for (const key of Object.keys(remote)) if (!localKeys.has(key) && !(key in merged)) delete (payload as Record<string, unknown>)[key];
  for (const key of localKeys) if (key !== '__cloudSync' && key !== 'updatedAt' && key in local) Object.assign(payload, { [key]: (local as Record<string, unknown>)[key] });
  const selection = (payload as { selectedChildIds?: string[] }).selectedChildIds;
  if (selection && !selection.includes((payload as { activeChildId?: string }).activeChildId || '')) {
    Object.assign(payload, { activeChildId: selection[0] || '', currentStepIndex: (remote as { currentStepIndex?: number }).currentStepIndex ?? 0 });
  }
  return { payload: withoutDraftSyncMetadata(payload), conflicts, dirty: !sameDraftContent(payload, remote) };
}
