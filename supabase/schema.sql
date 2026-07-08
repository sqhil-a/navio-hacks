create table if not exists public.hackathon_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text,
  email text,
  url text not null check (url ~* '^https?://'),
  created_at timestamptz not null default now()
);

alter table public.hackathon_submissions enable row level security;

create policy "Users can read their own hackathon submissions"
on public.hackathon_submissions
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can create their own hackathon submissions"
on public.hackathon_submissions
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create index if not exists hackathon_submissions_user_created_at_idx
on public.hackathon_submissions (user_id, created_at desc);
