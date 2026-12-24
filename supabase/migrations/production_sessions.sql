create table if not exists public.production_sessions (
 id uuid primary key default gen_random_uuid(),
 station text not null check(station in ('mega_prime_radio','midul_pes_radio','mega_prime_tv')),
 created_by uuid not null references auth.users(id),
 location text not null check(length(trim(location)) between 1 and 120),
 contribution_url text,
 status text not null default 'requested' check(status in ('requested','connected','disconnected')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.production_sessions enable row level security;
grant select,insert,update on public.production_sessions to authenticated;
drop policy if exists production_session_read on public.production_sessions;
create policy production_session_read on public.production_sessions for select to authenticated using(
 public.is_management() or created_by=auth.uid() or exists(
 select 1 from public.profiles p where p.id=auth.uid() and p.active and p.stations @> array[station]::text[]
 and ('broadcaster'=p.role or 'broadcaster'=any(coalesce(p.additional_roles,'{}'::text[])))
 )
);
drop policy if exists production_session_create on public.production_sessions;
create policy production_session_create on public.production_sessions for insert to authenticated with check(
 created_by=auth.uid() and status='requested' and exists(
 select 1 from public.profiles p where p.id=auth.uid() and p.active and p.stations @> array[station]::text[]
 and ('reporter'=p.role or 'reporter'=any(coalesce(p.additional_roles,'{}'::text[])))
 )
);
drop policy if exists production_session_manage on public.production_sessions;
create policy production_session_manage on public.production_sessions for update to authenticated using(public.is_management()) with check(public.is_management());
