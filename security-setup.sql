-- Nearby: final security + performance setup. Run ONCE in Supabase > SQL Editor.

-- 1) Hide switch + strict data checks (apply to new rows)
alter table businesses add column if not exists hidden boolean not null default false;
alter table businesses add constraint businesses_phone_fmt check (phone ~ '^\+[1-9][0-9]{7,14}$') not valid;
alter table businesses add constraint businesses_wa_fmt check (whatsapp is null or whatsapp ~ '^\+[1-9][0-9]{7,14}$') not valid;
alter table businesses add constraint businesses_skills_len check (cardinality(skills) <= 10) not valid;

-- 2) Reports from visitors (insert-only; only you can read them in Table Editor)
create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  reason text not null check (reason in ('scam','wrong_number','inappropriate','other')),
  created_at timestamptz default now()
);
alter table reports enable row level security;
drop policy if exists "anyone can report" on reports;
create policy "anyone can report" on reports for insert with check (true);
grant insert on reports to anon, authenticated;

-- 3) Visitors only ever see listings that are not hidden
drop policy if exists "anyone can read businesses" on businesses;
drop policy if exists "anyone can read visible businesses" on businesses;
create policy "anyone can read visible businesses" on businesses for select using (not hidden);

-- 4) Anti-spam: global speed limits + max 3 listings per phone number
create or replace function limit_submissions() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  execute format('select count(*) from public.%I where created_at > now() - interval ''1 minute''', tg_table_name) into n;
  if n >= tg_argv[0]::int then
    raise exception 'Too many submissions right now. Please try again in a minute.';
  end if;
  if tg_table_name = 'businesses' then
    select count(*) into n from public.businesses where phone = new.phone;
    if n >= 3 then raise exception 'This phone number already has the maximum number of listings.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists businesses_rate on businesses;
drop trigger if exists reviews_rate on reviews;
drop trigger if exists reports_rate on reports;
create trigger businesses_rate before insert on businesses for each row execute function limit_submissions(60);
create trigger reviews_rate    before insert on reviews    for each row execute function limit_submissions(150);
create trigger reports_rate    before insert on reports    for each row execute function limit_submissions(60);

-- 5) Fast public view with rating summary (the website reads this, 12 rows at a time)
create index if not exists reviews_business_idx on reviews (business_id);
create index if not exists businesses_created_idx on businesses (created_at desc);
create or replace view directory with (security_invoker = true) as
select b.id, b.name, b.category, b.city, b.area, b.phone, b.whatsapp, b.description, b.skills, b.price, b.created_at,
  coalesce((select avg(r.rating) from reviews r where r.business_id = b.id), 0)::numeric(3,2) as avg_rating,
  (select count(*) from reviews r where r.business_id = b.id)::int as review_count,
  lower(concat_ws(' ', b.name, b.category, b.city, b.area, b.description, array_to_string(b.skills, ' '))) as search_text
from businesses b
where not b.hidden;
grant select on directory to anon, authenticated;
