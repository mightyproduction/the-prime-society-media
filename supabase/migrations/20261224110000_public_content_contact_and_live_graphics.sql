alter table public.station_transmissions
  add column if not exists tv_layout text not null default 'studio-grid',
  add column if not exists lower_third text not null default '',
  add column if not exists programme_title text not null default '',
  add column if not exists presenter_name text not null default '',
  add column if not exists ticker text not null default '';
alter table public.station_transmissions
  drop constraint if exists station_transmissions_tv_layout_check;
alter table public.station_transmissions
  add constraint station_transmissions_tv_layout_check
  check (tv_layout in ('studio-grid','reporter-side-by-side','reporter-full'));

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  email text not null check (length(trim(email)) between 5 and 254),
  subject text not null check (length(trim(subject)) between 1 and 160),
  message text not null check (length(trim(message)) between 1 and 5000),
  status text not null default 'new' check (status in ('new','read','replied','archived')),
  created_at timestamptz not null default now()
);
alter table public.contact_messages enable row level security;
grant insert on public.contact_messages to anon, authenticated;
grant select, update, delete on public.contact_messages to authenticated;
drop policy if exists contact_public_submit on public.contact_messages;
create policy contact_public_submit on public.contact_messages
  for insert to anon, authenticated
  with check (
    length(trim(name)) between 1 and 100 and
    length(trim(email)) between 5 and 254 and
    length(trim(subject)) between 1 and 160 and
    length(trim(message)) between 1 and 5000 and status='new'
  );
drop policy if exists contact_management_read on public.contact_messages;
create policy contact_management_read on public.contact_messages
  for select to authenticated using (public.is_management());
drop policy if exists contact_management_update on public.contact_messages;
create policy contact_management_update on public.contact_messages
  for update to authenticated using (public.is_management())
  with check (public.is_management());
drop policy if exists contact_management_delete on public.contact_messages;
create policy contact_management_delete on public.contact_messages
  for delete to authenticated using (public.is_management());
create index if not exists contact_messages_created_at_idx
  on public.contact_messages(created_at desc);
create index if not exists contact_messages_status_idx
  on public.contact_messages(status);

-- Split anonymous public-read policies from authenticated management reads
-- before removing PUBLIC execution from the management predicate.
drop policy if exists "Public read live sessions" on public.broadcast_sessions;
create policy "Public read live sessions" on public.broadcast_sessions
  for select to anon using (is_live=true);
drop policy if exists broadcast_sessions_authenticated_read on public.broadcast_sessions;
create policy broadcast_sessions_authenticated_read on public.broadcast_sessions
  for select to authenticated using (is_live=true or public.is_management());

drop policy if exists "Public reads published media" on public.media_library;
create policy "Public reads published media" on public.media_library
  for select to anon using (is_published=true);
drop policy if exists media_library_authenticated_public_read on public.media_library;
create policy media_library_authenticated_public_read on public.media_library
  for select to authenticated using (is_published=true or public.is_management());

drop policy if exists "Public reads published news" on public.news_articles;
create policy "Public reads published news" on public.news_articles
  for select to anon using (published=true);
drop policy if exists news_articles_authenticated_public_read on public.news_articles;
create policy news_articles_authenticated_public_read on public.news_articles
  for select to authenticated using (published=true or public.is_management());

drop policy if exists "Public reads published programmes" on public.programmes;
create policy "Public reads published programmes" on public.programmes
  for select to anon using (is_published=true);
drop policy if exists programmes_authenticated_public_read on public.programmes;
create policy programmes_authenticated_public_read on public.programmes
  for select to authenticated using (is_published=true or public.is_management());

drop policy if exists "Public can read published pages" on public.website_pages;
create policy "Public can read published pages" on public.website_pages
  for select to anon using (published=true);
drop policy if exists website_pages_authenticated_public_read on public.website_pages;
create policy website_pages_authenticated_public_read on public.website_pages
  for select to authenticated using (published=true or public.is_management());

revoke all on function public.is_management() from public;
grant execute on function public.is_management() to authenticated;
