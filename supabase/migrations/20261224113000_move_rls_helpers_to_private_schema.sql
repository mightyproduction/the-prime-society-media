create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
create or replace function private.is_management() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.profiles where id=auth.uid() and active=true and role in ('director','manager'));
$$;
create or replace function private.newsroom_staff() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.profiles where id=auth.uid() and active=true and (role in ('director','manager','news_anchor','reporter') or additional_roles && array['news_anchor','reporter']::text[]));
$$;
create or replace function private.newsroom_anchor() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.profiles where id=auth.uid() and active=true and (role in ('director','manager','news_anchor') or 'news_anchor'=any(additional_roles)));
$$;
create or replace function private.station_staff(s text) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.profiles where id=auth.uid() and active=true and (role in ('director','manager') or s=any(stations)));
$$;
grant execute on function private.is_management() to authenticated;
grant execute on function private.newsroom_staff() to authenticated;
grant execute on function private.newsroom_anchor() to authenticated;
grant execute on function private.station_staff(text) to authenticated;
do $$
declare r record; q text; c text;
begin
 for r in select schemaname,tablename,policyname,qual,with_check from pg_policies where schemaname in ('public','storage') loop
  q:=r.qual;c:=r.with_check;
  if q is not null then
   q:=replace(q,'public.is_management()','__IS_MGMT__');q:=replace(q,'is_management()','(select private.is_management())');q:=replace(q,'__IS_MGMT__','(select private.is_management())');
   q:=replace(q,'public.newsroom_staff()','__NEWS_STAFF__');q:=replace(q,'newsroom_staff()','(select private.newsroom_staff())');q:=replace(q,'__NEWS_STAFF__','(select private.newsroom_staff())');
   q:=replace(q,'public.newsroom_anchor()','__NEWS_ANCHOR__');q:=replace(q,'newsroom_anchor()','(select private.newsroom_anchor())');q:=replace(q,'__NEWS_ANCHOR__','(select private.newsroom_anchor())');
   q:=replace(q,'public.station_staff(','station_staff(');q:=regexp_replace(q,'(^|[^.[:alnum:]_])station_staff\(([^()]*)\)','\1(select private.station_staff(\2))','g');
   q:=replace(q,'auth.uid()','(select auth.uid())');
  end if;
  if c is not null then
   c:=replace(c,'public.is_management()','__IS_MGMT__');c:=replace(c,'is_management()','(select private.is_management())');c:=replace(c,'__IS_MGMT__','(select private.is_management())');
   c:=replace(c,'public.newsroom_staff()','__NEWS_STAFF__');c:=replace(c,'newsroom_staff()','(select private.newsroom_staff())');c:=replace(c,'__NEWS_STAFF__','(select private.newsroom_staff())');
   c:=replace(c,'public.newsroom_anchor()','__NEWS_ANCHOR__');c:=replace(c,'newsroom_anchor()','(select private.newsroom_anchor())');c:=replace(c,'__NEWS_ANCHOR__','(select private.newsroom_anchor())');
   c:=replace(c,'public.station_staff(','station_staff(');c:=regexp_replace(c,'(^|[^.[:alnum:]_])station_staff\(([^()]*)\)','\1(select private.station_staff(\2))','g');
   c:=replace(c,'auth.uid()','(select auth.uid())');
  end if;
  if q is distinct from r.qual or c is distinct from r.with_check then
   if q is not null and c is not null then execute format('alter policy %I on %I.%I using (%s) with check (%s)',r.policyname,r.schemaname,r.tablename,q,c);
   elsif q is not null then execute format('alter policy %I on %I.%I using (%s)',r.policyname,r.schemaname,r.tablename,q);
   elsif c is not null then execute format('alter policy %I on %I.%I with check (%s)',r.policyname,r.schemaname,r.tablename,c);
   end if;
  end if;
 end loop;
end;
$$;
revoke all on function public.is_management() from public,anon,authenticated;
revoke all on function public.newsroom_staff() from public,anon,authenticated;
revoke all on function public.newsroom_anchor() from public,anon,authenticated;
revoke all on function public.station_staff(text) from public,anon,authenticated;
