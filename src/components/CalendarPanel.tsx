import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ClipboardPaste, Clock3, Filter, LockKeyhole, MapPin, Plus, Search, Trash2, X } from 'lucide-react';
import { getLocalDateString } from '../utils/weekdays';
import { calendarWeekRows } from '../utils/calendarWeekLayout';
import { CalendarImportDialog } from './CalendarImportDialog';
import { CalendarLabelsDialog } from './CalendarLabelsDialog';
import { CalendarLabelPicker } from './CalendarLabelPicker';
import { loadWorkCalendarLabels, saveWorkCalendarLabels } from '../services/dataService';
import { calendarLabelFor, compareCalendarEvents, defaultWorkCalendarLabels, type WorkCalendarLabel, type WorkCalendarSort } from '../utils/workCalendar';
import { calendarRunConflicts, calendarSetupNeeds, canCarryCalendarEvent, isCalendarStaffBusyEvent, workEventOccursOn as eventOccursOn } from '../utils/calendarWorkflow';
import { dayPeriod } from '../services/operationalPeriod';
import { OperationalPeriodStatus, useOperationalPeriod, type OperationalLoader } from './useOperationalPeriod';
import { childCareTypes, VISITING_SERVICE } from '../utils/careServices';
import type {
  CalendarEvent,
  CalendarEventType,
  CalendarRecurrence,
  CalendarVisibility,
  ChildProfile,
  RecorderProfile,
  TransportRun,
} from '../types';

const EVENT_TYPES: CalendarEventType[] = [
  '会議', '外出', '朝礼', '研修', '保護者面談', '学校行事', '事業所行事', '提出期限', '職員休み', 'その他',
];
const BUSINESS_EVENT_TYPES = new Set<CalendarEventType>(EVENT_TYPES);
type CalendarView = 'month' | 'week' | 'day';

const calendarDayFormatter = new Intl.DateTimeFormat('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' });
const formatCalendarDay = (date: string) => calendarDayFormatter.format(new Date(`${date}T12:00:00`));
const toolbarButton = 'inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700 hover:bg-slate-50';

interface CalendarPanelProps {
  organizationId?: string;
  selfRecorderId?: string;
  events: CalendarEvent[];
  recorderProfiles: RecorderProfile[];
  childrenList: ChildProfile[];
  selectedDate: string;
  onDateChange: (date: string) => void;
  canEdit: boolean;
  canManage?: boolean;
  onSave: (event: CalendarEvent, previous?: CalendarEvent) => Promise<void> | void;
  onImport?: (events: CalendarEvent[]) => Promise<number>;
  onDelete?: (eventId: string) => Promise<void> | void;
  transportRuns?: TransportRun[];
  onLoadOperationalPeriod?: OperationalLoader;
  onOpenRun?: (date: string, runId: string) => void;
  onOpenRelated?: (target: 'activity' | 'meeting' | 'visit', event: CalendarEvent) => void;
  initialEventId?: string;
  onConsumeInitialEvent?: () => void;
  documentReview?: React.ReactNode;
}

