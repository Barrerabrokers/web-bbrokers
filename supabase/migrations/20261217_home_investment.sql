begin;
create table if not exists public.site_configs (
  key text primary key,
  content jsonb not null,
  updated_at timestamptz default now(),
  updated_by uuid null
);
alter table public.site_configs enable row level security;
revoke all on public.site_configs from anon, authenticated;
grant select on public.site_configs to anon, authenticated;
grant insert, update on public.site_configs to authenticated;
grant select, insert, update on public.site_configs to service_role;
drop policy if exists investment_read on public.site_configs;
create policy investment_read on public.site_configs for select to anon, authenticated using (key='home_investment');
-- NextAuth writes go through the guarded server. Only trusted app_metadata can grant equivalent JWT roles.
drop policy if exists investment_insert on public.site_configs;
create policy investment_insert on public.site_configs for insert to authenticated
with check (key='home_investment' and auth.jwt()->'app_metadata'->>'crm_role' in ('admin','marketing'));
drop policy if exists investment_update on public.site_configs;
create policy investment_update on public.site_configs for update to authenticated
using (key='home_investment' and auth.jwt()->'app_metadata'->>'crm_role' in ('admin','marketing'))
with check (key='home_investment' and auth.jwt()->'app_metadata'->>'crm_role' in ('admin','marketing'));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('site-assets','site-assets',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
drop policy if exists investment_images_read on storage.objects;
create policy investment_images_read on storage.objects for select to anon,authenticated
using(bucket_id='site-assets' and (storage.foldername(name))[1]='home-inversion');
drop policy if exists investment_images_insert on storage.objects;
create policy investment_images_insert on storage.objects for insert to authenticated
with check(bucket_id='site-assets' and (storage.foldername(name))[1]='home-inversion'
and auth.jwt()->'app_metadata'->>'crm_role' in ('admin','marketing'));
commit;
