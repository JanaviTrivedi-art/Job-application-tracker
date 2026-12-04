create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  company_name text not null
    check (char_length(btrim(company_name)) between 1 and 120),
  job_title text not null
    check (char_length(btrim(job_title)) between 1 and 160),
  location text not null default ''
    check (char_length(btrim(location)) <= 160),
  job_type text
    check (job_type is null or job_type in ('Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary', 'Other')),
  job_description text not null default ''
    check (char_length(job_description) <= 20000),
  application_date date not null default current_date,
  status text not null default 'Applied'
    check (status in ('Applied', 'Interview', 'Offer', 'Rejected')),
  salary text
    check (salary is null or char_length(salary) <= 160),
  job_url text
    check (job_url is null or (char_length(job_url) <= 2048 and job_url ~* '^https?://[^[:space:]]+$')),
  notes text not null default ''
    check (char_length(notes) <= 20000),
  interview_at timestamptz,
  follow_up_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint applications_id_user_id_key unique (id, user_id)
);

create index if not exists applications_user_id_idx
  on public.applications (user_id);
create index if not exists applications_user_status_idx
  on public.applications (user_id, status);
create index if not exists applications_user_application_date_idx
  on public.applications (user_id, application_date desc);
create index if not exists applications_user_company_title_idx
  on public.applications (user_id, company_name, job_title);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists set_applications_updated_at on public.applications;
create trigger set_applications_updated_at
  before update on public.applications
  for each row execute function public.set_updated_at();

alter table public.applications enable row level security;
drop policy if exists "Users can read their applications" on public.applications;
create policy "Users can read their applications"
  on public.applications for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Users can create their applications" on public.applications;
create policy "Users can create their applications"
  on public.applications for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their applications" on public.applications;
create policy "Users can update their applications"
  on public.applications for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their applications" on public.applications;
create policy "Users can delete their applications"
  on public.applications for delete to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.interviews (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  scheduled_at timestamptz not null,
  interview_type text not null default 'Interview'
    check (char_length(btrim(interview_type)) between 1 and 80),
  notes text not null default ''
    check (char_length(notes) <= 10000),
  created_at timestamptz not null default now(),
  constraint interviews_application_owner_fkey
    foreign key (application_id, user_id)
    references public.applications (id, user_id)
    on delete cascade
);

create index if not exists interviews_user_application_time_idx
  on public.interviews (user_id, application_id, scheduled_at);

alter table public.interviews enable row level security;
drop policy if exists "Users can read their interviews" on public.interviews;
create policy "Users can read their interviews"
  on public.interviews for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Users can create their interviews" on public.interviews;
create policy "Users can create their interviews"
  on public.interviews for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their interviews" on public.interviews;
create policy "Users can update their interviews"
  on public.interviews for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their interviews" on public.interviews;
create policy "Users can delete their interviews"
  on public.interviews for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.applications to authenticated;
grant select, insert, update, delete on public.interviews to authenticated;