export const CalendarPanel: React.FC<CalendarPanelProps> = ({
  organizationId,
  selfRecorderId,
  events,
  recorderProfiles,
  childrenList,
  selectedDate,
  onDateChange,
  canEdit,
  canManage = canEdit,
  onSave,
  onImport,
  onDelete,
  transportRuns, onLoadOperationalPeriod, onOpenRun, onOpenRelated, initialEventId, onConsumeInitialEvent, documentReview,
}) => {
  const [view, setView] = useState<CalendarView>(() => window.matchMedia('(max-width: 767px)').matches ? 'day' : 'month');
  const [importOpen, setImportOpen] = useState(false);
  const [importNotice, setImportNotice] = useState('');
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [staffFilterOpen, setStaffFilterOpen] = useState(false);
  const [staffFilterIds, setStaffFilterIds] = useState<string[]>([]);
  const [sort, setSort] = useState<WorkCalendarSort>('time');
  const [monthShowAll, setMonthShowAll] = useState(false);
  const [labelFilter, setLabelFilter] = useState('');
  const [labels, setLabels] = useState(defaultWorkCalendarLabels);
  const [labelEditorOpen, setLabelEditorOpen] = useState(false);
  const [labelsReady, setLabelsReady] = useState(!organizationId);
  const [labelsError, setLabelsError] = useState(false);
  const editingOriginal = useRef<CalendarEvent>();
  const importButton = useRef<HTMLButtonElement>(null);
  const today = getLocalDateString();
  useEffect(() => {
    let alive = true;
    setLabels(defaultWorkCalendarLabels);
    setLabelsReady(!organizationId);
    setLabelsError(false);
    if (organizationId) void loadWorkCalendarLabels(organizationId).then((next) => {
      if (alive) { setLabels(next); setLabelsReady(true); }
    }).catch(() => { if (alive) setLabelsError(true); });
    return () => { alive = false; };
  }, [organizationId]);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const handleChange = (event: MediaQueryListEvent) => setView(event.matches ? 'day' : 'month');
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);
  const visibleDates = useMemo(() => datesForView(view, selectedDate), [view, selectedDate]);
  const visibleEvents = useMemo(() => events
    .filter((event) => BUSINESS_EVENT_TYPES.has(event.eventType))
    .filter((event) => !labelFilter || event.color === labelFilter)
    .filter((event) => staffFilterIds.length === 0 || event.recorderProfileIds.some((id) => staffFilterIds.includes(id)))
    .filter((event) => eventOccursInRange(event, visibleDates[0], visibleDates.at(-1) || visibleDates[0]))
    .sort((left, right) => compareCalendarEvents(left, right, sort, labels, true)),
  [events, staffFilterIds, visibleDates, labelFilter, sort, labels]);
  const selectedDayEvents = eventsForDay(visibleEvents, selectedDate, sort, labels);
  const needsSetup = visibleEvents.filter(event => calendarSetupNeeds(event).length
    && visibleDates.some(date => eventOccursOn(event, date)));
  const periodLabel = view === 'month'
    ? `${selectedDate.slice(0, 4)}年${Number(selectedDate.slice(5, 7))}月`
    : view === 'week' ? `${formatCalendarDay(visibleDates[0])}〜${formatCalendarDay(visibleDates[6])}` : formatCalendarDay(selectedDate);
  const openEvent = (event: CalendarEvent) => {
    setError('');
    editingOriginal.current = event;
    setEditing(event);
  };
  useEffect(() => {
    if (!initialEventId) return;
    const found = events.find(event => event.id === initialEventId && BUSINESS_EVENT_TYPES.has(event.eventType));
    if (found) openEvent(found);
    onConsumeInitialEvent?.();
  }, [initialEventId, events, onConsumeInitialEvent]);

  const leaveFor = (action: () => void) => {
    if (editing !== editingOriginal.current && !window.confirm('予定に未保存の変更があります。保存せず関連画面へ移動しますか？')) return;
    action();
  };

  const openNew = (date = selectedDate) => {
    if (!canEdit) return;
    const now = new Date().toISOString();
    editingOriginal.current = undefined;
    setEditing({
      id: createUuid(),
      title: '',
      eventType: 'その他',
      date,
      allDay: false,
      startTime: '10:00',
      endTime: '11:00',
      recorderProfileIds: [],
      childIds: [],
      notificationEnabled: false,
      visibility: '全体',
      color: labelFilter || labels[0]?.key || defaultWorkCalendarLabels[0].key,
      recurrence: 'なし',
      createdAt: now,
      updatedAt: now,
    });
    setError('');
  };

  const handleSave = async () => {
    if (!editing || saving || !canEdit || (!canManage && editing.eventType === '職員休み')) return;
    if (!editing.title.trim()) return setError('予定名を入力してください。');
    if (!editing.date) return setError('開始日を入力してください。');
    if (editing.eventType === '職員休み' && editing.recorderProfileIds.length === 0) return setError('休みを登録する職員を選択してください。');
    if (editing.endDate && editing.endDate < editing.date) return setError('終了日は開始日以降にしてください。');
    if (!editing.allDay && !editing.startTime) return setError('開始時刻を入力してください。');
    if (!editing.allDay && editing.endTime && editing.startTime && editing.startTime >= editing.endTime) {
      return setError('終了時刻は開始時刻より後にしてください。');
    }
    setSaving(true);
    setError('');
    try {
      await onSave({ ...editing, title: editing.title.trim(), updatedAt: new Date().toISOString() }, editingOriginal.current);
      onDateChange(editing.date);
      setEditing(null);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : '予定を保存できませんでした。');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing || !canManage || !onDelete || !window.confirm('この予定を削除しますか？')) return;
    setSaving(true);
    try {
      await onDelete(editing.id);
      setEditing(null);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : '予定を削除できませんでした。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="業務カレンダー" className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="space-y-3 border-b border-slate-200 px-3 py-3 sm:px-5 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-black text-slate-900"><CalendarDays aria-hidden="true" className="h-5 w-5 text-teal-700" />業務カレンダー</h3>
            <p className="mt-0.5 text-xs text-slate-600">会議・外出・学校行事など、事業所の予定を確認</p>
          </div>
          {canEdit && <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => openNew()} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-teal-700 px-3 text-sm font-bold text-white hover:bg-teal-800"><Plus aria-hidden="true" className="h-4 w-4" />予定追加</button>
            {canManage && onImport && <button ref={importButton} type="button" onClick={() => { setImportNotice(''); setImportOpen(true); }} className={toolbarButton}><ClipboardPaste aria-hidden="true" className="h-4 w-4" />一括登録</button>}
          </div>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" aria-label="前の期間" onClick={() => onDateChange(shiftCalendarPeriod(selectedDate, view, -1))} className={`${toolbarButton} !w-10 !px-0`}><ChevronLeft aria-hidden="true" className="h-4 w-4" /></button>
            <span className="px-1 text-sm font-black tabular-nums text-slate-900 sm:text-base">{periodLabel}</span>
            <button type="button" aria-label="次の期間" onClick={() => onDateChange(shiftCalendarPeriod(selectedDate, view, 1))} className={`${toolbarButton} !w-10 !px-0`}><ChevronRight aria-hidden="true" className="h-4 w-4" /></button>
            <button type="button" onClick={() => onDateChange(getLocalDateString())} className={toolbarButton}>今日</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input type="date" aria-label="表示する日付" value={selectedDate} onChange={(event) => { if (event.target.value) onDateChange(event.target.value); }} className="min-h-10 max-w-full rounded-lg border border-slate-300 bg-white px-2 text-sm font-bold text-slate-800" />
            <div role="group" aria-label="表示形式" className="inline-flex gap-0.5 rounded-lg bg-slate-200/80 p-0.5">
              {([['month', '月'], ['week', '週'], ['day', '日']] as const).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)} className={`min-h-9 min-w-9 rounded-md px-3 text-sm font-bold ${view === value ? 'bg-white text-teal-900 shadow-sm' : 'text-slate-700 hover:bg-white/65'}`}>{label}</button>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {recorderProfiles.length > 0 && <button type="button" onClick={() => setStaffFilterOpen((open) => !open)} aria-expanded={staffFilterOpen} className={`${toolbarButton} !min-h-8 !text-xs ${staffFilterIds.length ? '!border-teal-300 !bg-teal-50 !text-teal-900' : ''}`}><Filter aria-hidden="true" className="h-3.5 w-3.5" />参加職員{staffFilterIds.length ? `（${staffFilterIds.length}名）` : ''}</button>}
          {staffFilterIds.length > 0 && <button type="button" onClick={() => setStaffFilterIds([])} className="min-h-8 rounded-lg px-2 text-xs font-bold text-teal-800 underline">絞り込みを解除</button>}
          <label className="flex items-center gap-1 text-xs font-bold text-slate-700">表示順<select value={sort} onChange={(e) => setSort(e.target.value as WorkCalendarSort)} className="min-h-9 rounded-lg border border-slate-300 bg-white px-2">
            <option value="time">日時順</option><option value="title">予定名順</option><option value="label">ラベル順</option><option value="newest">登録が新しい順</option>
          </select></label>
          <CalendarLabelPicker labels={labels} value={labelFilter} onChange={setLabelFilter} filter />
          {canManage && labelsReady && <button type="button" onClick={() => setLabelEditorOpen(true)} className={`${toolbarButton} !min-h-9 !text-xs`}>ラベル管理</button>}
          {view === 'month' && <button type="button" aria-pressed={monthShowAll} onClick={() => setMonthShowAll((value) => !value)} className={`${toolbarButton} !min-h-9 !text-xs ${monthShowAll ? '!bg-teal-50 !text-teal-900' : ''}`}>{monthShowAll ? 'コンパクト表示に戻す' : '月の予定をすべて表示'}</button>}
        </div>
        {labelsError && <p className="text-xs text-slate-600">共有ラベルを取得できなかったため、元の色で表示しています。</p>}
        {staffFilterOpen && <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><CheckGrid title="表示する職員" values={staffFilterIds} options={recorderProfiles.filter((profile) => profile.active).map((profile) => ({ id: profile.id, label: profile.displayName }))} onChange={setStaffFilterIds} /></div>}
      </header>

      {importNotice && <p role="status" className="mx-4 mt-3 rounded-lg bg-teal-50 p-2 text-sm font-bold text-teal-900">{importNotice}</p>}
      {needsSetup.length > 0 && <details className="mx-3 mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950">
        <summary className="cursor-pointer text-sm font-bold">配置・配車の確認に必要な情報が未設定（{needsSetup.length}件）</summary>
        <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">{needsSetup.map(event => <li key={event.id}>
          <button type="button" onClick={() => openEvent(event)} className="min-h-10 w-full rounded-lg px-2 text-left text-sm hover:bg-amber-100">
            <strong>{event.date}　{event.title}</strong><span className="ml-2 text-xs">未設定：{calendarSetupNeeds(event).join('・')}</span>
          </button>
        </li>)}</ul>
      </details>}
      {documentReview}
      {view === 'month' ? (
        <div className="grid min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,26%)]">
          <MonthGrid dates={visibleDates} events={visibleEvents} labels={labels} showAll={monthShowAll} selectedDate={selectedDate} today={today} onSelectDate={onDateChange} onAddDate={canEdit ? openNew : undefined} onOpenDay={(date) => { onDateChange(date); setView('day'); }} onOpen={openEvent} />
          <aside aria-label="選択日の予定" className="min-w-0 border-t border-slate-200 bg-slate-50/65 p-3 sm:p-4 lg:max-h-[36rem] lg:overflow-y-auto lg:overscroll-contain lg:border-t-0 lg:border-l">
            <p className="mb-1 text-xs font-bold text-teal-800">選択日の予定</p>
            <DayAgenda date={selectedDate} events={selectedDayEvents} labels={labels} today={today} onOpen={openEvent} onAdd={canEdit ? openNew : undefined} />
          </aside>
        </div>
      ) : (
        <div className="space-y-5 bg-slate-50/65 p-3 sm:p-4">{visibleDates.map((date) => <div key={date}><DayAgenda date={date} events={eventsForDay(visibleEvents, date, sort, labels)} labels={labels} today={today} onOpen={openEvent} onAdd={canEdit ? openNew : undefined} /></div>)}</div>
      )}
      {canManage && importOpen && onImport && <CalendarImportDialog events={events} onClose={() => {
        setImportOpen(false);
        importButton.current?.focus({ preventScroll: true });
      }} onImport={onImport} onImported={(count, date) => {
        setImportNotice(`${count}件を一括登録しました。`);
        onDateChange(date);
      }} />}
      {canManage && labelEditorOpen && <CalendarLabelsDialog labels={labels} onClose={() => setLabelEditorOpen(false)} onSave={async (next) => {
        if (organizationId) await saveWorkCalendarLabels(organizationId, next);
        setLabels(next);
        setLabelEditorOpen(false);
      }} />}

      {editing && (
        <EventDialog
          event={editing}
          onChange={setEditing}
          recorderProfiles={recorderProfiles}
          childrenList={childrenList}
          saving={saving}
          error={error}
          labels={labels}
          canManage={canManage}
          selfRecorderId={selfRecorderId}
          canEdit={canEdit && (canManage || editing.eventType !== '職員休み')}
          existing={Boolean(editingOriginal.current)}
          canDelete={canManage && Boolean(editingOriginal.current)}
          onClose={() => !saving && setEditing(null)}
          onSave={handleSave}
          onDelete={handleDelete}
          transportRuns={transportRuns}
          onLoadOperationalPeriod={onLoadOperationalPeriod}
          onOpenRun={onOpenRun && ((date, id) => leaveFor(() => onOpenRun(date, id)))}
          onOpenRelated={onOpenRelated && editingOriginal.current && (target => leaveFor(() => onOpenRelated(target, editingOriginal.current!)))}
          relatedEvent={editingOriginal.current}
          selectedDate={selectedDate}
        />
      )}
    </section>
  );
};

