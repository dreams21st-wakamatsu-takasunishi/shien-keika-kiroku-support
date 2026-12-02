import type { CalendarEvent, RecorderProfile } from '../types';
import { calendarAgendaLine, calendarAgendaTime } from '../utils/calendarWorkflow';

export function CalendarDayAgenda({ date, events, staff, onOpen, append }: {
  date: string;
  events: CalendarEvent[];
  staff: RecorderProfile[];
  onOpen?: (event: CalendarEvent) => void;
  append?: { selected: string[]; onToggle: (id: string) => void; onAppend: (lines: string[]) => void; disabled?: boolean };
}) {
  const names = new Map(staff.map(p => [p.id, p.displayName]));
  const appendable = events.filter(e => e.visibility === '全体' && append?.selected.includes(e.id));
  return <section aria-label="業務カレンダーの予定" className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-black text-slate-950">業務カレンダーの予定 <span className="text-xs text-slate-500">{events.length}件</span></h3>
      {append && <button type="button" className="min-h-10 rounded-lg border bg-white px-3 text-xs font-bold disabled:opacity-40"
        disabled={append.disabled || appendable.length === 0} onClick={() => append.onAppend(appendable.map(e => calendarAgendaLine(e, date, names)))}>選んだ予定を朝礼に追記（{appendable.length}件）</button>}
    </div>
    {append && <p className="text-xs text-slate-600">公開範囲が「全体」の予定だけを朝礼本文に追記できます。</p>}
    {events.length === 0 ? <p className="text-sm text-slate-500">この日の業務予定はありません。</p>
      : <ul className="divide-y divide-slate-100">{events.map(event => {
        const staffText = event.recorderProfileIds.flatMap(id => names.get(id) || []).join('・');
        return <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm" key={event.id}>
          {append && event.visibility === '全体' && <input type="checkbox" aria-label={event.title + 'を朝礼に追記する'} checked={append.selected.includes(event.id)} onChange={() => append.onToggle(event.id)} />}
          <span className="shrink-0 font-bold tabular-nums text-teal-800">{calendarAgendaTime(event, date) || '時刻未設定'}</span>
          {onOpen ? <button type="button" onClick={() => onOpen(event)} className="min-h-10 break-all text-left font-bold underline decoration-slate-300 underline-offset-2">{event.title}</button> : <strong className="break-all">{event.title}</strong>}
          {event.visibility !== '全体' && <span className="rounded bg-slate-100 px-1 text-xs">{event.visibility}</span>}
          {staffText && <span className="text-xs text-slate-600">担当：{staffText}</span>}
          {event.location && <span className="break-all text-xs text-slate-600">場所：{event.location}</span>}
        </li>;
      })}</ul>}
  </section>;
}
