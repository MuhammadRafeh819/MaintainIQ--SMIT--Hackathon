-- =============================================================================
-- MaintainIQ — Schema + RLS + Triggers
-- Run this entire script in Supabase → SQL Editor → New query → Run
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. profiles table (extends auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  full_name   text not null,
  role        text not null default 'technician' check (role in ('admin', 'technician')),
  created_at  timestamptz not null default now()
);

-- Auto-create a profile row when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', 'New User'),
    coalesce(new.raw_user_meta_data->>'role', 'technician')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 2. assets table
-- -----------------------------------------------------------------------------
create table if not exists public.assets (
  id                       uuid primary key default gen_random_uuid(),
  code                     text not null unique,
  name                     text not null,
  category                 text,
  location                 text,
  model                    text,
  serial_number            text,
  status                   text not null default 'Operational'
    check (status in ('Operational','Issue Reported','Under Inspection','Under Maintenance','Out of Service','Retired')),
  condition                text not null default 'Good'
    check (condition in ('Excellent','Good','Fair','Poor','Damaged')),
  assigned_technician_id   uuid references public.profiles(id) on delete set null,
  last_service_date        date,
  next_service_date        date,
  notes                    text,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index if not exists idx_assets_status      on public.assets(status);
create index if not exists idx_assets_category    on public.assets(category);
create index if not exists idx_assets_assigned_to on public.assets(assigned_technician_id);

-- -----------------------------------------------------------------------------
-- 3. issues table
-- -----------------------------------------------------------------------------
create table if not exists public.issues (
  id                 uuid primary key default gen_random_uuid(),
  issue_number       text not null unique,
  asset_id           uuid not null references public.assets(id) on delete cascade,
  title              text not null,
  description        text not null,
  category           text not null default 'Other',
  priority           text not null default 'Medium'
    check (priority in ('Low','Medium','High','Critical')),
  status             text not null default 'Reported'
    check (status in ('Reported','Assigned','Inspection Started','Maintenance In Progress','Waiting for Parts','Resolved','Closed','Reopened')),
  reporter_name      text,
  reporter_contact   text,
  created_by         uuid references public.profiles(id) on delete set null,
  assigned_to        uuid references public.profiles(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  resolved_at        timestamptz,
  closed_at          timestamptz
);
create index if not exists idx_issues_asset_id  on public.issues(asset_id);
create index if not exists idx_issues_status     on public.issues(status);
create index if not exists idx_issues_priority   on public.issues(priority);
create index if not exists idx_issues_assigned_to on public.issues(assigned_to);

-- -----------------------------------------------------------------------------
-- 4. maintenance_records table
-- -----------------------------------------------------------------------------
create table if not exists public.maintenance_records (
  id                    uuid primary key default gen_random_uuid(),
  issue_id              uuid not null references public.issues(id) on delete cascade,
  technician_id         uuid references public.profiles(id) on delete set null,
  technician_name       text not null,
  inspection_notes      text,
  work_performed        text not null,
  parts_replaced        text,
  cost                  numeric(10,2) check (cost >= 0),
  time_spent_minutes    integer check (time_spent_minutes >= 0),
  condition_after       text,
  evidence_urls         text[],
  created_at            timestamptz not null default now()
);
create index if not exists idx_maint_issue_id on public.maintenance_records(issue_id);

-- -----------------------------------------------------------------------------
-- 5. asset_history table (append-only)
-- -----------------------------------------------------------------------------
create table if not exists public.asset_history (
  id           uuid primary key default gen_random_uuid(),
  asset_id     uuid not null references public.assets(id) on delete cascade,
  issue_id     uuid references public.issues(id) on delete set null,
  actor_id     uuid references public.profiles(id) on delete set null,
  actor_name   text not null default 'System',
  action       text not null,
  details      text,
  created_at   timestamptz not null default now()
);
create index if not exists idx_history_asset_id on public.asset_history(asset_id);
create index if not exists idx_history_issue_id on public.asset_history(issue_id);

-- -----------------------------------------------------------------------------
-- 6. Row-Level Security
-- -----------------------------------------------------------------------------

-- SECURITY DEFINER trigger to auto-update asset status when an issue is
-- reported. This is needed because anonymous users (public page) can INSERT
-- issues but cannot UPDATE assets. Running as SECURITY DEFINER bypasses RLS.
create or replace function public.auto_update_asset_status_on_issue()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  -- Only flip to "Issue Reported" if the asset is currently Operational.
  -- Retired / Out of Service assets stay in their current status.
  update public.assets
     set status = 'Issue Reported',
         updated_at = now()
   where id = new.asset_id
     and status in ('Operational');
  return new;
end;
$$;

drop trigger if exists on_issue_inserted on public.issues;
create trigger on_issue_inserted
  after insert on public.issues
  for each row execute function public.auto_update_asset_status_on_issue();

-- profiles: each user can read all profiles (needed for assignment dropdown),
-- but only update their own. Anonymous can't read.
alter table public.profiles enable row level security;
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated" on public.profiles
  for select using (auth.role() = 'authenticated');
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- assets: authenticated users can read/write. Anonymous users (public page)
-- can only read the SAFE columns via a separate function-like view below.
alter table public.assets enable row level security;
drop policy if exists "assets_select_authenticated" on public.assets;
create policy "assets_select_authenticated" on public.assets
  for select using (auth.role() = 'authenticated');
drop policy if exists "assets_insert_authenticated" on public.assets;
create policy "assets_insert_authenticated" on public.assets
  for insert with check (auth.role() = 'authenticated');
drop policy if exists "assets_update_authenticated" on public.assets;
create policy "assets_update_authenticated" on public.assets
  for update using (auth.role() = 'authenticated');
drop policy if exists "assets_delete_authenticated" on public.assets;
create policy "assets_delete_authenticated" on public.assets
  for delete using (auth.role() = 'authenticated');

-- issues: authenticated users can read/write all (single-org demo).
-- Anonymous users can INSERT (to support the public report form) but not SELECT.
alter table public.issues enable row level security;
drop policy if exists "issues_select_authenticated" on public.issues;
create policy "issues_select_authenticated" on public.issues
  for select using (auth.role() = 'authenticated');
drop policy if exists "issues_insert_anyone" on public.issues;
create policy "issues_insert_anyone" on public.issues
  for insert with check (true);  -- public can report issues
drop policy if exists "issues_update_authenticated" on public.issues;
create policy "issues_update_authenticated" on public.issues
  for update using (auth.role() = 'authenticated');
drop policy if exists "issues_delete_authenticated" on public.issues;
create policy "issues_delete_authenticated" on public.issues
  for delete using (auth.role() = 'authenticated');

-- maintenance_records: authenticated only.
alter table public.maintenance_records enable row level security;
drop policy if exists "maint_select_authenticated" on public.maintenance_records;
create policy "maint_select_authenticated" on public.maintenance_records
  for select using (auth.role() = 'authenticated');
drop policy if exists "maint_insert_authenticated" on public.maintenance_records;
create policy "maint_insert_authenticated" on public.maintenance_records
  for insert with check (auth.role() = 'authenticated');

-- asset_history: authenticated can read; anyone can INSERT (so public reports
-- can also log history); nobody can UPDATE or DELETE (append-only).
alter table public.asset_history enable row level security;
drop policy if exists "history_select_authenticated" on public.asset_history;
create policy "history_select_authenticated" on public.asset_history
  for select using (auth.role() = 'authenticated');
drop policy if exists "history_insert_anyone" on public.asset_history;
create policy "history_insert_anyone" on public.asset_history
  for insert with check (true);

-- -----------------------------------------------------------------------------
-- 7. Public-safe asset view (for the QR landing page)
--    Exposes ONLY safe columns — no notes, serial #s, costs, or technician IDs.
-- -----------------------------------------------------------------------------
create or replace view public.public_assets as
  select
    id, code, name, category, location, status, condition,
    last_service_date, next_service_date, created_at
  from public.assets;

alter view public.public_assets owner to postgres;
grant select on public.public_assets to anon, authenticated;

-- Public-safe recent issues view (open issues only, safe columns only)
create or replace view public.public_issues as
  select
    id, issue_number, asset_id, title, status, priority, category, created_at
  from public.issues
  where status in ('Reported','Assigned','Inspection Started','Maintenance In Progress','Waiting for Parts','Reopened');

alter view public.public_issues owner to postgres;
grant select on public.public_issues to anon, authenticated;

-- Public-safe history view
create or replace view public.public_asset_history as
  select
    id, asset_id, issue_id, action, actor_name, details, created_at
  from public.asset_history;

alter view public.public_asset_history owner to postgres;
grant select on public.public_asset_history to anon, authenticated;