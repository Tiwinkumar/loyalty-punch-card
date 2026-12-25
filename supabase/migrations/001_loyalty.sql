-- Loyalty punch card: tables live in the private "app" schema, which the web API
-- does not expose. The website can only call the functions in "public" below.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema app;
revoke all on schema app from public;

create table app.shops(
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (length(name) between 1 and 60),
  tag text not null default '',
  cats text[] not null default '{Menu}',
  goal int not null default 9 check (goal between 3 and 14),
  gift text not null check (length(gift) between 1 and 40),
  daily_limit int not null default 2 check (daily_limit between 1 and 10),
  tz text not null default 'Asia/Kolkata'
);
create table app.items(
  id uuid primary key default gen_random_uuid(),
  shop_id text not null references app.shops on delete cascade,
  name text not null check (length(name) between 1 and 40),
  descr text not null default '' check (length(descr) <= 160),
  price int not null check (price between 1 and 99999),
  cat int not null default 0 check (cat >= 0),
  veg boolean not null default true,
  sold_out boolean not null default false,
  sort bigint generated always as identity
);
create index on app.items(shop_id, cat, sort);
create table app.members(
  user_id uuid not null references auth.users on delete cascade,
  shop_id text not null references app.shops on delete cascade,
  role text not null check (role in ('owner','staff')),
  name text not null check (length(name) between 1 and 30),
  primary key (user_id, shop_id)
);
create table app.customers(
  id uuid primary key default gen_random_uuid(),
  shop_id text not null references app.shops on delete cascade,
  name text not null check (length(name) between 1 and 30),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  pin_hash text,
  pin_fails int not null default 0,
  locked_until timestamptz,
  qr uuid not null unique default gen_random_uuid(),
  punches int not null default 0 check (punches >= 0),
  consent_at timestamptz not null default now(),
  unique (shop_id, phone)
);
-- One row per phone that has a card open. Only a hash of the key is kept.
create table app.sessions(
  key_hash bytea primary key,
  customer_id uuid not null references app.customers on delete cascade,
  created_at timestamptz not null default now()
);
create index on app.sessions(customer_id);
create table app.events(
  id bigint generated always as identity primary key,
  shop_id text not null references app.shops on delete cascade,
  customer_id uuid not null references app.customers on delete cascade,
  kind text not null check (kind in ('punch','free')),
  used int not null default 0,
  at timestamptz not null default clock_timestamp(),
  by_user uuid references auth.users on delete set null,
  void_at timestamptz,
  void_by uuid references auth.users on delete set null
);
create index on app.events(customer_id, id desc);
create index on app.events(shop_id, id desc);

alter table app.shops enable row level security;
alter table app.items enable row level security;
alter table app.members enable row level security;
alter table app.customers enable row level security;
alter table app.sessions enable row level security;
alter table app.events enable row level security;

-- Helpers ------------------------------------------------------------------
create function app.role_in(p_shop text) returns text language sql stable security definer set search_path='' as
$$ select role from app.members where shop_id=p_shop and user_id=auth.uid() $$;

create function app.need(p_shop text, p_owner boolean) returns void language plpgsql stable security definer set search_path='' as $$
declare r text := app.role_in(p_shop);
begin
  if r is null or (p_owner and r <> 'owner') then
    raise exception 'Not allowed' using errcode='42501';
  end if;
end $$;

create function app.is_today(p_at timestamptz, p_tz text) returns boolean language sql stable set search_path='' as
$$ select (p_at at time zone p_tz)::date = (now() at time zone p_tz)::date $$;

create function app.new_key(p_customer uuid) returns text language plpgsql security definer set search_path='' as $$
declare k text := encode(extensions.gen_random_bytes(32),'hex');
begin
  insert into app.sessions(key_hash,customer_id) values (sha256(convert_to(k,'UTF8')),p_customer);
  return k;
end $$;

