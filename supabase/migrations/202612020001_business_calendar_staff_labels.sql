-- Calendar access never grants permission on attendance or other workspaces.
create or replace function public.can_read_work_calendar_event(p_visibility text, p_members jsonb)
returns boolean language sql stable set search_path = public as $$
  select public.current_user_has_permission('manage_calendar')
    or p_visibility = '全体'
    or (p_visibility = '関係者のみ' and coalesce(p_members ? (public.current_recorder_profile_id()::text), false));
$$;
revoke all on function public.can_read_work_calendar_event(text, jsonb) from public;
grant execute on function public.can_read_work_calendar_event(text, jsonb) to authenticated;

create or replace function public.is_staff_editable_calendar_kind(p_kind text)
returns boolean language sql immutable set search_path = public as $$
  select p_kind in ('会議','外出','朝礼','研修','保護者面談','学校行事','事業所行事','提出期限','その他');
$$;
revoke all on function public.is_staff_editable_calendar_kind(text) from public;
grant execute on function public.is_staff_editable_calendar_kind(text) to authenticated;

drop policy if exists calendar_events_select on public.calendar_events;
drop policy if exists calendar_events_write on public.calendar_events;
create policy calendar_events_select on public.calendar_events for select to authenticated
  using (
    organization_id = (select public.current_organization_id()) and (
      (select public.current_user_has_permission('manage_calendar')) or visibility = '全体'
      or (visibility = '関係者のみ' and recorder_profile_ids ? (select public.current_recorder_profile_id()::text))
    )
  );
create policy calendar_events_insert on public.calendar_events for insert to authenticated
  with check (
    organization_id = (select public.current_organization_id()) and (
      (select public.current_user_has_permission('manage_calendar')) or
      (public.is_staff_editable_calendar_kind(event_type) and visibility <> '管理者のみ'
        and public.can_read_work_calendar_event(visibility, recorder_profile_ids))
    )
  );
create policy calendar_events_update on public.calendar_events for update to authenticated
  using (
    organization_id = (select public.current_organization_id()) and (
      (select public.current_user_has_permission('manage_calendar')) or
      (public.is_staff_editable_calendar_kind(event_type) and public.can_read_work_calendar_event(visibility, recorder_profile_ids))
    )
  )
  with check (
    organization_id = (select public.current_organization_id()) and (
      (select public.current_user_has_permission('manage_calendar')) or
      (public.is_staff_editable_calendar_kind(event_type) and visibility <> '管理者のみ'
        and public.can_read_work_calendar_event(visibility, recorder_profile_ids))
    )
  );
create policy calendar_events_delete on public.calendar_events for delete to authenticated
  using (organization_id = (select public.current_organization_id()) and (select public.current_user_has_permission('manage_calendar')));

create or replace function public.guard_work_calendar_staff_edit()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  elsif old.organization_id is distinct from new.organization_id or old.id is distinct from new.id
     or old.created_by is distinct from new.created_by or old.created_at is distinct from new.created_at then
    raise exception 'CALENDAR_IDENTITY_IMMUTABLE' using errcode = '42501';
  elsif not public.current_user_has_permission('manage_calendar') and (
    old.visibility is distinct from new.visibility
    or (old.visibility = '関係者のみ' and old.recorder_profile_ids is distinct from new.recorder_profile_ids)
  ) then
    raise exception 'CALENDAR_VISIBILITY_REQUIRES_MANAGER' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_work_calendar_staff_edit() from public;
create trigger guard_work_calendar_staff_edit before insert or update on public.calendar_events
  for each row execute function public.guard_work_calendar_staff_edit();

-- The original color remains the stable label key; changing a label does not
-- rewrite event rows or lose their category.
create table public.calendar_label_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  labels jsonb not null check (jsonb_typeof(labels) = 'array' and jsonb_array_length(labels) = 14)
);
alter table public.calendar_label_settings enable row level security;
revoke all on public.calendar_label_settings from public, anon, authenticated;
grant select, insert, update on public.calendar_label_settings to authenticated;
create policy calendar_label_settings_read on public.calendar_label_settings for select to authenticated
  using (organization_id = (select public.current_organization_id()));
create policy calendar_label_settings_insert on public.calendar_label_settings for insert to authenticated
  with check (organization_id = (select public.current_organization_id()) and (select public.current_user_has_permission('manage_calendar')));
create policy calendar_label_settings_update on public.calendar_label_settings for update to authenticated
  using (organization_id = (select public.current_organization_id()) and (select public.current_user_has_permission('manage_calendar')))
  with check (organization_id = (select public.current_organization_id()) and (select public.current_user_has_permission('manage_calendar')));
