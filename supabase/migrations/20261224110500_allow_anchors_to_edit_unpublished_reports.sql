drop policy if exists newsroom_update on public.news_articles;
create policy newsroom_update on public.news_articles
  for update to authenticated
  using (
    newsroom_staff() and not published and
    (author_id=auth.uid() or newsroom_anchor() or is_management())
  )
  with check (
    newsroom_staff() and not published and
    (author_id=auth.uid() or newsroom_anchor() or is_management())
  );