-- What staff see about one customer: never the full number.
create function app.staff_view(p_customer uuid) returns json language sql stable security definer set search_path='' as $$
  select json_build_object('id',c.id,'name',c.name,'last4',right(c.phone,4),'punches',c.punches,
    'today',(select count(*) from app.events e where e.customer_id=c.id and e.kind='punch' and e.void_at is null and app.is_today(e.at,s.tz)),
    'can_undo',coalesce((select app.is_today(e.at,s.tz) from app.events e where e.customer_id=c.id and e.void_at is null order by e.id desc limit 1),false))
  from app.customers c join app.shops s on s.id=c.shop_id where c.id=p_customer
$$;

-- Anyone ---------------------------------------------------------------------
create function public.get_shop(p_shop text) returns json language sql stable security definer set search_path='' as $$
  select json_build_object('id',s.id,'name',s.name,'tag',s.tag,'cats',s.cats,'goal',s.goal,'gift',s.gift,'daily_limit',s.daily_limit,
    'items',coalesce((select json_agg(json_build_object('id',i.id,'name',i.name,'descr',i.descr,'price',i.price,'cat',i.cat,'veg',i.veg,'sold_out',i.sold_out) order by i.cat,i.sort)
      from app.items i where i.shop_id=s.id),'[]'::json))
  from app.shops s where s.id=p_shop
$$;

-- Expected problems come back as {"error": ...} so that the wrong-PIN count is saved.
create function public.join_card(p_shop text,p_name text,p_phone text,p_pin text) returns json language plpgsql security definer set search_path='' as $$
declare c app.customers; n text := btrim(coalesce(p_name,''));
begin
  if not exists(select 1 from app.shops where id=p_shop) then return json_build_object('error','Shop not found'); end if;
  if length(n) not between 1 and 30 then return json_build_object('error','Enter your name'); end if;
  if coalesce(p_phone,'') !~ '^[6-9][0-9]{9}$' then return json_build_object('error','Enter a valid 10 digit mobile number'); end if;
  if coalesce(p_pin,'') !~ '^[0-9]{4}$' then return json_build_object('error','Choose a 4 digit PIN'); end if;
  insert into app.customers(shop_id,name,phone,pin_hash) values (p_shop,n,p_phone,extensions.crypt(p_pin,extensions.gen_salt('bf',8)))
    on conflict (shop_id,phone) do nothing returning * into c;
  if c.id is null then
    -- A card whose PIN the shop has reset takes the new PIN.
    update app.customers set pin_hash=extensions.crypt(p_pin,extensions.gen_salt('bf',8)),pin_fails=0,locked_until=null
      where shop_id=p_shop and phone=p_phone and pin_hash is null returning * into c;
    if c.id is null then return json_build_object('error','This number already has a card. Open it with your PIN.','exists',true); end if;
  end if;
  return json_build_object('key',app.new_key(c.id));
end $$;

create function public.open_card(p_shop text,p_phone text,p_pin text) returns json language plpgsql security definer set search_path='' as $$
declare c app.customers;
begin
  select * into c from app.customers where shop_id=p_shop and phone=p_phone for update;
  if c.id is null then return json_build_object('error','Mobile number or PIN is wrong'); end if;
  if c.pin_hash is null then return json_build_object('error','Your PIN was reset. Join again with the same number to choose a new one; your punches are safe.','reset',true); end if;
  if c.locked_until > now() then return json_build_object('error','Too many wrong tries. Wait 15 minutes, or ask staff to reset your PIN.'); end if;
  if c.pin_hash <> extensions.crypt(coalesce(p_pin,''),c.pin_hash) then
    update app.customers set pin_fails=case when pin_fails>=4 then 0 else pin_fails+1 end,
      locked_until=case when pin_fails>=4 then now()+interval '15 minutes' end where id=c.id;
    return json_build_object('error','Mobile number or PIN is wrong');
  end if;
  update app.customers set pin_fails=0,locked_until=null where id=c.id;
  return json_build_object('key',app.new_key(c.id));
end $$;

