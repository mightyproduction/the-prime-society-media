drop function if exists public.public_presenters();
grant select (id, full_name, role, additional_roles, stations, photo_url, biography)
  on public.profiles to anon;
drop policy if exists public_presenter_read on public.profiles;
create policy public_presenter_read on public.profiles
  for select to anon
  using (
    active = true and
    (role in ('broadcaster','news_anchor')
      or coalesce(additional_roles,'{}'::text[]) && array['broadcaster','news_anchor']::text[])
  );
