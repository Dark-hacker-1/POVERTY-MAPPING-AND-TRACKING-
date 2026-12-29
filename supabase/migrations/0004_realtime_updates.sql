-- Realtime change signals for public reports and signed-in participants.
-- Run after 0001_initial_schema.sql, 0002_fix_application_bugs.sql, and
-- 0003_volunteer_rewards.sql.
--
-- This is deliberately an append-only signal table, not a stream of issue rows.
-- Public events contain either a currently public issue ID and an event name,
-- or a generic removal signal. Private and personal reward events contain only
-- (NULL, 'change', false), so no reporter, address, evidence, comment, volunteer,
-- reward, or historical private issue ID enters Realtime. Clients treat every
-- signal as a request to re-fetch authoritative data.

create table if not exists public.realtime_issue_events (
  id bigint generated always as identity primary key,
  issue_id uuid,
  event_type text not null,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

-- Also make the table compatible with an earlier local draft which made
-- issue_id required. Private signals intentionally have no issue ID.
alter table public.realtime_issue_events alter column issue_id drop not null;

create index if not exists realtime_issue_events_created_idx
  on public.realtime_issue_events (created_at desc);
create index if not exists realtime_issue_events_issue_idx
  on public.realtime_issue_events (issue_id, created_at desc);

alter table public.realtime_issue_events enable row level security;

-- Anonymous visitors can read only public event signals. Authenticated users
-- can read public signals and the generic private signals described above.
-- The second predicate is defense in depth: a private row with an issue ID or
-- a specific event name is not exposed even to signed-in users.
drop policy if exists "Public can read realtime issue events" on public.realtime_issue_events;
create policy "Public can read realtime issue events"
on public.realtime_issue_events for select to anon
using (is_public = true);

drop policy if exists "Authenticated users can read safe realtime signals" on public.realtime_issue_events;
create policy "Authenticated users can read safe realtime signals"
on public.realtime_issue_events for select to authenticated
using (
  is_public = true
  or (event_type = 'change' and issue_id is null and is_public = false)
);

-- Only the database trigger may write events. Both roles can receive them.
revoke all on public.realtime_issue_events from public;
revoke all on public.realtime_issue_events from anon;
revoke all on public.realtime_issue_events from authenticated;
grant select on public.realtime_issue_events to anon, authenticated;

create or replace function public.record_realtime_issue_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_issue_id uuid;
  event_is_public boolean;
  event_name text;
begin
  -- Rewards are personal. Emit only a generic signed-in refresh signal.
  if TG_TABLE_NAME in ('volunteer_credit_transactions', 'volunteer_badges') then
    insert into public.realtime_issue_events (issue_id, event_type, is_public)
    values (null, 'change', false);
    if TG_OP = 'DELETE' then
      return OLD;
    end if;
    return NEW;
  end if;

  event_name := TG_TABLE_NAME || ':' || TG_OP;

  if TG_TABLE_NAME = 'issues' then
    if TG_OP = 'DELETE' then
      event_is_public := OLD.public_consent;
      -- Do not disclose the identifier of a report which is no longer public.
      target_issue_id := null;
      event_name := 'change';
    else
      target_issue_id := NEW.id;
      event_is_public := NEW.public_consent;
      -- A report which was public must still send a removal signal when its
      -- consent changes to private, but without retaining its old issue ID.
      if TG_OP = 'UPDATE' and OLD.public_consent and not NEW.public_consent then
        event_is_public := true;
        target_issue_id := null;
        event_name := 'change';
      end if;
    end if;
  else
    if TG_OP = 'DELETE' then
      target_issue_id := OLD.issue_id;
    else
      target_issue_id := NEW.issue_id;
    end if;

    -- The definer function can inspect consent without exposing the issue row.
    -- If the parent was deleted by a cascade, use a generic private signal;
    -- the issues DELETE trigger supplies the public removal signal instead.
    select i.public_consent into event_is_public
    from public.issues i
    where i.id = target_issue_id;
  end if;

  if event_is_public then
    insert into public.realtime_issue_events (issue_id, event_type, is_public)
    values (target_issue_id, event_name, true);
  else
    insert into public.realtime_issue_events (issue_id, event_type, is_public)
    values (null, 'change', false);
  end if;

  if TG_OP = 'DELETE' then
    return OLD;
  end if;
  return NEW;
end;
$$;

-- Report and participation changes.
drop trigger if exists issues_realtime_events on public.issues;
create trigger issues_realtime_events
after insert or update or delete on public.issues
for each row execute function public.record_realtime_issue_event();

drop trigger if exists issue_evidence_realtime_events on public.issue_evidence;
create trigger issue_evidence_realtime_events
after insert or update or delete on public.issue_evidence
for each row execute function public.record_realtime_issue_event();

drop trigger if exists issue_volunteers_realtime_events on public.issue_volunteers;
create trigger issue_volunteers_realtime_events
after insert or update or delete on public.issue_volunteers
for each row execute function public.record_realtime_issue_event();

drop trigger if exists issue_comments_realtime_events on public.issue_comments;
create trigger issue_comments_realtime_events
after insert or update or delete on public.issue_comments
for each row execute function public.record_realtime_issue_event();

drop trigger if exists issue_supports_realtime_events on public.issue_supports;
create trigger issue_supports_realtime_events
after insert or update or delete on public.issue_supports
for each row execute function public.record_realtime_issue_event();

drop trigger if exists issue_status_history_realtime_events on public.issue_status_history;
create trigger issue_status_history_realtime_events
after insert or update or delete on public.issue_status_history
for each row execute function public.record_realtime_issue_event();

-- Completion approval also writes personal credit and badge ledgers. These
-- triggers ensure a separate award_volunteer_completion call refreshes rewards.
drop trigger if exists volunteer_credit_transactions_realtime_events on public.volunteer_credit_transactions;
create trigger volunteer_credit_transactions_realtime_events
after insert or update or delete on public.volunteer_credit_transactions
for each row execute function public.record_realtime_issue_event();

drop trigger if exists volunteer_badges_realtime_events on public.volunteer_badges;
create trigger volunteer_badges_realtime_events
after insert or update or delete on public.volunteer_badges
for each row execute function public.record_realtime_issue_event();

-- Postgres Changes requires publication membership plus SELECT grants/RLS for
-- every subscribing role. Create the standard publication if a fresh local
-- database does not have it; leave an existing publication's other tables alone.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    execute 'create publication supabase_realtime';
  end if;

  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables) then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'realtime_issue_events'
    ) then
      alter publication supabase_realtime add table public.realtime_issue_events;
    end if;
  end if;
end;
$$;

-- The client subscribes to INSERT only. Do not add UPDATE/DELETE subscriptions:
-- PostgreSQL Realtime cannot apply RLS to DELETE events.