function MonthGrid({ dates, events, labels, showAll, selectedDate, today, onSelectDate, onAddDate, onOpenDay, onOpen }: {
  dates: string[];
  events: CalendarEvent[];
  labels: WorkCalendarLabel[];
  showAll: boolean;
  selectedDate: string;
  today: string;
  onSelectDate: (date: string) => void;
  onAddDate?: (date: string) => void;
  onOpenDay: (date: string) => void;
  onOpen: (event: CalendarEvent) => void;
}) {
  const adjacentClick = useRef<number>();
  useEffect(() => () => window.clearTimeout(adjacentClick.current), []);
  const weeks = Array.from({ length: Math.ceil(dates.length / 7) }, (_, index) => dates.slice(index * 7, index * 7 + 7));
  const selectedMonth = selectedDate.slice(0, 7);
  return <div className="min-w-0">
    <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">{['日', '月', '火', '水', '木', '金', '土'].map((day, index) => <div key={day} className={`p-2 text-center text-xs font-bold ${index === 0 ? 'text-rose-700' : index === 6 ? 'text-sky-700' : 'text-slate-600'}`}>{day}</div>)}</div>
    {weeks.map((week) => {
      const weekStart = week[0];
      const weekEnd = week.at(-1) || weekStart;
      const rows = calendarWeekRows(week, events.filter((event) => eventOccursInRange(event, weekStart, weekEnd)), eventOccursOn);
      return <div key={weekStart} className="grid grid-cols-7">{week.map((date, dayIndex) => {
        const dayCount = rows.filter((row) => row[dayIndex]).length;
        const hiddenCount = rows.slice(3).filter((row) => row[dayIndex]).length;
        const selected = date === selectedDate;
        const isToday = date === today;
        const weekday = new Date(`${date}T12:00:00`).getDay();
        const holiday = isJapaneseHoliday(date);
        const outsideMonth = date.slice(0, 7) !== selectedMonth;
        return <div key={date} onDoubleClick={onAddDate ? (ev) => {
          if (!(ev.target as HTMLElement).closest('button')) { window.clearTimeout(adjacentClick.current); onAddDate(date); }
        } : undefined} className={`min-w-0 border-r border-b border-slate-200 px-1 py-1 md:min-h-[5.5rem] md:px-1.5 ${selected ? 'bg-teal-50 ring-1 ring-inset ring-teal-300' : isToday ? 'bg-amber-50' : outsideMonth ? 'bg-slate-50/75' : 'bg-white'}`}>
          <button type="button" aria-label={`${date}を選択${dayCount ? `（${dayCount}件）` : ''}`} aria-current={isToday ? 'date' : undefined} aria-pressed={selected}
            title={onAddDate ? 'ダブルクリックで予定追加' : undefined}
            onClick={(ev) => {
              window.clearTimeout(adjacentClick.current);
              if (outsideMonth && onAddDate && ev.detail > 0) {
                if (ev.detail === 1) adjacentClick.current = window.setTimeout(() => onSelectDate(date), 350);
              } else onSelectDate(date);
            }}
            onDoubleClick={onAddDate ? () => { window.clearTimeout(adjacentClick.current); onAddDate(date); } : undefined}
            className="flex h-12 w-full flex-col items-center justify-center gap-0.5 rounded-lg hover:bg-teal-100/60 md:mb-1 md:h-7 md:w-auto md:flex-row md:px-0.5">
            <span className={`flex h-6 min-w-6 items-center justify-center rounded-full px-0.5 text-sm font-bold tabular-nums ${isToday ? 'bg-amber-300 text-slate-950' : selected ? 'bg-teal-700 text-white' : holiday || weekday === 0 ? 'text-rose-700' : weekday === 6 ? 'text-sky-700' : outsideMonth ? 'text-slate-500' : 'text-slate-800'}`}>{Number(date.slice(-2))}</span>
            {isToday && <span className="hidden rounded bg-amber-100 px-1 text-[10px] font-bold text-amber-950 md:inline">今日</span>}
            <span aria-hidden="true" className="min-h-3 text-[10px] leading-3 font-bold tabular-nums text-teal-800 md:hidden">{dayCount ? `${dayCount}件` : ''}</span>
          </button>
          <div className={`space-y-1 ${showAll ? '' : 'hidden md:block'}`}>{(showAll ? rows : rows.slice(0, 3)).map((row, rowIndex) => {
            const event = row[dayIndex];
            if (!event) return <span aria-hidden="true" key={`empty-${rowIndex}`} className="hidden h-[22px] md:block" />;
            const label = calendarLabelFor(event.color, labels);
            const segment = eventSegment(event, date, weekStart, weekEnd);
            const segmentWidth = segment.starts && segment.ends
              ? 'w-full'
              : segment.starts
                ? 'w-[calc(100%+0.375rem)]'
                : segment.ends
                  ? '-ml-1.5 w-[calc(100%+0.375rem)]'
                  : '-ml-1.5 w-[calc(100%+0.75rem)]';
            return <React.Fragment key={event.id}>
              {showAll && <button type="button" title={event.title} onClick={() => onOpen(event)} className="block min-h-7 w-full rounded border-l-2 bg-slate-50 px-0.5 py-0.5 text-left text-[10px] leading-tight break-all text-slate-900 md:hidden" style={{ backgroundColor: `color-mix(in srgb, ${label.color} 15%, var(--calendar-label-surface, white))`, borderLeftColor: label.color }}>{!event.allDay && event.startTime && <span className="block font-bold tabular-nums">{event.startTime}</span>}{event.title}</button>}
              <button type="button" onClick={() => onOpen(event)} title={event.title} aria-label={!segment.showLabel ? event.title : undefined} className={`relative z-[1] hidden h-[22px] truncate border-y border-solid px-1.5 text-left text-[11px] leading-5 font-bold text-slate-900 hover:brightness-95 md:block ${segmentWidth} ${segment.starts ? 'rounded-l border-l-[3px]' : 'rounded-l-none'} ${segment.ends ? 'rounded-r border-r' : 'rounded-r-none'}`} style={{ maxWidth: 'none', backgroundColor: `color-mix(in srgb, ${label.color} 15%, var(--calendar-label-surface, white))`, borderColor: `color-mix(in srgb, ${label.color} 38%, var(--calendar-label-surface, white))`, ...(segment.starts ? { borderLeftColor: label.color } : {}) }}>{segment.showLabel ? `${event.allDay ? '' : `${event.startTime || ''} `}${event.title}` : '\u00a0'}</button>
            </React.Fragment>;
          })}{!showAll && hiddenCount > 0 && <button type="button" aria-label={`${date}の予定をすべて表示（ほか${hiddenCount}件）`} onClick={() => onOpenDay(date)} className="min-h-7 w-full rounded bg-teal-50 px-1 text-left text-[11px] font-bold text-teal-900 hover:bg-teal-100">ほか{hiddenCount}件を見る</button>}</div>
        </div>;
      })}</div>;
    })}
  </div>;
}

