-- Apply after the newsroom migration. Private storage; station access enforced by RLS.
create table if not exists public.media_folders (
 id uuid primary key default gen_random_uuid(),
 station text not null check (station in ('mega_prime_radio','midul_pes_radio','mega_prime_tv')),
 name text not null check (length(trim(name)) between 1 and 100),
 unique(station,name)
);
alter table public.media_library add column if not exists folder_id uuid references public.media_folders(id);
alter table public.media_folders enable row level security;
create or replace function public.station_staff(s text)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.profiles p where p.id=auth.uid() and p.active
 and (p.role in ('director','manager') or
 (s=any(coalesce(p.stations,'{}'::text[])) and
 (p.role in ('broadcaster','news_anchor','reporter') or coalesce(p.additional_roles,'{}'::text[]) && array['broadcaster','news_anchor','reporter']::text[]))));
$$;
revoke all on function public.station_staff(text) from public;
grant execute on function public.station_staff(text) to authenticated;
grant select,insert,update,delete on public.media_folders to authenticated;
create policy folder_read on public.media_folders for select to authenticated using(public.station_staff(station));
create policy folder_manage on public.media_folders for all to authenticated using(public.is_management()) with check(public.is_management());
create policy library_staff_read on public.media_library for select to authenticated
 using(public.station_staff(station) and (is_published or uploaded_by=auth.uid() or public.is_management()));
create policy library_staff_upload on public.media_library for insert to authenticated
 with check(public.station_staff(station) and uploaded_by=auth.uid() and not is_published);
insert into storage.buckets(id,name,public) values('station-media','station-media',false) on conflict(id) do nothing;
-- Object path: uploader UUID / random UUID / filename.
create policy station_media_upload on storage.objects for insert to authenticated
 with check(bucket_id='station-media' and (storage.foldername(name))[1]=auth.uid()::text
 and exists(select 1 from public.profiles p where p.id=auth.uid() and p.active
 and (p.role in ('director','manager','broadcaster','news_anchor','reporter') or cardinality(coalesce(p.additional_roles,'{}'::text[]))>0)));
create policy station_media_read on storage.objects for select to authenticated using(
 bucket_id='station-media' and ((storage.foldername(name))[1]=auth.uid()::text or exists(
 select 1 from public.media_library m where m.file_url=name and public.station_staff(m.station)
 and (m.is_published or public.is_management()))));
create policy station_media_cleanup on storage.objects for delete to authenticated using(
 bucket_id='station-media' and (storage.foldername(name))[1]=auth.uid()::text);
