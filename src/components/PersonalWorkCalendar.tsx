import { useEffect, useState } from 'react';
import { ChevronLeft, RefreshCw } from 'lucide-react';
import { loadPersonalCalendarEvents, saveCalendarEvent } from '../services/dataService';
import type { CalendarEvent, UserProfile } from '../types';
import { getLocalDateString } from '../utils/weekdays';
import { CalendarPanel } from './CalendarPanel';
import { DisplayThemeControl } from './DisplayTheme';

function monthWindow(month: string) {
  const first = new Date(`${month}-01T12:00:00`);
  first.setDate(first.getDate() - first.getDay());
  const last = new Date(first);
  last.setDate(last.getDate() + 41);
  return [getLocalDateString(first), getLocalDateString(last)] as const;
}

export function PersonalWorkCalendar({ user, onBack }: { user: UserProfile; onBack: () => void }) {
  const [date, setDate] = useState(getLocalDateString);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [readyKey, setReadyKey] = useState('');
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const month = date.slice(0, 7);
  const key = `${user.organizationId}:${user.id}:${month}:${reload}`;
  const ready = readyKey === key;
  useEffect(() => {
    let alive = true;
    setError('');
    const [first, last] = monthWindow(month);
    void loadPersonalCalendarEvents(user.organizationId, first, last).then((next) => {
      if (alive) { setEvents(next); setReadyKey(key); }
    }).catch(() => {
      if (alive) setError('予定を読み込めません。通信状況を確認し、「更新」を押してください。');
    });
    return () => { alive = false; };
  }, [key, month, user.organizationId]);

  return <main className="mx-auto min-h-dvh max-w-5xl space-y-3 bg-slate-100 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-slate-900">
    <div className="flex flex-wrap justify-between gap-2">
      <button type="button" onClick={onBack} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold"><ChevronLeft aria-hidden="true" className="h-4 w-4" />出退勤・送迎へ戻る</button>
      <div className="flex items-center gap-2"><DisplayThemeControl compact /><button type="button" onClick={() => setReload((n) => n + 1)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold"><RefreshCw aria-hidden="true" className="h-4 w-4" />更新</button></div>
    </div>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {!ready && !error && <p role="status" className="rounded-lg bg-white p-3 text-sm text-slate-700">予定を読み込んでいます…</p>}
    <CalendarPanel organizationId={user.organizationId} selfRecorderId={user.recorderProfileId}
      events={ready ? events : []} recorderProfiles={[]} childrenList={[]} selectedDate={date} onDateChange={setDate}
      canEdit={ready} canManage={false} onSave={async (event, previous) => {
        if (!ready) throw new Error('業務カレンダーを更新してから再度お試しください。');
        const saved = await saveCalendarEvent(user.organizationId, event, previous);
        setEvents((current) => [saved, ...current.filter((row) => row.id !== saved.id)]);
      }} />
  </main>;
}
