import test from 'node:test';
import assert from 'node:assert/strict';
import type { CalendarEvent, TransportRun } from '../types';
import { calendarAgendaLine, calendarDayAgenda, calendarRunConflicts, calendarSetupNeeds, canCarryCalendarEvent, workEventOccursOn } from './calendarWorkflow';
import { activityFromCalendar, copyActivity } from './activityPlans';

const date = '2026-12-02';
const base = { id: 'evt', title: '架空会議', eventType: '会議', date, recurrence: 'なし', allDay: false, startTime: '10:00', endTime: '11:00',
  location: '会議室', note: '共有文へ自動で含めない情報', recorderProfileIds: ['staff-a'], childIds: ['child-a'], visibility: '全体' } as CalendarEvent;
const run = (id: string, startTime: string, endTime: string, patch: Partial<TransportRun> = {}) =>
  ({ id, date, startTime, endTime, driverRecorderProfileId: 'staff-a', assistantRecorderProfileIds: [], ...patch } as TransportRun);

test('calendar warns for an assigned driver or assistant but does not guess from a label', () => {
  const rows = [run('driver', '09:50', '10:10'), run('boundary', '11:00', '12:00'),
    run('escort', '10:15', '10:20', { driverRecorderProfileId: 'other', assistantRecorderProfileIds: ['staff-a', 'staff-a'] }),
    run('other-day', '10:00', '11:00', { date: '2026-12-03' })];
  assert.deepEqual(calendarRunConflicts(base, rows, date).map(x => [x.run.id, ...x.recorderIds]), [['driver', 'staff-a'], ['escort', 'staff-a']]);
  const imported = { ...base, recorderProfileIds: [], endTime: undefined };
  assert.deepEqual(calendarSetupNeeds(imported), ['担当職員', '開始・終了時刻']);
  assert.deepEqual(calendarRunConflicts(imported, rows, date), []);
  assert.deepEqual(calendarRunConflicts({ ...base, eventType: '提出期限' }, rows, date), []);
});

test('calendar checks only occurrences of a series and uses day boundaries for a continuous event', () => {
  const weekly = { ...base, recurrence: '毎週' as const };
  assert.equal(workEventOccursOn(weekly, '2026-12-03'), false);
  assert.equal(workEventOccursOn(weekly, '2026-12-09'), true);
  assert.equal(calendarRunConflicts(weekly, [run('weekly', '10:00', '11:00', { date: '2026-12-09' })], '2026-12-09').length, 1);
  const allDay = { ...base, allDay: true };
  assert.equal(calendarRunConflicts(allDay, [run('early', '08:00', '09:00')], date).length, 1);
  const multiple = { ...base, endDate: '2026-12-04' };
  assert.equal(calendarRunConflicts(multiple, [run('early', '08:00', '09:00', { date: '2026-12-03' })], '2026-12-03').length, 1);
  assert.equal(calendarRunConflicts(multiple, [run('late', '11:00', '12:00', { date: '2026-12-04' })], '2026-12-04').length, 0);
});

test('selected day agenda preserves configured times and leaves private notes and child identifiers out of copied lines', () => {
  const allDay = { ...base, id: 'whole', allDay: true };
  const hiddenType = { ...base, id: 'legacy', eventType: '欠席' as const };
  assert.deepEqual(calendarDayAgenda([base, hiddenType, allDay], date).map(e => e.id), ['whole', 'evt']);
  assert.equal(calendarAgendaLine(base, date, new Map([['staff-a', '架空職員']])), '10:00〜11:00 ／ 架空会議 ／ 担当：架空職員 ／ 場所：会議室');
  assert.equal(canCarryCalendarEvent({ ...base, visibility: '管理者のみ' }), false);
  assert.equal(canCarryCalendarEvent({ ...base, visibility: '関係者のみ' }), false);
  assert.equal(canCarryCalendarEvent({ ...base, recurrence: '毎週' }), false);
  assert.equal(canCarryCalendarEvent(base), true);
});

test('activity plan uses only scheduling fields, starts as a draft and does not copy a calendar link when duplicated', () => {
  const source = { ...base, eventType: '外出' as const };
  const plan = activityFromCalendar(source);
  assert.equal(plan.id, '');
  assert.equal(plan.status, '下書き');
  assert.equal(plan.date, date);
  assert.equal(plan.kind, '外出');
  assert.equal(plan.content.location, '会議室');
  assert.equal(plan.content.startTime, '10:00');
  assert.equal(plan.content.calendarEventId, source.id);
  assert.equal(plan.content.summary, '');
  assert.equal(activityFromCalendar({ ...source, allDay: true }).content.startTime, '');
  assert.equal(copyActivity(plan).content.calendarEventId, undefined);
  assert.equal(copyActivity(plan, true).content.calendarEventId, undefined);
});
