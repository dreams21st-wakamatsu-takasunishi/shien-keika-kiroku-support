import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { calendarLabelFor, type WorkCalendarLabel } from '../utils/workCalendar';

export function CalendarLabelDot({ color }: { color: string }) {
  return <span aria-hidden="true" data-calendar-label-dot="" className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-black/15" style={{ backgroundColor: color }} />;
}

export function CalendarLabelPicker({ labels, value, onChange, filter = false, disabled = false }: {
  labels: WorkCalendarLabel[];
  value: string;
  onChange: (value: string) => void;
  filter?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const selected = filter && !value ? { key: '', name: 'すべて', color: '' } : calendarLabelFor(value, labels);
  const options = filter ? [{ key: '', name: 'すべて', color: '' }, ...labels]
    : labels.some((label) => label.key === value) ? labels : [selected, ...labels];
  const visible = open && !disabled;

  useEffect(() => {
    if (!visible) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [visible]);

  const close = () => { setOpen(false); trigger.current?.focus({ preventScroll: true }); };

  return <div ref={root} className="min-w-0" onBlur={(event) => {
    if (event.relatedTarget && !root.current?.contains(event.relatedTarget as Node)) setOpen(false);
  }} onKeyDown={(event) => {
    if (visible && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
  }}>
    {!filter && <span className="block text-sm font-bold text-slate-700">ラベル</span>}
    <button ref={trigger} type="button" disabled={disabled} aria-label={`${filter ? 'ラベルで絞り込み' : '予定のラベル'}：${selected.name}`} aria-expanded={visible} aria-controls={listId}
      onClick={() => setOpen((current) => !current)}
      className={`flex min-w-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 text-left font-bold text-slate-900 hover:bg-slate-50 disabled:bg-slate-100 disabled:text-slate-700 ${filter ? 'min-h-9 max-w-56 text-xs' : 'mt-1 min-h-11 w-full text-sm'}`}>
      {filter && <span className="shrink-0 text-slate-600">ラベル：</span>}
      {selected.color && <CalendarLabelDot color={selected.color} />}
      <span className="min-w-0 flex-1 truncate">{selected.name}</span>
      <ChevronDown aria-hidden="true" className={`ml-auto h-4 w-4 shrink-0 text-slate-500 ${visible ? 'rotate-180' : ''}`} />
    </button>
    <ul id={listId} aria-label="ラベル一覧" hidden={!visible} className={`mt-1 max-h-56 space-y-0.5 overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white p-1 shadow-sm ${filter ? 'max-w-56' : ''}`}>
      {visible && options.map((option) => <li key={option.key}>
        <button type="button" aria-pressed={option.key === value} onClick={() => { onChange(option.key); close(); }}
          className={`flex min-h-10 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-slate-900 ${option.key === value ? 'bg-teal-50 font-bold' : 'hover:bg-slate-50'}`}>
          {option.color ? <CalendarLabelDot color={option.color} /> : <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
          <span className="min-w-0 flex-1 break-words">{option.name}</span>
          {option.key === value && <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-teal-800" />}
        </button>
      </li>)}
    </ul>
  </div>;
}