function eventsForDay(events: CalendarEvent[], date: string, sort: WorkCalendarSort, labels: WorkCalendarLabel[]) {
  return events.filter((event) => eventOccursOn(event, date)).sort((a, b) => compareCalendarEvents(a, b, sort, labels));
}

function DayAgenda({ date, events, labels, today, onOpen, onAdd }: { date: string; events: CalendarEvent[]; labels: WorkCalendarLabel[]; today: string; onOpen: (event: CalendarEvent) => void; onAdd?: (date: string) => void }) {
  const weekday = new Date(`${date}T12:00:00`).getDay();
  return <section className="min-w-0">
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <h4 className={`text-base font-black ${isJapaneseHoliday(date) || weekday === 0 ? 'text-rose-700' : weekday === 6 ? 'text-sky-700' : 'text-slate-900'}`}>{formatCalendarDay(date)}</h4>
      {date === today && <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-950">今日</span>}
      <span className="ml-auto shrink-0 rounded-md bg-slate-200/70 px-2 py-0.5 text-xs font-bold text-slate-700">{events.length}件</span>
      {onAdd && <button type="button" onClick={() => onAdd(date)} aria-label={`${formatCalendarDay(date)}に予定を追加`} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-teal-200 bg-white px-2 text-xs font-bold text-teal-800"><Plus aria-hidden="true" className="h-3.5 w-3.5" />追加</button>}
    </div>
    {events.length === 0 ? <p className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-4 text-sm text-slate-600"><CalendarDays aria-hidden="true" className="h-4 w-4 text-slate-500" />表示する予定はありません</p> : <ul className="space-y-2">
      {events.map((event) => { const label = calendarLabelFor(event.color, labels); return <li key={event.id}>
        <button type="button" onClick={() => onOpen(event)} className="block w-full min-w-0 rounded-xl border border-slate-200 border-l-[3px] bg-white px-3 py-2.5 text-left hover:bg-teal-50/60 focus-visible:outline-2 focus-visible:outline-teal-700" style={{ borderLeftColor: label.color }}>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1 font-bold tabular-nums text-slate-800">{!event.allDay && <Clock3 aria-hidden="true" className="h-3.5 w-3.5 text-slate-600" />}{event.allDay ? '終日' : [event.startTime || '時刻未定', event.endTime].filter(Boolean).join('〜')}</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-bold text-slate-700">{event.eventType}</span>
            <span className="rounded px-1.5 py-0.5 font-bold text-slate-800" style={{ backgroundColor: `color-mix(in srgb, ${label.color} 17%, var(--calendar-label-surface, white))` }}>{label.name}</span>
            {event.visibility !== '全体' && <span className="inline-flex items-center gap-1 text-slate-600"><LockKeyhole aria-hidden="true" className="h-3 w-3" />{event.visibility}</span>}
          </span>
          <strong className="mt-1 block text-sm leading-snug font-bold break-words text-slate-900">{event.title}</strong>
          {(event.location || (event.recurrence === 'なし' && event.endDate && event.endDate > event.date)) && <span className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-xs leading-snug text-slate-600">
            {event.location && <span className="inline-flex min-w-0 items-center gap-1 break-all"><MapPin aria-hidden="true" className="h-3 w-3 shrink-0" />{event.location}</span>}
            {event.recurrence === 'なし' && event.endDate && event.endDate > event.date && <span>{formatCalendarDay(event.date)}〜{formatCalendarDay(event.endDate)}</span>}
          </span>}
        </button>
      </li>; })}
    </ul>}
  </section>;
}

function EventDialog({ event, onChange, recorderProfiles, childrenList, labels, selfRecorderId, saving, error, canEdit, canManage, existing, canDelete, onClose, onSave, onDelete,
  transportRuns, onLoadOperationalPeriod, onOpenRun, onOpenRelated, relatedEvent, selectedDate }: {
  event: CalendarEvent;
  onChange: (event: CalendarEvent) => void;
  recorderProfiles: RecorderProfile[];
  childrenList: ChildProfile[];
  labels: WorkCalendarLabel[];
  selfRecorderId?: string;
  saving: boolean;
  error: string;
  canEdit: boolean;
  canManage: boolean;
  existing: boolean;
  canDelete: boolean;
  onClose: () => void;
  onSave: () => void;
  onDelete: () => void;
  transportRuns?: TransportRun[];
  onLoadOperationalPeriod?: OperationalLoader;
  onOpenRun?: (date: string, runId: string) => void;
  onOpenRelated?: (target: 'activity' | 'meeting' | 'visit') => void;
  relatedEvent?: CalendarEvent;
  selectedDate: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [endDateOpen, setEndDateOpen] = useState(Boolean(event.endDate));
  const [placeOpen, setPlaceOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(event.eventType === '職員休み' || calendarSetupNeeds(event).includes('担当職員'));
  const [optionsOpen, setOptionsOpen] = useState(false);
  const update = <K extends keyof CalendarEvent>(key: K, value: CalendarEvent[K]) => onChange({ ...event, [key]: value });
  const [checkDay, setCheckDay] = useState('');
  const checkDate = checkDay || (eventOccursOn(event, selectedDate) ? selectedDate : event.date);
  const setupNeeds = calendarSetupNeeds(event);
  const read = useOperationalPeriod(onLoadOperationalPeriod,
    transportRuns && isCalendarStaffBusyEvent(event) && event.recorderProfileIds.length && !setupNeeds.length && eventOccursOn(event, checkDate) ? dayPeriod(checkDate) : null, 'transport');
  const conflicts = read.ready && transportRuns ? calendarRunConflicts(event, transportRuns, checkDate) : [];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement;
    if (!dialog.open) dialog.showModal();
    headingRef.current?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const label = 'block min-w-0 text-sm font-bold text-slate-700';
  const control = 'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-base text-slate-900 disabled:bg-slate-100 disabled:text-slate-700';
  const setType = (eventType: CalendarEventType) => {
    if (eventType === '職員休み') {
      setPeopleOpen(true);
      onChange({ ...event, eventType, title: event.title.trim() ? event.title : '職員休み', allDay: true, startTime: undefined, endTime: undefined, color: '#e11d48', childIds: [] });
    } else update('eventType', eventType);
  };

  // The calendar workspace animates with a transform and clips overflow.
  // A top-layer dialog outside it keeps the drawer pinned to the viewport.
  return createPortal(
    <dialog ref={dialogRef} aria-label="カレンダー予定" className="calendar-event-drawer bg-white text-slate-900 shadow-2xl"
      onCancel={(ev) => { ev.preventDefault(); if (!saving) onClose(); }}>
      <header className="calendar-event-drawer-header flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 pb-3 sm:px-5">
        <div>
          <p className="text-xs font-bold text-teal-800">業務カレンダー</p>
          <h3 ref={headingRef} tabIndex={-1} className="text-lg font-black text-slate-900 outline-none">{existing || !canEdit ? '予定の詳細' : '予定を追加'}</h3>
        </div>
        <button type="button" aria-label="予定画面を閉じる" disabled={saving} onClick={onClose} className={`${toolbarButton} h-10 !w-10 !px-0`}><X aria-hidden="true" className="h-5 w-5" /></button>
      </header>

      <div aria-label="予定の入力内容" className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
        <fieldset disabled={!canEdit || saving} className="space-y-3">
          <label className={label}>予定名<input value={event.title} onChange={(ev) => update('title', ev.target.value)} placeholder="例：職員会議" className={`${control} !border-teal-300 !bg-teal-50/40`} /></label>
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h4 className="text-sm font-black text-slate-900">日時</h4>
              <label className="flex min-h-9 items-center gap-2 text-sm font-bold text-slate-700"><input type="checkbox" checked={event.allDay} onChange={(ev) => update('allDay', ev.target.checked)} className="h-4 w-4 accent-teal-700" />終日の予定</label>
            </div>
            <div className={`grid gap-2 ${endDateOpen || event.endDate ? 'grid-cols-2' : ''}`}>
              <label className={label}>開始日<input type="date" value={event.date} onChange={(ev) => update('date', ev.target.value)} className={control} /></label>
              {(endDateOpen || event.endDate) && <label className={label}>終了日（任意）<input type="date" min={event.date} value={event.endDate || ''} onChange={(ev) => update('endDate', ev.target.value || undefined)} className={control} /></label>}
            </div>
            {!event.allDay && <div className="grid grid-cols-2 gap-2">
              <label className={label}>開始時刻<input type="time" value={event.startTime || ''} onChange={(ev) => update('startTime', ev.target.value)} className={control} /></label>
              <label className={label}>終了時刻<input type="time" value={event.endTime || ''} onChange={(ev) => update('endTime', ev.target.value)} className={control} /></label>
            </div>}
            {canEdit && !endDateOpen && !event.endDate && <button type="button" onClick={() => setEndDateOpen(true)} className="inline-flex min-h-8 items-center gap-1 text-xs font-bold text-teal-800 underline"><Plus aria-hidden="true" className="h-3.5 w-3.5" />終了日を追加</button>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className={label}>種類<select value={event.eventType} onChange={(ev) => setType(ev.target.value as CalendarEventType)} className={control}>{EVENT_TYPES.filter((type) => canManage || type !== '職員休み' || type === event.eventType).map((type) => <option key={type}>{type}</option>)}</select></label>
            <label className={label}>公開範囲<select value={event.visibility} disabled={existing && !canManage} onChange={(ev) => {
              const visibility = ev.target.value as CalendarVisibility;
              if (visibility === '関係者のみ') {
                setPeopleOpen(true);
                if (!canManage && selfRecorderId) {
                  onChange({ ...event, visibility, recorderProfileIds: [...new Set([...event.recorderProfileIds, selfRecorderId])] });
                  return;
                }
              }
              update('visibility', visibility);
            }} className={control}>{(['全体', '関係者のみ', '管理者のみ'] as CalendarVisibility[]).filter((value) =>
              value === event.visibility || canManage || value === '全体' || (value === '関係者のみ' && selfRecorderId)
            ).map((value) => <option key={value}>{value}</option>)}</select></label>
          </div>
          <CalendarLabelPicker labels={labels} value={event.color} onChange={(key) => update('color', key)} disabled={!canEdit || saving} />
          {existing && !canManage && canEdit && <p className="text-xs text-slate-600">登録済みの予定の公開範囲は、カレンダー管理権限のある職員が変更できます。</p>}
        </fieldset>

        <div className="space-y-2">
          <EventDisclosure id="calendar-event-place" title="場所・補足" hint={event.location || event.note ? '入力あり' : ''} open={placeOpen} onToggle={() => setPlaceOpen((open) => !open)}>
            <fieldset disabled={!canEdit || saving} className="space-y-3">
              <label className={label}>場所<input value={event.location || ''} onChange={(ev) => update('location', ev.target.value)} className={control} /></label>
              <label className={label}>補足<textarea rows={3} value={event.note || ''} onChange={(ev) => update('note', ev.target.value)} className={`${control} p-2.5`} /></label>
            </fieldset>
          </EventDisclosure>
          <EventDisclosure id="calendar-event-people" title={event.eventType === '職員休み' ? '対象職員（必須）' : '対象職員・児童'} hint={`職員${event.recorderProfileIds.length}名${event.eventType === '職員休み' ? '' : `・児童${event.childIds.length}名`}`} open={peopleOpen} onToggle={() => setPeopleOpen((open) => !open)}>
            {event.eventType === '職員休み' && <p className="mb-3 rounded-lg bg-rose-50 p-2.5 text-xs leading-relaxed font-bold text-rose-900">対象職員の出勤予定・シフト表・配車の職員ガントに「休み」として反映します。</p>}
            <fieldset disabled={!canEdit || saving} className="space-y-3">
              {recorderProfiles.length > 0 && <fieldset disabled={!canManage && event.visibility === '関係者のみ' && existing}>
                <CheckGrid title="対象職員" values={event.recorderProfileIds} options={recorderProfiles.map((profile) => ({ id: profile.id, label: profile.displayName }))} onChange={(values) => {
                  const assigned = !canManage && event.visibility === '関係者のみ' && selfRecorderId ? [...new Set([...values, selfRecorderId])] : values;
                  update('recorderProfileIds', assigned);
                }} />
              </fieldset>}
              {event.eventType !== '職員休み' && childrenList.length > 0 && <CheckGrid title="対象児童" values={event.childIds} options={childrenList.map((child) => ({ id: child.id, label: child.name }))} onChange={(values) => update('childIds', values)} />}
              {!recorderProfiles.length && !childrenList.length && <p className="text-xs text-slate-600">個人端末では対象者の名簿を表示しません。新規予定で「関係者のみ」を選んだ場合は、自分が対象職員になります。</p>}
            </fieldset>
          </EventDisclosure>
          <EventDisclosure id="calendar-event-options" title="繰り返し・通知" hint={[event.recurrence !== 'なし' ? event.recurrence : '', event.notificationEnabled ? '通知あり' : ''].filter(Boolean).join('・')} open={optionsOpen} onToggle={() => setOptionsOpen((open) => !open)}>
            <fieldset disabled={!canEdit || saving} className="space-y-3">
              <label className={label}>繰り返し<select value={event.recurrence} onChange={(ev) => update('recurrence', ev.target.value as CalendarRecurrence)} className={control}>{(['なし', '毎日', '毎週', '毎月'] as CalendarRecurrence[]).map((value) => <option key={value}>{value}</option>)}</select></label>
              <label className="flex min-h-11 items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700"><input type="checkbox" checked={event.notificationEnabled} onChange={(ev) => update('notificationEnabled', ev.target.checked)} className="h-4 w-4 shrink-0 accent-teal-700" /><span>予定前の自動通知<span className="block text-xs font-normal text-slate-600">予定時刻が近づいたら登録端末へ通知します</span></span></label>
            </fieldset>
          </EventDisclosure>
        </div>
        {transportRuns && isCalendarStaffBusyEvent(event) && <section className="space-y-2 rounded-xl border border-slate-200 p-3" aria-label="配車との重複確認">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-black">配車との重複確認</h4>
            {(event.endDate || event.recurrence !== 'なし') && <label className="text-xs font-bold">確認日 <input type="date" aria-label="配車の確認日" min={event.date} max={event.endDate || undefined} value={checkDate} onChange={e => setCheckDay(e.target.value)} className="rounded-lg border bg-white p-2"/></label>}
          </div>
          {setupNeeds.length ? <p className="text-xs text-amber-900">確認に必要な項目：{setupNeeds.join('・')}</p>
            : !event.recorderProfileIds.length ? <p className="text-xs text-slate-600">担当職員を設定すると確認できます。</p>
            : !eventOccursOn(event, checkDate) ? <p className="text-xs text-slate-600">この日には予定がありません。</p>
            : !event.allDay && event.startTime && event.endTime && event.startTime >= event.endTime && !event.endDate ? <p className="text-xs text-amber-900">時間の前後関係を確認してください。</p>
            : !read.ready ? <OperationalPeriodStatus {...read}/>
            : conflicts.length ? <ul className="space-y-1 text-sm text-amber-950">{conflicts.map(({run, recorderIds}) => <li key={run.id} className="rounded-lg bg-amber-50 p-2">
              <strong>{run.name}（{run.direction}）</strong>　{run.startTime}〜{run.endTime}<br/>
              <span className="text-xs">重複：{recorderIds.map(id => recorderProfiles.find(p => p.id === id)?.displayName || '担当職員').join('・')}</span>
              {onOpenRun && <button type="button" disabled={saving} className="ml-2 min-h-10 rounded border border-amber-400 bg-white px-2 font-bold" onClick={() => onOpenRun(checkDate, run.id)}>この便を開く</button>}
            </li>)}</ul>
            : <p className="text-xs text-slate-600">{checkDate}：対象の配車との重複は見つかりませんでした。</p>}
        </section>}
        {onOpenRelated && relatedEvent && (['事業所行事','外出','会議','保護者面談'].includes(relatedEvent.eventType)) && <section className="space-y-2 rounded-xl border border-teal-200 bg-teal-50 p-3">
          <h4 className="text-sm font-black">関連する作業</h4>
          <div className="flex flex-wrap gap-2">
            {['事業所行事','外出'].includes(relatedEvent.eventType) && <button type="button" disabled={saving} className={toolbarButton} onClick={() => onOpenRelated('activity')}>活動・指導案を開く</button>}
            {['会議','保護者面談'].includes(relatedEvent.eventType) && <button type="button" disabled={saving} className={toolbarButton} onClick={() => onOpenRelated('meeting')}>会議支援を開く</button>}
            {relatedEvent.eventType === '外出' && childrenList.some(child => relatedEvent.childIds.includes(child.id) && childCareTypes(child).includes(VISITING_SERVICE))
              && <button type="button" disabled={saving} className={toolbarButton} onClick={() => onOpenRelated('visit')}>訪問支援報告書を開く</button>}
          </div>
          <p className="text-xs text-slate-600">{canCarryCalendarEvent(relatedEvent)
            ? '保存済みの単発予定を使います。ここでは関連書類を作成・確定しません。'
            : '限定公開または繰り返しの予定は、関連画面だけを開きます。予定の情報は引き継ぎません。'}</p>
        </section>}
      </div>

      <footer className="calendar-event-drawer-footer shrink-0 border-t border-slate-200 bg-white px-4 pt-3 sm:px-5">
        {error && <p role="alert" className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-sm font-bold text-rose-800">{error}</p>}
        <div className="flex items-center justify-end gap-2">
          {canEdit && canDelete && <button type="button" disabled={saving} onClick={onDelete} className="mr-auto inline-flex min-h-11 items-center justify-center gap-1 rounded-lg px-2 text-sm font-bold text-rose-700 hover:bg-rose-50"><Trash2 aria-hidden="true" className="h-4 w-4" />削除</button>}
          <button type="button" disabled={saving} onClick={onClose} className={`${toolbarButton} !min-h-11`}>閉じる</button>
          {canEdit && <button type="button" disabled={saving} onClick={onSave} className="min-h-11 rounded-lg bg-teal-700 px-5 text-sm font-black text-white hover:bg-teal-800 disabled:opacity-50">{saving ? '保存中…' : '保存'}</button>}
        </div>
      </footer>
    </dialog>,
    document.body,
  );
}

function EventDisclosure({ id, title, hint, open, onToggle, children }: {
  id: string; title: string; hint: string; open: boolean; onToggle: () => void; children: React.ReactNode;
}) {
  return <div className="rounded-xl border border-slate-200 bg-white">
    <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left hover:bg-slate-50">
      <span className="min-w-0 flex-1 text-sm font-bold text-slate-800">{title}</span>
      {hint && <span className="max-w-[42%] truncate text-xs text-slate-600">{hint}</span>}
      <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 text-slate-500 ${open ? 'rotate-180' : ''}`} />
    </button>
    <div id={id} hidden={!open} className="border-t border-slate-100 p-3">{open && children}</div>
  </div>;
}

function CheckGrid({ title, values, options, onChange }: { title: string; values: string[]; options: { id: string; label: string }[]; onChange: (values: string[]) => void }) {
  const [search, setSearch] = useState('');
  const displayed = options.filter((option) => option.label.normalize('NFKC').toLowerCase().includes(search.normalize('NFKC').toLowerCase()));
  return <div><p className="mb-2 text-sm font-bold text-slate-700">{title}（検索・複数選択可）</p><label className="relative mb-2 block"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`${title}を検索`} className="min-h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm" /></label><div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-2 sm:grid-cols-3">{displayed.map((option) => { const selected = values.includes(option.id); return <button key={option.id} type="button" onClick={() => onChange(selected ? values.filter((id) => id !== option.id) : [...values, option.id])} className={`min-h-10 rounded-lg border px-2 text-xs font-bold ${selected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{option.label}</button>; })}{displayed.length === 0 && <p className="col-span-full p-3 text-center text-xs text-slate-400">一致する候補がありません</p>}</div></div>;
}

function datesForView(view: CalendarView, selectedDate: string) {
  const selected = new Date(`${selectedDate}T00:00:00`);
  if (view === 'day') return [selectedDate];
  const start = new Date(selected);
  if (view === 'week') start.setDate(start.getDate() - start.getDay());
  else {
    start.setDate(1);
    start.setDate(start.getDate() - start.getDay());
  }
  const length = view === 'week' ? 7 : 42;
  return Array.from({ length }, (_, index) => {
    const date = new Date(start);
    date.setDate(date.getDate() + index);
    return localDate(date);
  });
}

function eventOccursInRange(event: CalendarEvent, start: string, end: string) {
  if (event.recurrence !== 'なし') return event.date <= end && (!event.endDate || event.endDate >= start);
  return event.date <= end && (event.endDate || event.date) >= start;
}

function eventSegment(event: CalendarEvent, date: string, weekStart: string, weekEnd: string) {
  if (event.recurrence !== 'なし') return { starts: true, ends: true, showLabel: true };
  const displayStart = event.date < weekStart ? weekStart : event.date;
  const eventEnd = event.endDate || event.date;
  const displayEnd = eventEnd > weekEnd ? weekEnd : eventEnd;
  return {
    starts: date === displayStart,
    ends: date === displayEnd,
    showLabel: date === displayStart,
  };
}

const japaneseHolidayCache = new Map<number, Set<string>>();

function isJapaneseHoliday(date: string) {
  const year = Number(date.slice(0, 4));
  let holidays = japaneseHolidayCache.get(year);
  if (!holidays) {
    holidays = buildJapaneseHolidays(year);
    japaneseHolidayCache.set(year, holidays);
  }
  return holidays.has(date);
}

function buildJapaneseHolidays(year: number) {
  const holidays = new Set<string>();
  const add = (month: number, day: number) => holidays.add(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
  const nthMonday = (month: number, nth: number) => {
    const first = new Date(year, month - 1, 1);
    return 1 + ((8 - first.getDay()) % 7) + (nth - 1) * 7;
  };
  const vernal = Math.floor(20.8431 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
  const autumnal = Math.floor(23.2488 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
  add(1, 1); add(1, nthMonday(1, 2)); add(2, 11);
  if (year >= 2020) add(2, 23);
  add(3, vernal); add(4, 29); add(5, 3); add(5, 4); add(5, 5);
  if (year === 2020) { add(7, 23); add(7, 24); add(8, 10); }
  else if (year === 2021) { add(7, 22); add(7, 23); add(8, 8); }
  else { add(7, nthMonday(7, 3)); add(8, 11); }
  add(9, nthMonday(9, 3)); add(9, autumnal);
  if (year === 2020) add(7, 24);
  else if (year === 2021) add(7, 23);
  else add(10, nthMonday(10, 2));
  add(11, 3); add(11, 23);

  // 国民の休日（祝日に挟まれた平日）
  for (let month = 1; month <= 12; month += 1) {
    const lastDay = new Date(year, month, 0).getDate();
    for (let day = 2; day < lastDay; day += 1) {
      const current = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (holidays.has(current)) continue;
      const previous = localDate(new Date(year, month - 1, day - 1));
      const next = localDate(new Date(year, month - 1, day + 1));
      if (holidays.has(previous) && holidays.has(next)) holidays.add(current);
    }
  }
  // 振替休日（日曜の祝日後、最初の祝日でない日）
  [...holidays].sort().forEach((holiday) => {
    const source = new Date(`${holiday}T12:00:00`);
    if (source.getDay() !== 0) return;
    const substitute = new Date(source);
    do substitute.setDate(substitute.getDate() + 1); while (holidays.has(localDate(substitute)));
    if (substitute.getFullYear() === year) holidays.add(localDate(substitute));
  });
  return holidays;
}

function shiftCalendarPeriod(date: string, view: CalendarView, amount: number) {
  const next = new Date(`${date}T12:00:00`);
  if (view === 'month') {
    const targetDay = next.getDate();
    next.setDate(1);
    next.setMonth(next.getMonth() + amount);
    next.setDate(Math.min(targetDay, new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()));
  }
  else next.setDate(next.getDate() + amount * (view === 'week' ? 7 : 1));
  return localDate(next);
}

function localDate(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
function createUuid() { return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `calendar-${Date.now()}-${Math.random().toString(16).slice(2)}`; }
