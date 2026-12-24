-- Station transmission status; this coordinates on-air state but does not encode or relay media.
create table if not exists public.station_transmissions (
 id uuid primary key default gen_random_uuid(),
 station text not null check (station in ('mega_prime_radio','midul_pes_radio','mega_prime_tv')),
 started_by uuid not null references auth.users(id),
 status text not null check (status in ('on_air','off_air')),
 stream_url text,
 started_at timestamptz not null default now(),
 ended_at timestamptz
);
create unique index if not exists station_one_active_transmission on public.station_transmissions(station) where status='on_air';
alter table public.station_transmissions enable row level security;
grant select on public.station_transmissions to anon, authenticated;
grant insert, update on public.station_transmissions to authenticated;
drop policy if exists transmission_public_active_read on public.station_transmissions;
create policy transmission_public_active_read on public.station_transmissions for select to anon, authenticated using(status='on_air');
drop policy if exists transmission_staff_start on public.station_transmissions;
create policy transmission_staff_start on public.station_transmissions for insert to authenticated with check (
 started_by=auth.uid() and status='on_air' and exists(
  select 1 from public.profiles p where p.id=auth.uid() and p.active and p.stations @> array[station]::text[]
  and ('broadcaster'=p.role or 'broadcaster'=any(coalesce(p.additional_roles,'{}'::text[])))
 )
);
drop policy if exists transmission_owner_stop on public.station_transmissions;
create policy transmission_owner_stop on public.station_transmissions for update to authenticated
 using(started_by=auth.uid() or public.is_management())
 with check(status='off_air' and (started_by=auth.uid() or public.is_management()));
