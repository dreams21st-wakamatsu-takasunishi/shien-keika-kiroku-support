import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { normalizeWorkCalendarLabels, type WorkCalendarLabel } from '../utils/workCalendar';
import { CalendarLabelDot } from './CalendarLabelPicker';

export function CalendarLabelsDialog({ labels, onClose, onSave }: {
  labels: WorkCalendarLabel[]; onClose: () => void; onSave: (labels: WorkCalendarLabel[]) => Promise<void>;
}) {
  const [draft, setDraft] = useState(labels);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);
  const update = (key: string, change: Partial<WorkCalendarLabel>) => setDraft((previous) => previous.map((label) => label.key === key ? { ...label, ...change } : label));
  const move = (index: number, shift: number) => setDraft((previous) => {
    const next = [...previous], other = index + shift;
    if (other >= 0 && other < next.length) [next[index], next[other]] = [next[other], next[index]];
    return next;
  });
  const save = async () => {
    if (saving) return;
    if (draft.some((item) => !item.name.trim())) { setError('ラベル名を入力してください。'); return; }
    setSaving(true);
    setError('');
    try { await onSave(normalizeWorkCalendarLabels(draft)); }
    catch { setError('ラベルを保存できませんでした。入力内容を保持しています。'); }
    finally { setSaving(false); }
  };
  return createPortal(<dialog ref={dialog} aria-label="予定のラベル管理" className="calendar-event-drawer bg-white text-slate-900 shadow-xl" onCancel={(e) => { e.preventDefault(); if (!saving) onClose(); }}>
    <header className="calendar-event-drawer-header flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 pb-3">
      <div><h3 className="text-lg font-black">予定のラベル管理</h3><p className="text-xs text-slate-600">事業所で共有する名前・色・表示順</p></div>
      <button type="button" onClick={onClose} disabled={saving} aria-label="ラベル管理を閉じる" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white"><X aria-hidden="true" className="h-5 w-5" /></button>
    </header>
    <fieldset disabled={saving} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-4">
      <p className="mb-3 text-sm text-slate-600">設定した色と名前は、このラベルが付いている予定にも反映されます。</p>
      {draft.map((entry, index) => <div key={entry.key} className="flex min-w-0 items-center gap-2 rounded-lg border border-slate-200 p-2">
        <div className="relative grid h-10 w-10 shrink-0 place-items-center rounded-md border border-slate-200 bg-white focus-within:ring-2 focus-within:ring-teal-600">
          <CalendarLabelDot color={entry.color} />
          <input type="color" aria-label={`ラベル${index + 1}の色`} value={entry.color} onChange={(e) => update(entry.key, { color: e.target.value })} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </div>
        <input aria-label={`ラベル${index + 1}の名前`} maxLength={24} value={entry.name} onChange={(e) => update(entry.key, { name: e.target.value })} className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-2 text-sm" />
        <button type="button" aria-label={`ラベル${index + 1}を上へ`} disabled={index === 0} onClick={() => move(index, -1)} className="grid h-9 w-8 shrink-0 place-items-center rounded-md border border-slate-200 disabled:opacity-40"><ArrowUp aria-hidden="true" className="h-4 w-4" /></button>
        <button type="button" aria-label={`ラベル${index + 1}を下へ`} disabled={index === draft.length - 1} onClick={() => move(index, 1)} className="grid h-9 w-8 shrink-0 place-items-center rounded-md border border-slate-200 disabled:opacity-40"><ArrowDown aria-hidden="true" className="h-4 w-4" /></button>
      </div>)}
    </fieldset>
    <footer className="calendar-event-drawer-footer shrink-0 border-t border-slate-200 px-4 pt-3">
      {error && <p role="alert" className="mb-2 text-sm font-bold text-rose-800">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={saving} onClick={onClose} className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-bold">閉じる</button>
        <button type="button" disabled={saving} onClick={() => void save()} className="min-h-11 rounded-lg bg-teal-700 px-4 text-sm font-bold text-white">{saving ? '保存中…' : '共有ラベルを保存'}</button>
      </div>
    </footer>
  </dialog>, document.body);
}
