import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileRecordDraft, recoverMissingRecordDraft, sameDraftContent, savePreferredRecordDraft, sharedDraftFailure } from './recordDraftSync';
const sample = () => ({ selectedChildIds: ['a','b'], activeChildId: 'a', currentStepIndex: 3, childStepIds: { a: 'attendance' },
  updatedAt: '2099-01-01', childDrafts: { a: { note: '', expression: '', values: ['出席'] }, b: { note: '', expression: '', values: [] as string[] } } });
test('another device content replaces a clean draft regardless of local clock, preserving local view', () => {
  const base=sample(), remote=sample(), local={...base,activeChildId:'b',currentStepIndex:5};remote.childDrafts.a.note='PCの入力';
  const result=reconcileRecordDraft(base,local,remote);
  assert.deepEqual(result.conflicts,[]);assert.equal(result.payload.childDrafts.a.note,'PCの入力');assert.equal(result.payload.activeChildId,'b');assert.equal(result.payload.currentStepIndex,5);assert.equal(result.dirty,false);
});
test('independent child or field edits merge without losing offline edits', () => {
  const base=sample(),local=sample(),remote=sample();local.childDrafts.b.note='タブレット';remote.childDrafts.a.expression='PC';
  const result=reconcileRecordDraft(base,local,remote);assert.deepEqual(result.conflicts,[]);assert.equal(result.payload.childDrafts.b.note,'タブレット');assert.equal(result.payload.childDrafts.a.expression,'PC');assert.equal(result.dirty,true);
});
test('same-field changes, deletion versus editing, and conflicting arrays require confirmation', () => {
  const base=sample(),local=sample(),remote=sample();local.childDrafts.a.note='タブレット';remote.childDrafts.a.note='PC';
  assert.deepEqual(reconcileRecordDraft(base,local,remote).conflicts,['childDrafts.a.note']);
  const deleted=sample() as any;delete deleted.childDrafts.a;
  assert.ok(reconcileRecordDraft(base,deleted,remote).conflicts.length);
  local.childDrafts.a.values=['欠席'];remote.childDrafts.a.values=['出席','別項目'];assert.ok(reconcileRecordDraft(base,local,remote).conflicts.includes('childDrafts.a.values'));
});
test('legacy local drafts never silently override unknown cloud edits; identical content is clean', () => {
  const local=sample(),remote=sample();remote.childDrafts.a.note='最新PC入力';
  assert.deepEqual(reconcileRecordDraft(null,local,remote).conflicts,['unknown-baseline']);
  assert.equal(reconcileRecordDraft(null,local,sample()).dirty,false);
});
test('navigation and object key order do not create a write or mask content changes', () => {
  const a=sample(),b={...a,currentStepIndex:9,updatedAt:'2000-01-01',__cloudSync:{revision:4}};
  assert.equal(sameDraftContent(a,b),true);b.childDrafts=structuredClone(a.childDrafts);b.childDrafts.a.note='新規';assert.equal(sameDraftContent(a,b),false);
});
test('removing the active child selects a remaining child instead of reviving it', () => {
  const base=sample(), remote=sample();remote.selectedChildIds=['b'];delete (remote.childDrafts as any).a;remote.activeChildId='b';
  const result=reconcileRecordDraft(base,sample(),remote);assert.deepEqual(result.conflicts,[]);assert.equal(result.payload.activeChildId,'b');assert.equal('a' in result.payload.childDrafts,false);
});

const version = (revision: number, payload: ReturnType<typeof sample>) => ({ revision, payload, updatedAt: '2026-12-07T09:00:00Z' });
const conflict = { message: 'DRAFT_CONFLICT: newer shared revision' };

test('keep this device retries once against a new revision of identical remote content', async () => {
  const base = sample(), local = sample(), remote = sample();
  local.childDrafts.a.note = 'この端末';
  remote.childDrafts.a.note = '別端末の競合';
  remote.childDrafts.b.note = '別児童の追記';
  const reads = [version(8, remote), version(9, { ...remote, currentStepIndex: 4 })];
  const expected: number[] = [];
  const saved = await savePreferredRecordDraft({
    base, local, prepare: value => value, load: async () => reads.shift() ?? null,
    write: async (payload, revision) => {
      expected.push(revision);
      if (revision === 8) throw conflict;
      return version(10, payload);
    },
  });
  assert.deepEqual(expected, [8, 9]);
  assert.equal(saved.revision, 10);
  assert.equal(saved.payload.childDrafts.a.note, 'この端末');
  assert.equal(saved.payload.childDrafts.b.note, '別児童の追記');
});

