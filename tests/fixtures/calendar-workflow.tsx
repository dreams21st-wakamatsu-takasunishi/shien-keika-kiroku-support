// Synthetic data only. Run Vite with VITE_FORCE_LOCAL_MODE=true.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CalendarPanel } from '../../src/components/CalendarPanel';
import { CalendarDocumentReview, type CalendarDocumentTarget } from '../../src/components/CalendarDocumentReview';
import { ChildDocumentWorkspace } from '../../src/components/ChildDocumentWorkspace';
import { ActivityPlanWorkspace } from '../../src/components/ActivityPlanWorkspace';
import { VisitingReportWorkspace } from '../../src/components/VisitingReportWorkspace';
import { MorningMeetingPanel } from '../../src/components/MorningMeetingPanel';
import { MeetingWorkspace } from '../../src/meeting/MeetingWorkspace';
import { getLocalDateString } from '../../src/utils/weekdays';
import type { DocumentRegister } from '../../src/utils/childDocuments';
import type { CalendarEvent, ChildProfile, MorningMeetingRecord, RecorderProfile, TransportRun, UserProfile } from '../../src/types';
import '../../src/index.css';

const day = getLocalDateString();
const staff = [{ id: 'a', displayName: '架空職員', active: true }] as RecorderProfile[];
const children = [{ id: 'child', name: '架空児童', careType: '放課後等デイサービス', visitingSupportEnabled: true, schoolName: '架空校', regularDays: [] }] as ChildProfile[];
const admin: UserProfile = { id: 'fixture-user', organizationId: 'local', role: 'admin', displayName: '架空管理者' };
const appointment = { id: 'training', date: day, eventType: '研修', title: '架空研修', allDay: false,
  startTime: '10:30', endTime: '11:30', location: '架空会議室', recurrence: 'なし', visibility: '全体', color: '#2563eb',
  childIds: [], recorderProfileIds: ['a'], notificationEnabled: false } as CalendarEvent;
const seed: CalendarEvent[] = [
  appointment, { ...appointment, id: 'incomplete', title: '未設定の架空外出', eventType: '外出', recorderProfileIds: [], endTime: undefined, childIds: ['child'] },
  { ...appointment, id: 'private', eventType: '会議', title: '限定の架空会議', visibility: '管理者のみ', childIds: ['child'] },
  { ...appointment, id: 'meeting', eventType: '保護者面談', title: '共有の架空面談', childIds: ['child'] },
];
const transport = [{ id: 'run', name: '架空迎え1便', date: day, direction: '迎え', startTime: '10:00', endTime: '11:00',
  driverRecorderProfileId: 'a', assistantRecorderProfileIds: [], status: '未出発' }] as TransportRun[];
const load = async (): Promise<DocumentRegister> => ({
  settings: [{ childId: 'child', contractDate: day, effectiveFrom: day, revision: 1, monitoringMonths: [], createdAt: day, createdByName: '架空管理者' }],
  entries: [],
});
function Fixture() {
  const [date, setDate] = useState(day), [events, setEvents] = useState(seed);
  const [role, setRole] = useState<UserProfile['role']>('admin'), [morning, setMorning] = useState<MorningMeetingRecord[]>([]);
  const [page, setPage] = useState('calendar'), [openEvent, setOpenEvent] = useState<CalendarEvent>(), [document, setDocument] = useState<CalendarDocumentTarget>();
  const [message, setMessage] = useState('');
  const user = { ...admin, role };
  return <main className="mx-auto max-w-6xl space-y-3 bg-slate-100 p-3">
    <nav className="flex gap-3 rounded bg-white p-2"><button onClick={() => setPage('calendar')}>架空カレンダー</button><button onClick={() => setPage('morning')}>架空朝礼</button>
      <label>検証権限 <select value={role} onChange={e => setRole(e.target.value as UserProfile['role'])}><option value="admin">管理者</option><option value="staff">指導員</option></select></label></nav>
    <p role="status">{message}</p>
    {page === 'calendar' && <CalendarPanel events={events.filter(e => e.visibility === '全体' || role === 'admin')} recorderProfiles={staff} childrenList={children}
      selectedDate={date} onDateChange={setDate} canEdit onSave={e => setEvents(old => [...old.filter(x => x.id !== e.id), e])}
      transportRuns={transport} onOpenRun={(d, id) => setMessage(d + ' ' + id + ' を選択')}
      onOpenRelated={(next, e) => { setOpenEvent(e); setPage(next); }}
      documentReview={<div key={role}><CalendarDocumentReview user={user} month={date.slice(0,7)} childrenList={children} load={load}
        onOpen={e => { setDocument(e); setPage('documents'); }} /></div>}/>}
    {page === 'morning' && <MorningMeetingPanel records={morning} calendarEvents={events.filter(e => e.visibility === '全体' || role === 'admin')} templates={[]} confirmations={[]} recorderProfiles={staff}
      currentUser={user} canManageTemplates={false} onSave={record => { setMorning([record]); return record; }} onSaveTemplate={()=>{}} onArchiveTemplate={()=>{}} onSetConfirmation={()=>{}} />}
    {page === 'activity' && <ActivityPlanWorkspace organizationId="local" userId={user.id} calendarEvent={openEvent} onDirtyChange={()=>{}} onOpenCalendar={()=>setPage('calendar')} onOpenTrafficCost={()=>{}}/>}
    {page === 'meeting' && <MeetingWorkspace organizationId="local" currentUser={user} calendarEvents={events} childrenList={children} canReview calendarEvent={openEvent} />}
    {page === 'visit' && <VisitingReportWorkspace user={user} childrenList={children} onDirtyChange={()=>{}} calendarEvent={openEvent}
      api={{list:async()=>[],get:async()=>{throw Error('架空');},save:async r=>r,remove:async()=>{}} as import('../../src/services/visitingSupportReportService').VisitingReportApi}/>}
    {page === 'documents' && document && <ChildDocumentWorkspace user={user} childrenList={children} initialChildId={document.childId} initialDocumentTarget={document}
      api={{load,settings:async()=>{throw Error('架空');},entry:async()=>{throw Error('架空');},serviceEnding:async()=>{throw Error('架空');},visitingReviewException:async()=>{throw Error('架空');}}}/>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
