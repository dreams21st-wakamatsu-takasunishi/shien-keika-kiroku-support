import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendarImportEvents, CALENDAR_IMPORT_LIMIT, previewCalendarImport } from './calendarImport';
import { calendarWeekRows } from './calendarWeekLayout';

test('calendar import preserves timed, all-day and multi-day appointments', () => {
  const result = previewCalendarImport([
    '開始日\t予定名\t終了日\t開始時刻\t終了時刻\t種類\t場所\t補足',
    '2027/1/14\t職員研修\t\t9:00\t10:30\t研修\t会議室\t"資料\n持参"',
    '2027-01-18\t学校行事\t2027-01-20\t\t\t学校行事',
  ].join('\r\n'), []);
  const rows = result.rows.flatMap((row) => row.status === 'ready' ? [row.entry] : []);
  assert.deepEqual(rows.map((row) => [row.date, row.endDate, row.allDay, row.startTime, row.endTime, row.note]), [
    ['2027-01-14', undefined, false, '09:00', '10:30', '資料\n持参'],
    ['2027-01-18', '2027-01-20', true, undefined, undefined, undefined],
  ]);
  assert.equal(result.rows[1].line, 4);
  const entries = buildCalendarImportEvents(rows, '管理者のみ', '2026-12-01T00:00:00Z', () => 'id');
  assert.ok(entries.every((event) => event.visibility === '管理者のみ' && !event.notificationEnabled && event.recurrence === 'なし' && !event.childIds.length && !event.recorderProfileIds.length));
  assert.notEqual(entries[0].color, entries[1].color);
});

test('calendar import flags duplicates without merging different occurrences or changing notes', () => {
  const original = previewCalendarImport('開始日,予定名,補足\n2027-01-14,"学校, 会議",元のメモ', []);
  const rows = original.rows.flatMap((row) => row.status === 'ready' ? [row.entry] : []);
  const existing = buildCalendarImportEvents(rows, '管理者のみ', '2026-12-01T00:00:00Z', () => 'original');
  const result = previewCalendarImport('\uFEFF開始日,予定名,開始時刻,補足\n2027-01-14,"学校, 会議",,新しいメモ\n2027-01-14,"学校, 会議",13:00,別回\n2027-01-14,"学校,  会議",13:00,重複\n2027-01-15,"学校, 会議",13:00,翌日', existing);
  assert.deepEqual(result.rows.map((row) => row.status), ['existing', 'ready', 'repeated', 'ready']);
  assert.equal(existing[0].note, '元のメモ');
  assert.equal(existing[0].visibility, '管理者のみ');
});

test('calendar import refuses invalid date/time, unrecognized types and shift-changing leave', () => {
  const bad = previewCalendarImport('開始日,予定名,終了日,開始時刻,終了時刻,種類\n2027-02-29,不正日\n2027-01-02,逆順,2027-01-01\n2027-01-02,終了のみ,,,10:00\n2027-01-02,逆順時刻,,11:00,10:00\n2027-01-02,休暇,,,,職員休み\n2027-01-02,未定義,,,,その他2', []);
  assert.deepEqual(bad.rows.map((row) => row.status), Array(6).fill('invalid'));
  assert.match(previewCalendarImport('開始日,備考\n2027-01-01,テスト', []).error!, /見出し/);
  assert.match(previewCalendarImport('開始日,予定名\n2027-01-01,"切れた引用符', []).error!, /引用符/);
  assert.match(previewCalendarImport(['開始日,予定名', ...Array(CALENDAR_IMPORT_LIMIT + 1).fill('2027-01-01,予定')].join('\n'), []).error!, /100件/);
});

test('calendar weeks reuse display rows without hiding events on unrelated dates', () => {
  const dates = ['01', '02', '03', '04', '05', '06', '07'];
  const events = [
    { title: '長期休業', days: ['01', '02', '03'] },
    { title: '会議', days: ['01'] },
    { title: '研修', days: ['01'] },
    { title: '部会', days: ['01'] },
    { title: '別日', days: ['07'] },
  ];
  const rows = calendarWeekRows(dates, events, (event, date) => event.days.includes(date));
  assert.deepEqual(rows[0].slice(0, 3), [events[0], events[0], events[0]]);
  assert.equal(rows[3][0], events[3]);
  assert.equal(rows[0][6], events[4]);
  assert.equal(rows.slice(3).filter((row) => row[6]).length, 0);
});
