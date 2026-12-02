import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CalendarPanel } from '../../src/components/CalendarPanel';
import { buildCalendarImportEvents, calendarImportKey } from '../../src/utils/calendarImport';
import type { CalendarEvent } from '../../src/types';
import '../../src/index.css';

const now = '2026-12-01T00:00:00Z';
const staff = [{ id: 'fixture-staff', active: true, displayName: '架空職員' }];
const children = [{ id: 'fixture-child', name: '架空児童' }];
const seed = buildCalendarImportEvents([
  { title: '架空の長期休業', date: '2027-01-10', endDate: '2027-01-12', allDay: true, eventType: '学校行事' },
  ...['架空会議', '架空研修', '架空イベント'].map((title) => ({ title, date: '2027-01-10', allDay: true, eventType: 'その他' as const })),
  { title: '別日の架空予定', date: '2027-01-16', allDay: true, eventType: 'その他' },
], '管理者のみ', now, () => crypto.randomUUID());

function Fixture() {
  const [events, setEvents] = useState(seed);
  const [selectedDate, setSelectedDate] = useState('2027-01-10');
  const [failNext, setFailNext] = useState(false);
  const [canEdit, setCanEdit] = useState(true);
  const [canManage, setCanManage] = useState(true);
  const [calls, setCalls] = useState(0);
  const trySave = () => {
    setCalls((value) => value + 1);
    if (failNext) { setFailNext(false); throw new Error('架空の通信エラー。入力を保持しました。'); }
  };
  const onImport = async (next: CalendarEvent[]) => {
    trySave();
    const keys = new Set(events.map(calendarImportKey));
    const added = next.filter((event) => !keys.has(calendarImportKey(event)));
    setEvents((previous) => [...previous, ...added]);
    return added.length;
  };
  return <div className="min-h-dvh bg-slate-100"><main className="mx-auto max-w-6xl space-y-3 p-3 text-slate-900">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white p-2.5 text-xs">
      <p className="font-bold">架空データ専用 ・ 登録 {events.length}件 ・ 保存試行 {calls}回</p>
      <label className="inline-flex items-center gap-1"><input type="checkbox" checked={failNext} onChange={(e) => setFailNext(e.target.checked)} />次回の保存を失敗させる</label>
      <label className="inline-flex items-center gap-1"><input type="checkbox" checked={canEdit} onChange={(e) => setCanEdit(e.target.checked)} />編集権限あり</label>
      <label className="inline-flex items-center gap-1"><input type="checkbox" checked={canManage} onChange={(e) => setCanManage(e.target.checked)} />管理権限あり</label>
    </div>
    <div className="ui-panel-enter overflow-hidden rounded-2xl">
      <CalendarPanel selfRecorderId={staff[0].id} events={events} recorderProfiles={staff} childrenList={children} selectedDate={selectedDate} onDateChange={setSelectedDate} canEdit={canEdit} canManage={canEdit && canManage}
        onSave={(event) => { trySave(); setEvents((previous) => [...previous.filter((item) => item.id !== event.id), event]); }} onImport={onImport}
        onDelete={(id) => setEvents((previous) => previous.filter((item) => item.id !== id))} />
    </div>
  </main></div>;
}

createRoot(document.getElementById('root')!).render(<Fixture />);
