-- Bug fixes and access-control hardening for the application queries.
-- Run after 0001_initial_schema.sql. Safe to run again on an existing project.

-- A small security-definer predicate lets public related records use the same
-- consent rule without exposing the private issues table to anonymous users.
create or replace function public.is_public_issue(p_issue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.issues i
    where i.id = p_issue_id and i.public_consent = true
  );
$$;
grant execute on function public.is_public_issue(uuid) to anon, authenticated;

-- Replace policies which recursively queried issues while issues itself was
-- being queried. The predicate above avoids that recursion.
drop policy if exists "Volunteers can view public assignments" on public.issue_volunteers;
create policy "Volunteers can view public assignments" on public.issue_volunteers
for select to anon, authenticated
using (public.is_public_issue(issue_id));

drop policy if exists "Public can view issue evidence" on public.issue_evidence;
create policy "Public can view issue evidence" on public.issue_evidence
for select to anon, authenticated
using (public.is_public_issue(issue_id));

drop policy if exists "Public can read comments" on public.issue_comments;
create policy "Public can read comments" on public.issue_comments
for select to anon, authenticated
using (public.is_public_issue(issue_id));

drop policy if exists "Public can read status timeline" on public.issue_status_history;
create policy "Public can read status timeline" on public.issue_status_history
for select to anon, authenticated
using (public.is_public_issue(issue_id));

-- Public readers use public_issues. Direct table reads are limited to the
-- reporter and active assigned volunteers, preventing disclosure of reporter_id,
-- address, storage paths, and non-consented reports through the issues endpoint.
drop policy if exists "Public can read consented issues" on public.issues;
drop policy if exists "Users can read own issues" on public.issues;
drop policy if exists "Volunteers can read assigned issues" on public.issues;
create policy "Users can read own issues" on public.issues
for select to authenticated
using (reporter_id = auth.uid());
create policy "Volunteers can read assigned issues" on public.issues
for select to authenticated
using (
  exists (
    select 1 from public.issue_volunteers v
    where v.issue_id = issues.id
      and v.volunteer_id = auth.uid()
      and v.left_at is null
  )
);
revoke select on public.issues from anon;
grant select on public.issues to authenticated;

-- Joining is performed only by the checked join_issue function. Direct inserts
-- could otherwise bypass its role, consent, and status checks.
drop policy if exists "Volunteer can join own assignment" on public.issue_volunteers;
revoke insert on public.issue_volunteers from anon, authenticated;

-- Comments must also belong to a publicly consented issue.
drop policy if exists "Authenticated users can comment as self" on public.issue_comments;
create policy "Authenticated users can comment as self" on public.issue_comments
for insert to authenticated
with check (user_id = auth.uid() and public.is_public_issue(issue_id));

-- Make the required table privileges explicit instead of relying on Supabase
-- default privileges. RLS still applies to every grant.
grant select, update on public.profiles to authenticated;
grant insert on public.issues to authenticated;
grant select on public.issue_volunteers, public.issue_evidence, public.issue_comments, public.issue_status_history to anon, authenticated;
grant insert on public.issue_comments, public.issue_supports to authenticated;
grant select, update on public.notifications to authenticated;
grant select on public.public_issues to anon, authenticated;

-- The view is intentionally owned by the migration role. Keeping the default
-- security_invoker=false makes its public consent projection work without
-- granting anonymous users direct access to the base table.
alter view public.public_issues set (security_invoker = false);

-- Join atomically, only for public issues which accept volunteers. Rejoining an
-- existing assignment is idempotent and reactivates a previously left one.
create or replace function public.join_issue(p_issue_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
  issue_row public.issues%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Login required';
  end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'volunteer') then
    raise exception 'Volunteer account required';
  end if;

  select * into issue_row
  from public.issues i
  where i.id = p_issue_id and i.public_consent = true
  for update;

  if not found then
    raise exception 'Issue is not accepting volunteers';
  end if;
  if issue_row.status not in (
    'OPEN'::public.issue_status,
    'CLAIMED'::public.issue_status,
    'IN_PROGRESS'::public.issue_status,
    'REOPENED'::public.issue_status
  ) then
    raise exception 'Issue is not accepting volunteers';
  end if;

  select v.id into new_id
  from public.issue_volunteers v
  where v.issue_id = p_issue_id and v.volunteer_id = auth.uid() and v.left_at is null;

  if new_id is null then
    select v.id into new_id
    from public.issue_volunteers v
    where v.issue_id = p_issue_id and v.volunteer_id = auth.uid();
    if new_id is not null then
      update public.issue_volunteers
      set left_at = null, joined_at = now()
      where id = new_id;
    else
      insert into public.issue_volunteers(issue_id, volunteer_id)
      values (p_issue_id, auth.uid())
      returning id into new_id;
    end if;
  end if;

  update public.issues
  set status = case
    when status in ('OPEN'::public.issue_status, 'REOPENED'::public.issue_status)
      then 'CLAIMED'::public.issue_status
    else status
  end
  where id = p_issue_id;

  return new_id;
