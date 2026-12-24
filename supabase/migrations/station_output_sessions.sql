create table if not exists public.station_output_sessions (
 station text primary key check(station in ('mega_prime_radio','midul_pes_radio','mega_prime_tv')),
 egress_id text,
 status text not null default 'stopped' check(status in ('active','stopped')),
 started_by uuid references auth.users(id),
 started_at timestamptz,
 updated_at timestamptz not null default now()
);
alter table public.station_output_sessions enable row level security;
grant select on public.station_output_sessions to authenticated;
drop policy if exists station_output_management_read on public.station_output_sessions;
create policy station_output_management_read on public.station_output_sessions
 for select to authenticated using(public.is_management());
-- Writes are performed only by the service-role Edge Function.
