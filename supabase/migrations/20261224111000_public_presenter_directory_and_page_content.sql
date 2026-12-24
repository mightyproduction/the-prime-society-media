create or replace function public.public_presenters()
returns table(id uuid,full_name text,role text,stations text[],photo_url text,biography text)
language sql stable security definer set search_path=public as $$
  select p.id,p.full_name,
    case when p.role in ('broadcaster','news_anchor') then p.role
         when 'news_anchor'=any(coalesce(p.additional_roles,'{}'::text[])) then 'news_anchor'
         else 'broadcaster' end as role,
    p.stations,p.photo_url,p.biography
  from public.profiles p
  where p.active and (p.role in ('broadcaster','news_anchor')
    or coalesce(p.additional_roles,'{}'::text[]) && array['broadcaster','news_anchor']::text[])
  order by p.full_name;
$$;
revoke all on function public.public_presenters() from public;
grant execute on function public.public_presenters() to anon, authenticated;
update public.website_pages set content=jsonb_set(jsonb_set(coalesce(content,'{}'::jsonb),'{heading}','"Every voice. Every story. One society."'::jsonb,true),'{body}','"Discover trusted news, engaging radio and television, and the people bringing every story to life."'::jsonb,true) where slug='home';
update public.website_pages set content=jsonb_set(coalesce(content,'{}'::jsonb),'{body}','"The Prime Society brings radio, television, news and entertainment together across our stations. We are building a platform for stories, voices and community connection."'::jsonb,true) where slug='about';
update public.website_pages set content=jsonb_set(coalesce(content,'{}'::jsonb),'{body}','"Send our team a message using the contact form below. We will review your enquiry and respond using the email address you provide."'::jsonb,true) where slug='contact';
update public.website_pages set content=jsonb_set(coalesce(content,'{}'::jsonb),'{body}','"News and updates from The Prime Society."'::jsonb,true) where slug='news';
update public.website_pages set content=jsonb_set(coalesce(content,'{}'::jsonb),'{body}','"Browse upcoming programmes and broadcast rundowns across our radio and television stations."'::jsonb,true) where slug='programmes';
update public.website_pages set content=jsonb_set(coalesce(content,'{}'::jsonb),'{body}','"Meet the broadcasters and news anchors bringing our stations to life."'::jsonb,true) where slug='presenters';
