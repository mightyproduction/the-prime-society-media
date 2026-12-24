create table if not exists public.station_programmes (
 id uuid primary key default gen_random_uuid(),
 station text not null check(station in ('mega_prime_radio','midul_pes_radio','mega_prime_tv')),
 title text not null check(length(trim(title)) between 1 and 120),
 presenter text,
 description text not null default '',
 starts_at timestamptz not null,
 ends_at timestamptz not null,
 rundown jsonb not null default '[]'::jsonb check(jsonb_typeof(rundown)='array'),
 published boolean not null default false,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint station_programmes_valid_time check(ends_at>starts_at)
);
create index if not exists station_programmes_station_start on public.station_programmes(station,starts_at);
alter table public.station_programmes enable row level security;
grant select on public.station_programmes to anon, authenticated;
grant insert,update,delete on public.station_programmes to authenticated;
drop policy if exists station_programmes_public_read on public.station_programmes;
create policy station_programmes_public_read on public.station_programmes for select to anon, authenticated using(published);
drop policy if exists station_programmes_staff_read on public.station_programmes;
create policy station_programmes_staff_read on public.station_programmes for select to authenticated
 using(
  public.is_management() or
  (published and exists(select 1 from public.profiles p where p.id=auth.uid() and p.active
   and p.stations @> array[station]::text[]
   and ('broadcaster'=p.role or 'broadcaster'=any(coalesce(p.additional_roles,'{}'::text[]))
    or 'news_anchor'=p.role or 'news_anchor'=any(coalesce(p.additional_roles,'{}'::text[]))
    or 'reporter'=p.role or 'reporter'=any(coalesce(p.additional_roles,'{}'::text[])))))
 );
drop policy if exists station_programmes_management_insert on public.station_programmes;
create policy station_programmes_management_insert on public.station_programmes for insert to authenticated
 with check(public.is_management() and created_by=auth.uid());
drop policy if exists station_programmes_management_update on public.station_programmes;
create policy station_programmes_management_update on public.station_programmes for update to authenticated
 using(public.is_management()) with check(public.is_management());
drop policy if exists station_programmes_management_delete on public.station_programmes;
create policy station_programmes_management_delete on public.station_programmes for delete to authenticated
 using(public.is_management());
