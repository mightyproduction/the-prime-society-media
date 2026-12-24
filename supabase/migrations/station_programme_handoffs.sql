create table if not exists public.station_programme_handoffs (
 id uuid primary key default gen_random_uuid(),
 station text not null check(station in ('mega_prime_radio','midul_pes_radio','mega_prime_tv')),
 programme_id uuid references public.station_programmes(id) on delete set null,
 presenter_name text not null default '',
 handover_note text not null default '',
 handed_over_by uuid not null references auth.users(id),
 handed_over_at timestamptz not null default now()
);
create index if not exists station_programme_handoffs_station_time on public.station_programme_handoffs(station,handed_over_at desc);
alter table public.station_programme_handoffs enable row level security;
grant select,insert on public.station_programme_handoffs to authenticated;
drop policy if exists station_programme_handoffs_staff_read on public.station_programme_handoffs;
create policy station_programme_handoffs_staff_read on public.station_programme_handoffs for select to authenticated
 using(public.is_management() or exists(
  select 1 from public.profiles p where p.id=auth.uid() and p.active
   and p.stations @> array[station]::text[]
   and ('broadcaster'=p.role or 'broadcaster'=any(coalesce(p.additional_roles,'{}'::text[])))
 ));
drop policy if exists station_programme_handoffs_staff_insert on public.station_programme_handoffs;
create policy station_programme_handoffs_staff_insert on public.station_programme_handoffs for insert to authenticated
 with check(handed_over_by=auth.uid() and (public.is_management() or exists(
  select 1 from public.profiles p where p.id=auth.uid() and p.active
   and p.stations @> array[station]::text[]
   and ('broadcaster'=p.role or 'broadcaster'=any(coalesce(p.additional_roles,'{}'::text[])))
 )));
