import test from 'node:test';
import assert from 'node:assert/strict';
import type { AttendanceRecord } from '../types';
import { isShiftLocked, manualShiftError, sameShiftVersion, validShiftDate } from './manualShift';

const row: AttendanceRecord = {
  id: 'first', recorderProfileId: 'staff', recorderName: '試験', date: '2026-12-08', status: '勤務予定',
  scheduledStartTime: '09:30', scheduledEndTime: '18:15', scheduledBreakMinutes: 45, breakPeriods: [],
  createdAt: '2026-12-08T09:00:00Z', updatedAt: '2026-12-08T09:00:00Z',
};

test('manual shifts require valid dates, times, and a break shorter than the shift', () => {
  assert.equal(validShiftDate(row.date), true);
  assert.equal(validShiftDate('2026-02-29'), false);
  assert.equal(validShiftDate('2028-02-29'), true);
  assert.equal(validShiftDate(''), false);
  assert.equal(manualShiftError(row), null);
  assert.match(manualShiftError({ ...row, scheduledEndTime: undefined })!, /時刻を入力/);
  assert.match(manualShiftError({ ...row, scheduledEndTime: row.scheduledStartTime })!, /より後/);
  assert.match(manualShiftError({ ...row, scheduledEndTime: '10:15' })!, /勤務時間より短く/);
  assert.match(manualShiftError({ ...row, scheduledBreakMinutes: -5 })!, /0～480/);
  assert.match(manualShiftError({ ...row, scheduledBreakMinutes: 15.5 })!, /整数/);
  assert.equal(manualShiftError({ status: '欠勤' }), null);
});

test('punch and actual-break evidence is readonly and stale row versions do not match', () => {
  assert.equal(isShiftLocked(row), false);
  assert.equal(isShiftLocked({ ...row, clockInAt: row.updatedAt }), true);
  assert.equal(isShiftLocked({ ...row, status: '退勤済み' }), true);
  assert.equal(isShiftLocked({ ...row, confirmedBreakMinutes: 0 }), true);
  assert.equal(isShiftLocked({ ...row, breakPeriods: [{ startedAt: row.updatedAt }] }), true);
  assert.equal(sameShiftVersion(row, { ...row }), true);
  assert.equal(sameShiftVersion(undefined, row), false);
  assert.equal(sameShiftVersion(row, { ...row, updatedAt: '2026-12-08T09:01:00Z' }), false);
  assert.equal(sameShiftVersion(row, { ...row, date: '2026-12-09' }), false);
});
