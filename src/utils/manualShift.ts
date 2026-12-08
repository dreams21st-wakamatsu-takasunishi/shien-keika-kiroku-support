import type { AttendanceRecord, AttendanceStatus } from '../types';

export const CLOCKED_SHIFT_STATUSES: readonly AttendanceStatus[] = ['出勤中', '休憩中', '退勤済み'];
export const MANUAL_SHIFT_STATUSES: readonly AttendanceStatus[] = ['勤務予定', '遅刻', '早退', '欠勤', '研修'];

export function isShiftLocked(record?: AttendanceRecord) {
  return Boolean(record && (record.clockInAt || record.clockOutAt || record.breakPeriods?.length
    || record.breakConfirmedAt || record.confirmedBreakMinutes != null || CLOCKED_SHIFT_STATUSES.includes(record.status)));
}

export function validShiftDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export type ShiftSchedule = Pick<AttendanceRecord, 'status' | 'scheduledStartTime' | 'scheduledEndTime' | 'scheduledBreakMinutes' | 'note'>;

export function manualShiftError(schedule: ShiftSchedule) {
  if (schedule.status === '欠勤') return null;
  const minutes = (time?: string) => {
    if (!time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
    const [hour, minute] = time.split(':').map(Number);
    return hour * 60 + minute;
  };
  const from = minutes(schedule.scheduledStartTime), to = minutes(schedule.scheduledEndTime);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return '開始時刻と終了時刻を入力してください。';
  if (from >= to) return '終了時刻は開始時刻より後にしてください。';
  const rest = schedule.scheduledBreakMinutes ?? 0;
  if (!Number.isInteger(rest) || rest < 0 || rest > 480 || rest >= to - from) {
    return '休憩は0～480分の整数で、勤務時間より短くしてください。';
  }
  return null;
}

export function sameShiftVersion(current: AttendanceRecord | undefined, expected: AttendanceRecord) {
  return Boolean(current && current.id === expected.id && current.date === expected.date
    && current.recorderProfileId === expected.recorderProfileId && current.updatedAt === expected.updatedAt);
}
