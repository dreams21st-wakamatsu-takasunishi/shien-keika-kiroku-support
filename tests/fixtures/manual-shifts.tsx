import React from 'react';
import { createRoot } from 'react-dom/client';
import { StaffShiftManager } from '../../src/components/StaffShiftManager';
import { deleteAttendanceRecord, saveManualAttendanceShift } from '../../src/services/dataService';
import type { AttendanceRecord, RecorderProfile, StaffShiftRequest } from '../../src/types';
import '../../src/index.css';

const org = '11111111-1111-4111-8111-111111111111', date = '2026-12-08', stamp = '2026-12-07T01:00:00Z';
const profiles: RecorderProfile[] = [
  { id: 'staff-a', displayName: '架空職員A', active: true, employmentType: 'full_time' },
  { id: 'staff-b', displayName: '架空職員B', active: true, employmentType: 'part_time' },
];
const initial: AttendanceRecord[] = [
  { id: 'shift-a', recorderProfileId: 'staff-a', recorderName: '架空職員A', date, status: '勤務予定', scheduledStartTime: '09:00', scheduledEndTime: '18:00', scheduledBreakMinutes: 45, breakPeriods: [], createdAt: stamp, updatedAt: stamp },
  { id: 'shift-b', recorderProfileId: 'staff-b', recorderName: '架空職員B', date, status: '出勤中', scheduledStartTime: '09:00', scheduledEndTime: '17:00', clockInAt: '2026-12-08T00:00:00Z', breakPeriods: [], createdAt: stamp, updatedAt: stamp },
];
const requests: StaffShiftRequest[] = [{ id: 'want-a', recorderProfileId: 'staff-a', recorderName: '架空職員A', requestedDate: date, requestedStartTime: '09:30', requestedEndTime: '17:30', status: '申請中', createdAt: stamp, updatedAt: stamp }];

function Fixture() {
  const [records, setRecords] = React.useState(initial);
  return <main className="mx-auto max-w-6xl p-3">
    <p className="mb-2 text-sm">架空データ：シフト手動登録の操作確認</p>
    <StaffShiftManager templates={[]} records={records} recorderProfiles={profiles} shiftRequests={requests} selectedDate={date}
      onSaveRecords={() => { throw new Error('Synthetic test must use the guarded manual service'); }}
      onSaveManualShift={async (record, expected) => {
        const saved = await saveManualAttendanceShift(org, record, expected);
        setRecords(current => [...current.filter(item => item.id !== saved.id), saved]);
      }}
      onDeleteRecord={async record => {
        await deleteAttendanceRecord(org, record);
        setRecords(current => current.filter(item => item.id !== record.id));
      }}
    />
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture />);
