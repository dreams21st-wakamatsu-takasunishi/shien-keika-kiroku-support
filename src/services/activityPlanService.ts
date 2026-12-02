import { supabase } from '../lib/supabase';
import { restoreActivityDraft, validateActivity, type ActivityPlan } from '../utils/activityPlans';
import type { CalendarEvent } from '../types';

const localKey = 'd-support-activity-plans-local-v1';
function localPlans(): ActivityPlan[] {
  const raw = JSON.parse(localStorage.getItem(localKey) || '[]');
  return Array.isArray(raw) ? raw.map((p) => restoreActivityDraft(JSON.stringify(p))).filter((p): p is ActivityPlan => Boolean(p)) : [];
}
function map(row: any): ActivityPlan { return { id: row.id, organizationId: row.organization_id, title: row.title, kind: row.kind, date: row.activity_date || '', status: row.status, isTemplate: row.is_template, content: row.content, revision: row.revision, updatedAt: row.updated_at }; }
export async function listActivityPlans(organizationId: string): Promise<ActivityPlan[]> {
  if (!supabase && organizationId === 'local') return localPlans().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (!supabase) throw new Error('ログイン状態を確認してください。');
  const { data, error } = await supabase.from('activity_plans').select('*').eq('organization_id', organizationId).is('deleted_at',null).order('updated_at', { ascending: false }).limit(500);
  if (error) throw error;
  return (data || []).map(map);
}
export async function findActivityPlansForCalendar(organizationId: string, event: CalendarEvent): Promise<ActivityPlan[]> {
  if (!supabase && organizationId === 'local') {
    const plans = localPlans().filter(p => !p.isTemplate);
    const linked = plans.filter(p => p.content.calendarEventId === event.id);
    return linked.length ? linked : plans.filter(p => !p.content.calendarEventId && p.date === event.date && p.title === event.title);
  }
  if (!supabase) throw new Error('ログイン状態を確認してください。');
  const activePlans = () => supabase!.from('activity_plans').select('*').eq('organization_id', organizationId).is('deleted_at', null).eq('is_template', false);
  const linked = await activePlans().eq('content->>calendarEventId', event.id);
  if (linked.error) throw linked.error;
  if (linked.data.length) return linked.data.map(map);
  const exact = await activePlans().eq('activity_date', event.date).eq('title', event.title).is('content->>calendarEventId', null).limit(20);
  if (exact.error) throw exact.error;
  return exact.data.map(map);
}
export async function saveActivityPlan(plan: ActivityPlan, organizationId: string): Promise<ActivityPlan> {
  const errors = validateActivity(plan);
  if (errors.length) throw new Error(errors.join('\n'));
  if (!supabase && organizationId === 'local') {
    const list = localPlans(); const old = list.find((p) => p.id === plan.id);
    if (plan.id && (!old || old.revision !== plan.revision)) throw new Error('他の変更と競合しました。一覧を更新し、保存済みの案と確認してください。');
    if (plan.content.calendarEventId && !plan.isTemplate && list.some(p => p.id !== plan.id && !p.isTemplate && p.content.calendarEventId === plan.content.calendarEventId))
      throw new Error('この予定に紐づく指導案がすでにあります。入力は残っています。保存済みの案を確認してください。');
    const saved = { ...plan, id: plan.id || crypto.randomUUID(), organizationId, revision: plan.revision + 1, updatedAt: new Date().toISOString() };
    localStorage.setItem(localKey, JSON.stringify([saved, ...list.filter((p) => p.id !== saved.id)]));
    return saved;
  }
  if (!supabase) throw new Error('ログイン状態を確認してください。');
  const payload = { title: plan.title.trim(), kind: plan.kind, activity_date: plan.isTemplate ? null : plan.date, status: plan.status, is_template: plan.isTemplate, content: plan.content };
  const response = plan.id
    ? await supabase.from('activity_plans').update({ ...payload, revision: plan.revision + 1 }).eq('organization_id', organizationId).eq('id', plan.id).eq('revision', plan.revision).select('*').maybeSingle()
    : await supabase.from('activity_plans').insert({ ...payload, organization_id: organizationId }).select('*').single();
  if (response.error?.code === '23505' && plan.content.calendarEventId)
    throw new Error('この予定に紐づく指導案がすでにあります。入力は残っています。保存済みの案を確認してください。');
  if (response.error) throw response.error;
  if (!response.data) throw new Error('他の職員による変更と競合しました。入力は残っています。一覧を更新し、保存済みの案を確認するか「別の案として複製」してください。');
  return map(response.data);
}
