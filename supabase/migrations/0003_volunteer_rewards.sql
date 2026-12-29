-- Volunteer credits and badges.
-- Run after 0001_initial_schema.sql and 0002_fix_application_bugs.sql.
-- Rules: 10 credits per citizen-approved task; badges at 1, 5, and 10 tasks.

create table if not exists public.volunteer_credit_transactions (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  volunteer_id uuid not null references public.profiles(id) on delete cascade,
  credits integer not null check (credits > 0),
  reason text not null default 'Citizen-approved task completion',
  created_at timestamptz not null default now(),
  unique (issue_id, volunteer_id)
);

create table if not exists public.volunteer_badges (
  id uuid primary key default gen_random_uuid(),
  volunteer_id uuid not null references public.profiles(id) on delete cascade,
  badge_code text not null check (badge_code in ('FIRST_FIX', 'HELPING_HAND', 'COMMUNITY_CHAMPION')),
  title text not null,
  description text not null,
  awarded_at timestamptz not null default now(),
  unique (volunteer_id, badge_code)
);

create index if not exists volunteer_credit_transactions_volunteer_idx
  on public.volunteer_credit_transactions (volunteer_id, created_at desc);
create index if not exists volunteer_badges_volunteer_idx
  on public.volunteer_badges (volunteer_id, awarded_at desc);

alter table public.volunteer_credit_transactions enable row level security;
alter table public.volunteer_badges enable row level security;

-- Volunteers can read their own reward history, but cannot write either ledger.
drop policy if exists "Volunteers read own credit transactions" on public.volunteer_credit_transactions;
create policy "Volunteers read own credit transactions" on public.volunteer_credit_transactions
for select to authenticated
using (volunteer_id = auth.uid());

drop policy if exists "Volunteers read own badges" on public.volunteer_badges;
create policy "Volunteers read own badges" on public.volunteer_badges
for select to authenticated
using (volunteer_id = auth.uid());

revoke all on public.volunteer_credit_transactions from anon;
revoke all on public.volunteer_badges from anon;
revoke insert, update, delete on public.volunteer_credit_transactions from authenticated;
revoke insert, update, delete on public.volunteer_badges from authenticated;
grant select on public.volunteer_credit_transactions to authenticated;
grant select on public.volunteer_badges to authenticated;

-- Award rewards to each volunteer who submitted AFTER evidence for an approved
-- issue. The unique transaction constraint makes retries idempotent.
create or replace function public.award_volunteer_completion(p_issue_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  reporter uuid;
  current_status public.issue_status;
  evidence_record record;
  completed_count bigint;
begin
  if auth.uid() is null then
    raise exception 'Login required';
  end if;

  select i.reporter_id, i.status into reporter, current_status
  from public.issues i
  where i.id = p_issue_id;

  if reporter is null or reporter <> auth.uid() then
    raise exception 'Only the reporting citizen can award this completion';
  end if;
  if current_status is distinct from 'RESOLVED'::public.issue_status then
    raise exception 'Issue must be resolved before rewards are awarded';
  end if;

  for evidence_record in
    select distinct e.uploaded_by
    from public.issue_evidence e
    where e.issue_id = p_issue_id and e.evidence_type = 'AFTER'
  loop
    insert into public.volunteer_credit_transactions (
      issue_id,
      volunteer_id,
      credits,
      reason
    ) values (
      p_issue_id,
      evidence_record.uploaded_by,
      10,
      'Citizen-approved task completion'
    )
    on conflict (issue_id, volunteer_id) do nothing;

    select count(*) into completed_count
    from public.volunteer_credit_transactions t
    where t.volunteer_id = evidence_record.uploaded_by;

    if completed_count >= 1 then
      insert into public.volunteer_badges (
        volunteer_id,
        badge_code,
        title,
        description
      ) values (
        evidence_record.uploaded_by,
        'FIRST_FIX',
        'First Fix',
        'Completed your first citizen-confirmed task.'
      )
      on conflict (volunteer_id, badge_code) do nothing;
    end if;

    if completed_count >= 5 then
      insert into public.volunteer_badges (
        volunteer_id,
        badge_code,
        title,
        description
      ) values (
        evidence_record.uploaded_by,
        'HELPING_HAND',
        'Helping Hand',
        'Completed 5 citizen-confirmed tasks.'
      )
      on conflict (volunteer_id, badge_code) do nothing;
    end if;

    if completed_count >= 10 then
      insert into public.volunteer_badges (
        volunteer_id,
        badge_code,
        title,
        description
      ) values (
        evidence_record.uploaded_by,
        'COMMUNITY_CHAMPION',
        'Community Champion',
        'Completed 10 citizen-confirmed tasks.'
      )
      on conflict (volunteer_id, badge_code) do nothing;
    end if;
  end loop;
end;
$$;
grant execute on function public.award_volunteer_completion(uuid) to authenticated;

-- Replace the review function so approval and reward awarding happen in one
-- transaction. The existing status audit trigger still records the transition.
create or replace function public.citizen_review_resolution(p_issue_id uuid, p_approved boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  reporter uuid;
  current_status public.issue_status;
begin
  if auth.uid() is null then
    raise exception 'Login required';
  end if;
  if p_approved is null then
    raise exception 'A review decision is required';
  end if;

  select i.reporter_id, i.status into reporter, current_status
  from public.issues i
  where i.id = p_issue_id
  for update;

  if reporter is null or reporter <> auth.uid() then
    raise exception 'Only the reporting citizen can review this resolution';
  end if;
  if current_status is distinct from 'AWAITING_CITIZEN_CONFIRMATION'::public.issue_status then
    raise exception 'Issue is not awaiting citizen confirmation';
  end if;

  update public.issues
  set status = case when p_approved then 'RESOLVED'::public.issue_status else 'DISPUTED'::public.issue_status end
  where id = p_issue_id;

  if p_approved then
    perform public.award_volunteer_completion(p_issue_id);
  end if;
end;
$$;
grant execute on function public.citizen_review_resolution(uuid, boolean) to authenticated;