create function public.my_card(p_key text) returns json language sql stable security definer set search_path='' as $$
  select json_build_object('shop',c.shop_id,'name',c.name,'phone',c.phone,'punches',c.punches,'qr',c.qr,
    'visits',coalesce((select json_agg(v) from (select e.kind,e.at from app.events e where e.customer_id=c.id and e.void_at is null order by e.id desc limit 6) v),'[]'::json))
  from app.sessions s join app.customers c on c.id=s.customer_id where s.key_hash=sha256(convert_to(p_key,'UTF8'))
$$;

create function public.close_card(p_key text) returns void language sql security definer set search_path='' as
$$ delete from app.sessions where key_hash=sha256(convert_to(p_key,'UTF8')) $$;

-- Signed-in staff and owners ---------------------------------------------------
create function public.my_role(p_shop text) returns json language sql stable security definer set search_path='' as
$$ select json_build_object('role',role,'name',name) from app.members where shop_id=p_shop and user_id=auth.uid() $$;

create function public.staff_find(p_shop text,p_phone text default null,p_qr uuid default null) returns json language plpgsql stable security definer set search_path='' as $$
begin
  perform app.need(p_shop,false);
  return (select app.staff_view(id) from app.customers where shop_id=p_shop and (qr=p_qr or (p_qr is null and phone=p_phone)));
end $$;

create function public.staff_recent(p_shop text) returns json language plpgsql stable security definer set search_path='' as $$
begin
  perform app.need(p_shop,false);
  return coalesce((select json_agg(app.staff_view(x.customer_id) order by x.m desc) from
    (select e.customer_id,max(e.id) m from app.events e join app.shops s on s.id=e.shop_id
     where e.shop_id=p_shop and app.is_today(e.at,s.tz) group by 1 order by 2 desc limit 5) x),'[]'::json);
end $$;

create function public.staff_act(p_customer uuid,p_action text) returns json language plpgsql security definer set search_path='' as $$
declare c app.customers; s app.shops; e app.events; n int;
begin
  -- The row lock makes two phones acting on one card take turns.
  select * into c from app.customers where id=p_customer for update;
  perform app.need(c.shop_id,false);
  select * into s from app.shops where id=c.shop_id;
  if p_action='punch' then
    if c.punches>=s.goal then return json_build_object('error','Card is full. Give the free reward first.'); end if;
    select count(*) into n from app.events where customer_id=c.id and kind='punch' and void_at is null and app.is_today(at,s.tz);
    if n>=s.daily_limit then return json_build_object('error','Daily limit reached for this customer'); end if;
    insert into app.events(shop_id,customer_id,kind,by_user) values (s.id,c.id,'punch',auth.uid());
    update app.customers set punches=punches+1 where id=c.id;
  elsif p_action='free' then
    if c.punches<s.goal then return json_build_object('error','Card is not full yet'); end if;
    insert into app.events(shop_id,customer_id,kind,used,by_user) values (s.id,c.id,'free',c.punches,auth.uid());
    update app.customers set punches=0 where id=c.id;
  elsif p_action='undo' then
    select * into e from app.events where customer_id=c.id and void_at is null order by id desc limit 1;
    if e.id is null or not app.is_today(e.at,s.tz) then return json_build_object('error','Nothing from today to undo'); end if;
    update app.events set void_at=now(),void_by=auth.uid() where id=e.id;
    update app.customers set punches=case when e.kind='free' then e.used else greatest(0,punches-1) end where id=c.id;
  elsif p_action='reset_pin' then
    update app.customers set pin_hash=null,pin_fails=0,locked_until=null where id=c.id;
    delete from app.sessions where customer_id=c.id;
  else raise exception 'Unknown action'; end if;
  return app.staff_view(c.id);
end $$;