test('new competing input or a removed shared draft is never overwritten by a retry', async () => {
  const base = sample(), local = sample(), remote = sample(), newer = sample();
  local.childDrafts.a.note = 'この端末';
  remote.childDrafts.a.note = '別端末の初回';
  newer.childDrafts.a.note = '別端末の再入力';
  for (const replacement of [version(5, newer), null]) {
    const reads = [version(4, remote), replacement];
    let writes = 0;
    await assert.rejects(() => savePreferredRecordDraft({
      base, local, prepare: value => value, load: async () => reads.shift() ?? null,
      write: async () => { writes++; throw conflict; },
    }), error => sharedDraftFailure(error) === (replacement ? 'conflict' : 'missing'));
    assert.equal(writes, 1);
    assert.equal(local.childDrafts.a.note, 'この端末');
  }
});

test('an already saved choice is acknowledged without another shared write', async () => {
  const base = sample(), local = sample();
  local.childDrafts.a.note = '同じ結果';
  for (const needsRecovery of [false, true]) {
    const reads = needsRecovery ? [version(2, base), version(3, local)] : [version(3, local)];
    let writes = 0;
    const saved = await savePreferredRecordDraft({
      base, local, prepare: value => value, load: async () => reads.shift() ?? null,
      write: async () => { writes++; throw conflict; },
    });
    assert.equal(saved.revision, 3);
    assert.equal(writes, Number(needsRecovery));
  }
});

test('a different owner is not treated as a retryable revision conflict', async () => {
  assert.equal(sharedDraftFailure({ message: 'DRAFT_OWNED_BY_ANOTHER_RECORDER' }), 'taken-over');
  assert.equal(sharedDraftFailure({ message: 'DRAFT_CHILD_LOCKED' }), 'locked');
  assert.equal(sharedDraftFailure(new Error('fetch failed')), null);
});

test('a missing draft is recovered only after verifying the new row; retries reuse it', async () => {
  const payload = sample(); payload.childDrafts.a.note = '端末にだけ残った本文';
  let target: ReturnType<typeof version> | null = null, writes = 0;
  const options = {
    payload, loadSource: async () => null, loadRecovery: async () => target, loadSavedChildIds: async () => [],
    createRecovery: async () => { writes++; target = version(1, structuredClone(payload)); throw Error('lost response'); },
  };
  const result = await recoverMissingRecordDraft(options);
  assert.equal(result.kind, 'recovered');
  if (result.kind === 'recovered') assert.deepEqual(result.draft.payload, payload);
  assert.equal((await recoverMissingRecordDraft(options)).kind, 'recovered');
  assert.equal(writes, 1);
  assert.equal((await recoverMissingRecordDraft({ ...options, loadSource: async () => version(2, sample()) })).kind, 'source-found');
  assert.equal(writes, 1);
});

test('existing formal records, edited recovery rows and active child locks prevent recovery writes', async () => {
  let writes = 0;
  const payload = sample(), different = sample(); different.childDrafts.b.note = '別の内容';
  const options = {
    payload, loadSource: async () => null, loadRecovery: async () => null, loadSavedChildIds: async () => [] as string[],
    createRecovery: async () => { writes++; throw Error('DRAFT_CHILD_LOCKED'); },
  };
  assert.equal((await recoverMissingRecordDraft({ ...options, loadSavedChildIds: async () => ['b'] })).kind, 'already-saved');
  assert.equal((await recoverMissingRecordDraft({ ...options, loadRecovery: async () => version(1, different) })).kind, 'recovery-changed');
  assert.equal(writes, 0);
  await assert.rejects(() => recoverMissingRecordDraft(options), /DRAFT_CHILD_LOCKED/);
  assert.equal(writes, 1);
  await assert.rejects(() => recoverMissingRecordDraft({ ...options, createRecovery: async () => {} }), /DRAFT_RECOVERY_UNCONFIRMED/);
});
