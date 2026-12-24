-- Apply once in Supabase SQL Editor before using the newsroom.
-- Existing management and public-published policies remain unchanged.
create or replace function public.newsroom_staff()
returns boolean language sql stable security definer set search_path = public as $$
 select exists(select 1 from public.profiles p where p.id=auth.uid() and p.active
 and (p.role in ('director','manager','news_anchor','reporter')
 or coalesce(p.additional_roles,'{}'::text[]) && array['news_anchor','reporter']::text[]));
$$;
revoke all on function public.newsroom_staff() from public;
grant execute on function public.newsroom_staff() to authenticated;
create or replace function public.newsroom_anchor()
returns boolean language sql stable security definer set search_path = public as $$
 select exists(select 1 from public.profiles p where p.id=auth.uid() and p.active
 and (p.role='news_anchor' or 'news_anchor'=any(coalesce(p.additional_roles,'{}'::text[]))));
$$;
revoke all on function public.newsroom_anchor() from public;
grant execute on function public.newsroom_anchor() to authenticated;
drop policy if exists newsroom_read on public.news_articles;
create policy newsroom_read on public.news_articles for select to authenticated
 using (public.newsroom_staff() and (author_id=auth.uid() or public.newsroom_anchor() or public.is_management()));
drop policy if exists newsroom_insert on public.news_articles;
create policy newsroom_insert on public.news_articles for insert to authenticated
 with check (public.newsroom_staff() and author_id=auth.uid() and not published);
drop policy if exists newsroom_update on public.news_articles;
create policy newsroom_update on public.news_articles for update to authenticated
 using (public.newsroom_staff() and author_id=auth.uid() and not published)
 with check (public.newsroom_staff() and author_id=auth.uid() and not published);
