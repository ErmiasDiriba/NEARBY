-- Nearby: owner editing with a private edit code. Run ONCE in Supabase > SQL Editor (after security-setup.sql).

-- 1) Store only a hash of each listing's edit code. Visitors can never read it.
alter table businesses add column if not exists edit_hash text;
alter table businesses add constraint businesses_edit_hash_fmt check (edit_hash is null or edit_hash ~ '^[0-9a-f]{64}$') not valid;
revoke select, insert on businesses from anon, authenticated;
grant select (id, name, category, city, area, phone, whatsapp, description, skills, price, created_at, hidden) on businesses to anon, authenticated;
grant insert (name, category, city, area, phone, whatsapp, description, skills, price, edit_hash) on businesses to anon, authenticated;

-- 2) Edit / delete / find, only with the correct code
create or replace function update_business(p_id uuid, p_key text, p_name text, p_category text, p_city text, p_area text, p_phone text,
  p_whatsapp text, p_description text, p_skills text[], p_price text)
returns void language plpgsql security definer set search_path = public as $$
declare h text;
begin
  select edit_hash into h from businesses where id = p_id;
  if h is null or h <> encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex') then
    raise exception 'Wrong edit code for this listing.';
  end if;
  update businesses set name = p_name, category = p_category, city = p_city, area = p_area, phone = p_phone,
    whatsapp = p_whatsapp, description = p_description, skills = p_skills, price = p_price where id = p_id;
end $$;

create or replace function delete_business(p_id uuid, p_key text)
returns void language plpgsql security definer set search_path = public as $$
declare h text;
begin
  select edit_hash into h from businesses where id = p_id;
  if h is null or h <> encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex') then
    raise exception 'Wrong edit code for this listing.';
  end if;
  delete from businesses where id = p_id;
end $$;

create or replace function find_listing(p_key text)
returns uuid language sql security definer set search_path = public stable as $$
  select id from businesses where edit_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex') and not hidden limit 1
$$;

revoke all on function update_business(uuid, text, text, text, text, text, text, text, text, text[], text) from public;
revoke all on function delete_business(uuid, text) from public;
revoke all on function find_listing(text) from public;
grant execute on function update_business(uuid, text, text, text, text, text, text, text, text, text[], text) to anon, authenticated;
grant execute on function delete_business(uuid, text) to anon, authenticated;
grant execute on function find_listing(text) to anon, authenticated;
