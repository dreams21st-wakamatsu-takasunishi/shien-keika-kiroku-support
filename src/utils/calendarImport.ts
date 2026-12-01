import type { CalendarEvent, CalendarEventType, CalendarVisibility } from '../types';

export const CALENDAR_IMPORT_LIMIT = 100;
export const CALENDAR_IMPORT_COLUMNS = ['開始日', '予定名', '終了日', '開始時刻', '終了時刻', '種類', '場所', '補足'] as const;
export type CalendarImportVisibility = Extract<CalendarVisibility, '管理者のみ' | '全体'>;
export type CalendarImportEntry = Pick<CalendarEvent, 'title' | 'date' | 'endDate' | 'allDay' | 'startTime' | 'endTime' | 'eventType' | 'location' | 'note'>;
export type CalendarImportRow = { line: number; status: 'ready' | 'existing' | 'repeated'; entry: CalendarImportEntry } | { line: number; status: 'invalid'; error: string };
export type CalendarImportResult = { rows: CalendarImportRow[]; error?: string };

const TYPE_COLORS: Partial<Record<CalendarEventType, string>> = {
  会議: '#4f46e5', 外出: '#0891b2', 朝礼: '#0f766e', 研修: '#7c3aed', 保護者面談: '#db2777',
  学校行事: '#2563eb', 事業所行事: '#059669', 提出期限: '#b45309', その他: '#475569',
};

function matchesDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(time.valueOf()) && time.toISOString().slice(0, 10) === value;
}

function dateValue(value: string) {
  const match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value);
  const date = match ? `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}` : value;
  return matchesDate(date) ? date : '';
}

function timeValue(value: string) {
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(value);
  return match && Number(match[1]) < 24 ? `${match[1].padStart(2, '0')}:${match[2]}` : '';
}

function readDelimited(text: string, delimiter: string) {
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [], cell = '', quoted = false, closedQuote = false, line = 1, rowLine = 1;
  for (let index = 0; index <= text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { cell += '"'; index += 1; }
      else if (char === '"') { quoted = false; closedQuote = true; }
      else if (char === undefined) throw new Error(`${rowLine}行目の引用符が閉じていません。`);
      else { cell += char; if (char === '\n') line += 1; }
    } else if (char === delimiter || char === '\n' || char === undefined) {
      cells.push(cell);
      cell = '';
      closedQuote = false;
      if (char !== delimiter) {
        if (cells.some((value) => value.trim())) rows.push({ cells, line: rowLine });
        cells = [];
        rowLine = ++line;
      }
    } else if (char === '"' && !cell && !closedQuote) quoted = true;
    else if (closedQuote) throw new Error(`${rowLine}行目の引用符の後に区切りがありません。`);
    else cell += char;
  }
  return rows;
}

// Compare the schedule itself, not the type, note or visibility. Import must
// never overwrite an existing appointment to change those fields.
export function calendarImportKey(entry: CalendarImportEntry) {
  return JSON.stringify([
    entry.title.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase(),
    entry.date, entry.endDate || entry.date,
    entry.allDay, entry.allDay ? '' : entry.startTime?.slice(0, 5) || '', entry.allDay ? '' : entry.endTime?.slice(0, 5) || '',
  ]);
}

export function previewCalendarImport(input: string, existing: CalendarEvent[]): CalendarImportResult {
  if (input.length > 150_000) return { rows: [], error: '入力が長すぎます。予定を分けて貼り付けてください。' };
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const first = text.split('\n').find((line) => line.trim()) || '';
  let records: ReturnType<typeof readDelimited>;
  try {
    records = readDelimited(text, first.includes('\t') ? '\t' : ',');
  } catch (error) {
    return { rows: [], error: (error as Error).message };
  }
  if (!records.length) return { rows: [], error: '見出し行と予定を貼り付けてください。' };
  const header = records[0].cells.map((cell) => cell.trim());
  const unknown = header.filter((cell) => !CALENDAR_IMPORT_COLUMNS.some((column) => column === cell));
  if (unknown.length || new Set(header).size !== header.length || !header.includes('開始日') || !header.includes('予定名')) {
    return { rows: [], error: '見出し行には「開始日」と「予定名」が必要です。列名と区切りを入力例に合わせてください。' };
  }
  if (records.length === 1) return { rows: [], error: '見出し行の下に予定を入力してください。' };
  if (records.length - 1 > CALENDAR_IMPORT_LIMIT) return { rows: [], error: `一度に確認できる予定は${CALENDAR_IMPORT_LIMIT}件までです。` };
  const existingKeys = new Set(existing.filter((event) => event.recurrence === 'なし').map(calendarImportKey));
  const seen = new Set<string>();
  const rows = records.slice(1).map(({ line, cells }): CalendarImportRow => {
    const field = (name: typeof CALENDAR_IMPORT_COLUMNS[number]) => (cells[header.indexOf(name)] || '').trim();
    const invalid = (error: string): CalendarImportRow => ({ line, status: 'invalid', error });
    if (cells.length > header.length && cells.slice(header.length).some((cell) => cell.trim())) return invalid('見出しより列が多くなっています。');
    const title = field('予定名');
    if (!title || [...title].length > 160) return invalid('予定名を1〜160文字で入力してください。');
    const dateText = field('開始日'), endDateText = field('終了日');
    const date = dateValue(dateText), endDate = dateValue(endDateText);
    if (!date || (endDateText && (!endDate || endDate < date))) return invalid('開始日・終了日を確認してください。終了日は開始日以降です。');
    const startText = field('開始時刻'), endText = field('終了時刻');
    const startTime = timeValue(startText), endTime = timeValue(endText);
    if ((startText && !startTime) || (endText && (!startTime || !endTime || endTime <= startTime))) {
      return invalid('時刻をHH:MMで入力し、終了時刻は開始時刻より後にしてください。');
    }
    const eventType = (field('種類') || 'その他') as CalendarEventType;
    if (!Object.hasOwn(TYPE_COLORS, eventType)) return invalid(eventType === '職員休み'
      ? 'シフトに反映する職員休みは、対象職員を選んで個別に登録してください。'
      : '種類が合いません。入力例の種類から選ぶか、空欄にしてください。');
    const entry: CalendarImportEntry = {
      title, date, endDate: endDate || undefined, allDay: !startTime,
      startTime: startTime || undefined, endTime: endTime || undefined,
      eventType, location: field('場所') || undefined, note: field('補足') || undefined,
    };
    const key = calendarImportKey(entry);
    const status = existingKeys.has(key) ? 'existing' : seen.has(key) ? 'repeated' : 'ready';
    seen.add(key);
    return { line, status, entry };
  });
  return { rows };
}

export function buildCalendarImportEvents(entries: CalendarImportEntry[], visibility: CalendarImportVisibility, now: string, id: () => string): CalendarEvent[] {
  return entries.map((entry) => ({
    ...entry, id: id(), visibility, recorderProfileIds: [], childIds: [],
    notificationEnabled: false, recurrence: 'なし', color: TYPE_COLORS[entry.eventType] || '#475569',
    createdAt: now, updatedAt: now,
  }));
}
