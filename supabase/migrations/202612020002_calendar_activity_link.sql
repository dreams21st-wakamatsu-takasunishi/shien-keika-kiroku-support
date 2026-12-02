-- A saved activity plan may reference one calendar event in its existing JSON content.
-- Prevent concurrent duplicate active plans without changing legacy rows or their access.
create unique index if not exists activity_plans_one_active_calendar_link
  on public.activity_plans (organization_id, (content ->> 'calendarEventId'))
  where deleted_at is null and is_template = false
    and nullif(content ->> 'calendarEventId', '') is not null;
