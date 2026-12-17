begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('memories','memories',false,5242880,array['image/webp','image/jpeg','image/png'])
 on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy memories_read on storage.objects for select to authenticated using (
 bucket_id='memories' and exists (
 select from public.activities a where a.plan_id::text=(storage.foldername(name))[1]
 and a.id::text=(storage.foldername(name))[2] and public.is_plan_member(a.plan_id)));
create policy memories_upload on storage.objects for insert to authenticated with check (
 bucket_id='memories' and exists (
 select from public.activities a where a.plan_id::text=(storage.foldername(name))[1]
 and a.id::text=(storage.foldername(name))[2] and public.is_plan_editor(a.plan_id)));
create policy memories_remove on storage.objects for delete to authenticated using (
 bucket_id='memories' and exists (
 select from public.activities a where a.plan_id::text=(storage.foldername(name))[1]
 and a.id::text=(storage.foldername(name))[2] and public.is_plan_editor(a.plan_id)));
commit;
