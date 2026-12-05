alter table public.applications
  drop constraint if exists applications_status_check;

alter table public.applications
  add constraint applications_status_check
    check (status in ('Saved', 'Applied', 'Assessment', 'Interview', 'Offer', 'Rejected')),
  alter column status set default 'Saved';

create table if not exists public.application_tasks (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  due_date date not null,
  notes text not null default '' check (char_length(notes) <= 5000),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint application_tasks_application_owner_fkey
    foreign key (application_id, user_id)
    references public.applications (id, user_id) on delete cascade
);

create index if not exists application_tasks_user_due_idx
  on public.application_tasks (user_id, completed_at, due_date);
create index if not exists application_tasks_application_idx
  on public.application_tasks (application_id, due_date);

drop trigger if exists set_application_tasks_updated_at on public.application_tasks;
create trigger set_application_tasks_updated_at
  before update on public.application_tasks
  for each row execute function public.set_updated_at();

alter table public.application_tasks enable row level security;
drop policy if exists "Users can read their application tasks" on public.application_tasks;
create policy "Users can read their application tasks"
  on public.application_tasks for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Users can create their application tasks" on public.application_tasks;
create policy "Users can create their application tasks"
  on public.application_tasks for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their application tasks" on public.application_tasks;
create policy "Users can update their application tasks"
  on public.application_tasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their application tasks" on public.application_tasks;
create policy "Users can delete their application tasks"
  on public.application_tasks for delete to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.application_contacts (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  role text not null default '' check (char_length(role) <= 120),
  email text not null default '' check (char_length(email) <= 254),
  phone text not null default '' check (char_length(phone) <= 40),
  notes text not null default '' check (char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  constraint application_contacts_application_owner_fkey
    foreign key (application_id, user_id)
    references public.applications (id, user_id) on delete cascade
);

create index if not exists application_contacts_user_application_idx
  on public.application_contacts (user_id, application_id);

alter table public.application_contacts enable row level security;
drop policy if exists "Users can read their application contacts" on public.application_contacts;
create policy "Users can read their application contacts"
  on public.application_contacts for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Users can create their application contacts" on public.application_contacts;
create policy "Users can create their application contacts"
  on public.application_contacts for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their application contacts" on public.application_contacts;
create policy "Users can update their application contacts"
  on public.application_contacts for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their application contacts" on public.application_contacts;
create policy "Users can delete their application contacts"
  on public.application_contacts for delete to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.application_attachments (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  document_type text not null check (document_type in ('resume', 'cover_letter')),
  file_name text not null check (char_length(btrim(file_name)) between 1 and 255),
  storage_path text not null unique,
  file_size bigint not null check (file_size between 1 and 10485760),
  created_at timestamptz not null default now(),
  constraint application_attachments_application_owner_fkey
    foreign key (application_id, user_id)
    references public.applications (id, user_id) on delete cascade,
  constraint application_attachments_owner_path_check
    check (storage_path like user_id::text || '/' || application_id::text || '/%')
);

create index if not exists application_attachments_user_application_idx
  on public.application_attachments (user_id, application_id);

alter table public.application_attachments enable row level security;
drop policy if exists "Users can read their application attachments" on public.application_attachments;
create policy "Users can read their application attachments"
  on public.application_attachments for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Users can create their application attachments" on public.application_attachments;
create policy "Users can create their application attachments"
  on public.application_attachments for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their application attachments" on public.application_attachments;
create policy "Users can update their application attachments"
  on public.application_attachments for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their application attachments" on public.application_attachments;
create policy "Users can delete their application attachments"
  on public.application_attachments for delete to authenticated
  using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('application-documents', 'application-documents', false, 10485760, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = 10485760,
      allowed_mime_types = array['application/pdf'];

drop policy if exists "Users can read their application documents" on storage.objects;
create policy "Users can read their application documents"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'application-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.applications a
      where a.id::text = (storage.foldername(name))[2]
        and a.user_id = (select auth.uid())
    )
  );
drop policy if exists "Users can upload their application documents" on storage.objects;
create policy "Users can upload their application documents"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'application-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.applications a
      where a.id::text = (storage.foldername(name))[2]
        and a.user_id = (select auth.uid())
    )
  );
drop policy if exists "Users can update their application documents" on storage.objects;
create policy "Users can update their application documents"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'application-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.applications a
      where a.id::text = (storage.foldername(name))[2]
        and a.user_id = (select auth.uid())
    )
  )
  with check (
    bucket_id = 'application-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.applications a
      where a.id::text = (storage.foldername(name))[2]
        and a.user_id = (select auth.uid())
    )
  );
drop policy if exists "Users can delete their application documents" on storage.objects;
create policy "Users can delete their application documents"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'application-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.applications a
      where a.id::text = (storage.foldername(name))[2]
        and a.user_id = (select auth.uid())
    )
  );

grant select, insert, update, delete on public.application_tasks to authenticated;
grant select, insert, update, delete on public.application_contacts to authenticated;
grant select, insert, update, delete on public.application_attachments to authenticated;