end;
$$;
grant execute on function public.join_issue(uuid) to authenticated;

-- The status audit trigger already writes history. Do not insert a second row
-- here, and lock the issue while checking reporter ownership and status.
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
end;
$$;
grant execute on function public.citizen_review_resolution(uuid, boolean) to authenticated;

-- Validate completion evidence paths as well as the volunteer assignment.
create or replace function public.submit_resolution_evidence(p_issue_id uuid, p_file_path text, p_file_url text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_evidence uuid;
begin
  if auth.uid() is null then
    raise exception 'Login required';
  end if;
  if p_file_path is null or btrim(p_file_path) = '' or p_file_url is null or btrim(p_file_url) = '' then
    raise exception 'Evidence path and URL are required';
  end if;
  if p_file_path not like (auth.uid()::text || '/%') or p_file_path like '%..%' then
    raise exception 'Evidence must be uploaded in your own folder';
  end if;
  if not exists (
    select 1 from public.issue_volunteers v
    where v.issue_id = p_issue_id and v.volunteer_id = auth.uid() and v.left_at is null
  ) then
    raise exception 'You must be an active volunteer on this issue';
  end if;
  if not exists (
    select 1 from public.issues i
    where i.id = p_issue_id and i.public_consent = true
      and i.status in (
        'CLAIMED'::public.issue_status,
        'IN_PROGRESS'::public.issue_status,
        'DISPUTED'::public.issue_status,
        'REOPENED'::public.issue_status
      )
  ) then
    raise exception 'Issue is not accepting completion evidence';
  end if;

  insert into public.issue_evidence(issue_id, uploaded_by, file_path, file_url, evidence_type)
  values (p_issue_id, auth.uid(), p_file_path, p_file_url, 'AFTER')
  returning id into new_evidence;
  update public.issues set status = 'AWAITING_CITIZEN_CONFIRMATION' where id = p_issue_id;
  return new_evidence;
end;
$$;
grant execute on function public.submit_resolution_evidence(uuid, text, text) to authenticated;

-- Nearby discovery is a safe, public-projection function. It must be security
-- definer because direct issues reads are now restricted to owners/assignees.
create or replace function public.nearby_open_issues(
  p_lat double precision,
  p_lng double precision,
  p_radius_km integer default 5
)
returns table(
  id uuid,
  issue_code text,
  title text,
  category text,
  description text,
  locality text,
  city text,
  latitude double precision,
  longitude double precision,
  urgency text,
  status public.issue_status,
  created_at timestamptz,
  distance_km double precision,
  volunteer_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Valid coordinates are required';
  end if;
  if p_radius_km is null then
    p_radius_km := 5;
  end if;
  if p_radius_km not in (1, 3, 5, 10, 20) then
    raise exception 'Radius must be one of 1, 3, 5, 10, or 20 km';
  end if;

  return query
  select
    i.id,
    i.issue_code,
    i.title,
    i.category,
    i.description,
    i.locality,
    i.city,
    i.latitude,
    i.longitude,
    i.urgency,
    i.status,
    i.created_at,
    st_distance(i.location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography) / 1000 as distance_km,
    (select count(*) from public.issue_volunteers v where v.issue_id = i.id and v.left_at is null) as volunteer_count
  from public.issues i
  where i.public_consent = true
    and i.status in ('OPEN'::public.issue_status, 'REOPENED'::public.issue_status)
    and st_dwithin(
      i.location,
      st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography,
      p_radius_km * 1000
    )
  order by st_distance(i.location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography) / 1000;
end;
$$;
grant execute on function public.nearby_open_issues(double precision, double precision, integer) to authenticated;

-- Allow owners to clean up their own uploads when a later database insert or
-- RPC fails. Other users' evidence remains protected by the folder predicate.
drop policy if exists "Users delete own evidence files" on storage.objects;
create policy "Users delete own evidence files" on storage.objects
for delete to authenticated
using (
  bucket_id in ('problem-evidence', 'resolution-evidence')
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Users delete own avatar" on storage.objects;
create policy "Users delete own avatar" on storage.objects
for delete to authenticated
using (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);
