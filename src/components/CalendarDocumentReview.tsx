import { useEffect, useMemo, useState } from 'react';
import type { ChildProfile, UserProfile } from '../types';
import { loadDocumentRegister } from '../services/childDocumentService';
import { canManageChildDocuments, type DocumentRegister, type DocumentType } from '../utils/childDocuments';
import { childDocumentReminders } from '../utils/childDocumentReminders';
import { monthPeriod } from '../services/operationalPeriod';

export interface CalendarDocumentTarget { childId: string; asOf: string; types: DocumentType[]; slotKey?: string }

export function CalendarDocumentReview({ user, childrenList, month, onOpen, load = loadDocumentRegister }: {
  user: UserProfile; childrenList: ChildProfile[]; month: string;
  onOpen: (target: CalendarDocumentTarget) => void; load?: typeof loadDocumentRegister;
}) {
  const allowed = canManageChildDocuments(user);
  const [opened, setOpened] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ data?: DocumentRegister; error?: boolean }>({});
  const period = monthPeriod(month);
  useEffect(() => {
    if (!allowed || !attempt) return;
    let active = true;
    void load().then(data => { if (active) setState({ data }); }, () => { if (active) setState({ error: true }); });
    return () => { active = false; };
  }, [allowed, attempt, load, user.id, user.organizationId]);
  const rows = useMemo(() => {
    if (!allowed || !period || !state.data || !opened) return [];
    const data = state.data;
    return childrenList.flatMap(child => childDocumentReminders(child, childrenList, data, period.to)
      .filter(r => r.date && r.date >= period.from && r.date <= period.to && !r.reference && r.level !== 'info')
      .map(reminder => ({ child, reminder })))
      .sort((a, b) => a.reminder.date!.localeCompare(b.reminder.date!) || a.child.name.localeCompare(b.child.name, 'ja'));
  }, [allowed, period?.from, period?.to, state.data, childrenList, opened]);
  if (!allowed || !period) return null;
  const refresh = () => { setState({}); setAttempt(n => n + 1); };
  return <details className="mx-3 mb-3 rounded-xl border border-indigo-200 bg-indigo-50 p-3" onToggle={e => {
    setOpened(e.currentTarget.open);
    if (e.currentTarget.open && !attempt) refresh();
  }}>
    <summary className="cursor-pointer text-sm font-bold text-indigo-950">表示月の保管書類確認（管理者・児発管のみ）</summary>
    {opened && <div className="mt-2 space-y-2">
      <p className="text-xs text-indigo-950">現在の登録内容をもとに、{month}の月末までの確認目安を表示します。業務予定には登録しません。</p>
      {!state.data && !state.error && <p role="status" className="text-sm">書類の確認情報を読み込んでいます。</p>}
      {state.error && <p role="alert" className="text-sm text-red-800">書類の確認情報を取得できませんでした。<button type="button" onClick={refresh} className="ml-2 underline">再読み込み</button></p>}
      {state.data && <><p className="text-xs font-bold">{rows.length}件 <button type="button" onClick={refresh} className="ml-2 underline">更新</button></p>
        {rows.length === 0 && <p className="text-sm text-slate-600">この月に確認目安がある書類はありません。</p>}
        <ul className="max-h-72 space-y-2 overflow-y-auto">{rows.map(({ child, reminder }) => <li key={child.id + ':' + reminder.id} className="rounded-lg border bg-white p-2 text-xs">
          <p className="font-bold">{reminder.date}　{child.name}　{reminder.title}</p>
          {reminder.items?.length ? <ul className="mt-1 flex flex-wrap gap-1">{reminder.items.map(item => <li key={item.slotKey}>
            <button type="button" onClick={() => onOpen({ childId: child.id, asOf: period.to, types: [item.type], slotKey: item.slotKey })} className="min-h-10 rounded-lg border px-2 font-bold hover:bg-indigo-50">{item.label}を開く</button>
          </li>)}</ul> : <button type="button" className="mt-1 min-h-10 rounded-lg border px-2 font-bold hover:bg-indigo-50" onClick={() => onOpen({ childId: child.id, asOf: period.to, types: reminder.types })}>該当の書類を開く</button>}
        </li>)}</ul>
      </>}
    </div>}
  </details>;
}
