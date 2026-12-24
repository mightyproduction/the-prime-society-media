drop policy if exists social_channels_management_all on public.social_channels;
create policy social_channels_management_insert on public.social_channels
for insert to authenticated with check (private.is_management());
create policy social_channels_management_update on public.social_channels
for update to authenticated using (private.is_management()) with check (private.is_management());
create policy social_channels_management_delete on public.social_channels
for delete to authenticated using (private.is_management());
