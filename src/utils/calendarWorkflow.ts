import type { CalendarEvent, TransportRun } from '../types';

const busyTypes = new Set<CalendarEvent['eventType']>(['会議', '研修', '朝礼', '保護者面談', '外出', '事業所行事', '職員休み']);
const agendaTypes = new Set<CalendarEvent['eventType']>(['会議', '研修', '朝礼', '保護者面談', '外出', '学校行事', '事業所行事', '職員休み', '提出期限', 'その他']);
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
export const isCalendarStaffBusyEvent = (event: CalendarEvent) => busyTypes.has(event.eventType);
export const canCarryCalendarEvent = (event: CalendarEvent) => event.visibility === '全体' && event.recurrence === 'なし';

export function workEventOccursOn(event: CalendarEvent, date: string): boolean {
  if (!date || date < event.date || (event.endDate && date > event.endDate)) return false;
  if (event.recurrence === 'なし') return date <= (event.endDate || event.date);
  if (event.recurrence === '毎日') return true;
  const start = new Date(event.date + 'T12:00:00Z'), current = new Date(date + 'T12:00:00Z');
  return event.recurrence === '毎週' ? start.getUTCDay() === current.getUTCDay() : start.getUTCDate() === current.getUTCDate();
}

export function calendarSetupNeeds(event: CalendarEvent): string[] {
  if (!isCalendarStaffBusyEvent(event)) return [];
  return [
    ...(!event.recorderProfileIds.length ? ['担当職員'] : []),
    ...(!event.allDay && (!event.startTime || !event.endTime) ? ['開始・終了時刻'] : []),
  ];
}

export function calendarDayAgenda(events: CalendarEvent[], date: string): CalendarEvent[] {
  return events.filter(e => agendaTypes.has(e.eventType) && workEventOccursOn(e, date))
    .sort((a, b) => Number(b.allDay) - Number(a.allDay)
      || (a.startTime || '99:99').localeCompare(b.startTime || '99:99') || a.title.localeCompare(b.title, 'ja'));
}

export function calendarAgendaTime(event: CalendarEvent, date: string): string {
  if (event.allDay) return '終日';
  return calendarWindow(event, date)?.join('〜') ?? [event.startTime, event.endTime].filter(Boolean).join('〜');
}

function calendarWindow(event: CalendarEvent, date: string): [string, string] | undefined {
  if (!workEventOccursOn(event, date)) return undefined;
  if (event.allDay) return ['00:00', '24:00'];
  if (!timePattern.test(event.startTime || '') || !timePattern.test(event.endTime || '')) return undefined;
  const continuing = event.recurrence === 'なし';
  const start = continuing && date > event.date ? '00:00' : event.startTime!;
  const end = continuing && date < (event.endDate || event.date) ? '24:00' : event.endTime!;
  return start < end ? [start, end] : undefined;
}

export function calendarRunConflicts(event: CalendarEvent, runs: TransportRun[], date: string) {
  const window = isCalendarStaffBusyEvent(event) ? calendarWindow(event, date) : undefined;
  if (!window || !event.recorderProfileIds.length) return [];
  const [start, end] = window, staff = new Set(event.recorderProfileIds);
  return runs.filter(run => run.date === date
      && timePattern.test(run.startTime) && timePattern.test(run.endTime) && run.startTime < run.endTime
      && start < run.endTime && run.startTime < end)
    .flatMap(run => {
      const recorderIds = [...new Set([run.driverRecorderProfileId, ...run.assistantRecorderProfileIds]
        .filter((id): id is string => Boolean(id && staff.has(id))))];
      return recorderIds.length ? [{ run, recorderIds }] : [];
    });
}

export function calendarAgendaLine(event: CalendarEvent, date: string, staffNames: ReadonlyMap<string, string>): string {
  const names = event.recorderProfileIds.flatMap(id => staffNames.get(id) || []);
  return [calendarAgendaTime(event, date) || '時刻未設定', event.title,
    names.length ? `担当：${names.join('・')}` : '', event.location ? `場所：${event.location}` : '']
    .filter(Boolean).join(' ／ ');
}