-- Owners only --------------------------------------------------------------------
create function public.owner_dashboard(p_shop text) returns json language plpgsql stable security definer set search_path='' as $$
begin
  perform app.need(p_shop,true);
  return json_build_object(
    'members',(select count(*) from app.customers where shop_id=p_shop),
    'week',(select count(*) from app.events where shop_id=p_shop and kind='punch' and void_at is null and at>now()-interval '7 days'),
    'waiting',(select count(*) from app.customers c join app.shops s on s.id=c.shop_id where s.id=p_shop and c.punches>=s.goal),
    'given',(select count(*) from app.events where shop_id=p_shop and kind='free' and void_at is null),
    'team',(select json_agg(json_build_object('id',m.user_id,'name',m.name,'role',m.role,'email',u.email) order by m.role,m.name) from app.members m join auth.users u on u.id=m.user_id where m.shop_id=p_shop),
    'log',coalesce((select json_agg(l) from (select c.name,e.kind,e.at,e.void_at is not null as undone,m.name as staff
      from app.events e join app.customers c on c.id=e.customer_id left join app.members m on m.user_id=e.by_user and m.shop_id=e.shop_id
      where e.shop_id=p_shop order by e.id desc limit 15) l),'[]'::json));
end $$;

create function public.owner_save_item(p_shop text,p_id uuid,p_name text,p_descr text,p_price int,p_cat int,p_veg boolean,p_sold_out boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare r uuid;
begin
  perform app.need(p_shop,true);
  if p_cat not between 0 and (select cardinality(cats)-1 from app.shops where id=p_shop) then raise exception 'Unknown section'; end if;
  if p_id is null then
    insert into app.items(shop_id,name,descr,price,cat,veg,sold_out) values (p_shop,btrim(p_name),btrim(p_descr),p_price,p_cat,p_veg,p_sold_out) returning id into r;
  else
    update app.items set name=btrim(p_name),descr=btrim(p_descr),price=p_price,cat=p_cat,veg=p_veg,sold_out=p_sold_out where id=p_id and shop_id=p_shop returning id into r;
  end if;
  return r;
end $$;

create function public.owner_remove_item(p_shop text,p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin perform app.need(p_shop,true); delete from app.items where id=p_id and shop_id=p_shop; end $$;

create function public.owner_save_rule(p_shop text,p_goal int,p_gift text,p_daily int) returns void language plpgsql security definer set search_path='' as $$
begin perform app.need(p_shop,true); update app.shops set goal=p_goal,gift=btrim(p_gift),daily_limit=p_daily where id=p_shop; end $$;

create function public.owner_add_staff(p_shop text,p_email text,p_name text) returns json language plpgsql security definer set search_path='' as $$
declare u uuid;
begin
  perform app.need(p_shop,true);
  if length(btrim(coalesce(p_name,''))) not between 1 and 30 then return json_build_object('error','Enter a name'); end if;
  select id into u from auth.users where lower(email)=lower(btrim(p_email));
  if u is null then return json_build_object('error','No login exists for this username yet. Create it in Supabase first.'); end if;
  insert into app.members(user_id,shop_id,role,name) values (u,p_shop,'staff',btrim(p_name)) on conflict do nothing;
  if not found then return json_build_object('error','This person is already on the team'); end if;
  return json_build_object('ok',true);
end $$;

create function public.owner_remove_staff(p_shop text,p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin perform app.need(p_shop,true); delete from app.members where shop_id=p_shop and user_id=p_user and role='staff'; end $$;

-- Who may call what ----------------------------------------------------------------
revoke all on all functions in schema app from public;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure sig,p.proname n from pg_proc p where p.pronamespace='public'::regnamespace
    and p.proname in ('get_shop','join_card','open_card','my_card','close_card','my_role','staff_find','staff_recent','staff_act','owner_dashboard','owner_save_item','owner_remove_item','owner_save_rule','owner_add_staff','owner_remove_staff') loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    execute format('grant execute on function %s to authenticated',f.sig);
    if f.n in ('get_shop','join_card','open_card','my_card','close_card') then execute format('grant execute on function %s to anon',f.sig); end if;
  end loop;
end $$;
