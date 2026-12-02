import { createRoot } from 'react-dom/client';
import { getLocalDateString } from '../../src/utils/weekdays';
import type { UserProfile } from '../../src/types';
import '../../src/index.css';

const user: UserProfile = { id: 'fixture-user', organizationId: 'fixture-office', recorderProfileId: 'fixture-recorder', role: 'staff', displayName: '架空職員', fieldModeOnly: true };
const stamp = new Date().toISOString();
const records = [{
  organization_id: user.organizationId, id: 'fixture-event', title: '公開の架空予定', event_type: '会議',
  event_date: getLocalDateString(), end_date: null, all_day: true, start_time: null, end_time: null,
  recorder_profile_ids: [], child_ids: [], visibility: '全体', recurrence: 'なし', color: '#2563eb', created_at: stamp, updated_at: stamp,
}];
const nativeFetch = window.fetch.bind(window);
const calls: { resource: string; method: string; query: string }[] = [];
Object.assign(window, { __personalCalendarCalls: calls });
const json = (body: unknown, count?: number) => new Response(JSON.stringify(body), {
  headers: { 'content-type': 'application/json', ...(count === undefined ? {} : { 'content-range': `0-${count - 1}/${count}` }) },
});
// Only this fictional fixture replaces fetch; every unexpected external call is denied.
window.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, location.href);
  if (url.origin === location.origin) return nativeFetch(input, init);
  const method = init?.method || 'GET';
  calls.push({ resource: url.pathname, method, query: url.search });
  if (url.pathname === '/rest/v1/calendar_label_settings' && method === 'GET') return json([]);
  if (url.pathname !== '/rest/v1/calendar_events' || url.searchParams.get('organization_id') !== 'eq.fixture-office' && method !== 'POST') {
    throw new Error('Fixture blocks every unexpected external request');
  }
  if (method === 'GET') return json(records, records.length);
  if (method === 'POST' || method === 'PATCH') {
    const payload = JSON.parse(String(init?.body));
    if (payload.organization_id !== user.organizationId) throw new Error('Unexpected fixture scope');
    const previous = records.findIndex((row) => row.id === payload.id);
    if (method === 'PATCH' && (previous < 0 || url.searchParams.get('updated_at') !== `eq.${records[previous].updated_at}`)) return json([]);
    const saved = { ...payload, created_at: records[previous]?.created_at || stamp, updated_at: new Date().toISOString() };
    if (previous < 0) records.push(saved); else records[previous] = saved;
    return json([saved]);
  }
  throw new Error('Fixture does not change real data');
};

const { PersonalWorkCalendar } = await import('../../src/components/PersonalWorkCalendar');
createRoot(document.getElementById('root')!).render(<PersonalWorkCalendar user={user} onBack={() => undefined} />);
