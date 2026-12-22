-- Nearby: profile photos. Run ONCE in Supabase > SQL Editor, BEFORE uploading the new website files.

-- 1) A place to keep the photos: public to view, JPEG only, max 150 KB each
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 153600, array['image/jpeg'])
on conflict (id) do update
  set public = true, file_size_limit = 153600, allowed_mime_types = array['image/jpeg'];

-- 2) Visitors may only ADD photos with a random file name. They cannot list, replace or delete anything.
drop policy if exists "anyone can upload avatars" on storage.objects;
create policy "anyone can upload avatars" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'avatars' and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$');

-- 3) Each listing can point to one photo (file name only, checked strictly)
alter table businesses add column if not exists photo text;
alter table businesses drop constraint if exists businesses_photo_fmt;
alter table businesses add constraint businesses_photo_fmt
  check (photo is null or photo ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$') not valid;

-- 4) The public list now includes the photo (same as before, plus b.photo at the end)
create or replace view directory with (security_invoker = true) as
select b.id, b.name, b.category, b.city, b.area, b.phone, b.whatsapp, b.description, b.skills, b.price, b.created_at,
  coalesce((select avg(r.rating) from reviews r where r.business_id = b.id), 0)::numeric(3,2) as avg_rating,
  (select count(*) from reviews r where r.business_id = b.id)::int as review_count,
  lower(concat_ws(' ', b.name, b.category, b.city, b.area, b.description, array_to_string(b.skills, ' '))) as search_text,
  b.photo
from businesses b
where not b.hidden;
grant select on directory to anon, authenticated;

-- To remove a bad photo later: Supabase > Storage > avatars > delete the file,
-- and in Table Editor > businesses clear that listing's "photo" cell (or set hidden = true).
