begin;
set local search_path = public;

create schema if not exists private;
create table private.planner_accounts (
  slot smallint primary key check (slot in (1,2)),
  email text unique not null check (email=lower(trim(email)) and email <> '')
);
alter table private.planner_accounts enable row level security;
revoke all on private.planner_accounts from public, anon, authenticated;

-- Only the trusted OAuth provider and confirmed auth email identify a member.
create function public.planner_uid() returns uuid language sql stable security definer set search_path='' as $$
  select u.id from auth.users u join private.planner_accounts a on a.email=lower(u.email)
  where u.id=auth.uid() and u.email_confirmed_at is not null
    and u.raw_app_meta_data->>'provider'='google'
$$;
revoke execute on function public.planner_uid() from public,anon;
grant execute on function public.planner_uid() to authenticated;

create function private.check_planner_account() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.raw_app_meta_data->>'provider' is distinct from 'google'
     or not exists(select from private.planner_accounts where email=lower(new.email)) then
    raise exception 'Account unavailable';
  end if;
  return new;
end $$;
revoke execute on function private.check_planner_account() from public,anon,authenticated;
create trigger check_planner_account before insert or update of email on auth.users
  for each row execute function private.check_planner_account();

-- Deny new sessions for pre-existing or removed accounts as well.
create function private.check_planner_session() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from auth.users u join private.planner_accounts a on a.email=lower(u.email)
    where u.id=new.user_id and u.email_confirmed_at is not null and u.raw_app_meta_data->>'provider'='google')
  then raise exception 'Account unavailable'; end if;
  return new;
end $$;
revoke execute on function private.check_planner_session() from public,anon,authenticated;
create trigger check_planner_session before insert on auth.sessions
  for each row execute function private.check_planner_session();

-- 1. User profiles (synced from Google OAuth via trigger)
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

-- 2. Plans (Trips & Dates)
create table plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  vibe text not null check (vibe in ('travel', 'date')) default 'travel',
  start_date date not null,
  destination_name text,              -- e.g. "Trạm Tấu, Yên Bái"
  center_lat double precision,        -- Anchor coordinates for map & AI geo-validation
  center_lng double precision,
  share_view_token text unique not null default replace(gen_random_uuid()::text,'-',''),
  share_edit_token text unique not null default replace(gen_random_uuid()::text,'-',''),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Plan Collaborators (joined via invite-by-link)
create table plan_members (
  plan_id uuid not null references plans(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role text not null check (role in ('editor', 'viewer')) default 'editor',
  joined_at timestamptz not null default now(),
  primary key (plan_id, user_id)
);

-- 4. Activities (Timeline Stops)
create table activities (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  start_time text not null,           -- Local ISO 'YYYY-MM-DDTHH:MM' (preserves timezone-agnostic wall time)
  end_time text not null,             -- Local ISO 'YYYY-MM-DDTHH:MM' (supports cross-midnight)
  category text not null check (category in ('food', 'sightseeing', 'activity', 'transport', 'relax')),
  budget integer not null default 0 check (budget >= 0),
  location_name text not null default '',
  address text not null default '',
  lat double precision,
  lng double precision,
  place_verified boolean not null default false,
  source_url text not null default '', -- Verification/review link or Google Maps URL
  booking_url text not null default '',
  reservation_code text not null default '',
  notes text not null default '',
  travel_mode text not null default 'driving' check (travel_mode in ('driving', 'walking', 'motorbike')),
  travel_minutes_from_prev integer,
  travel_distance_km numeric(6,2),
  sort_order integer not null default 0,
  updated_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id,plan_id),
  check (lat between -90 and 90 and lng between -180 and 180),
  check ((lat is null) = (lng is null)),
  check (source_url = '' or source_url ~ '^https?://'),
  check (booking_url = '' or booking_url ~ '^https?://'),
  constraint valid_time_range check (start_time < end_time and
    start_time = to_char(start_time::timestamp,'YYYY-MM-DD"T"HH24:MI') and
    end_time = to_char(end_time::timestamp,'YYYY-MM-DD"T"HH24:MI'))
);

-- 5. Shared Checklist / Packing List
create table checklist_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans(id) on delete cascade,
  section text not null default 'Đồ cần mang', -- e.g., 'Đồ cần mang' | 'Cần đặt trước'
  label text not null check (char_length(label) between 1 and 200),
  is_checked boolean not null default false,
  assigned_to uuid references profiles(id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 6. Post-Trip Photo Memories (Phase 3)
create table activity_photos (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references activities(id) on delete cascade,
  plan_id uuid not null references plans(id) on delete cascade,
  uploaded_by uuid not null references profiles(id),
  storage_path text not null unique,
  foreign key (activity_id,plan_id) references activities(id,plan_id) on delete cascade,
  check (storage_path like plan_id::text || '/' || activity_id::text || '/%'),
  caption text not null default '',
  created_at timestamptz not null default now()
);

create table ai_rate_limits (
  user_id uuid not null references profiles(id) on delete cascade,
  action_type text not null check(action_type in ('generate','refine','swap')),
  created_at timestamptz not null default now()
);
create index idx_plans_owner on plans(owner_id, updated_at desc);
create index idx_plan_members_user on plan_members(user_id);
create index idx_activities_plan_time on activities(plan_id,start_time,sort_order);
create index idx_checklist_plan on checklist_items(plan_id,sort_order);
create index idx_ai_rate_limits_lookup on ai_rate_limits(user_id,action_type,created_at desc);

create function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into profiles(id,email,display_name,avatar_url)
  values(new.id,coalesce(new.email,''),new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'avatar_url')
  on conflict(id) do update set email=excluded.email,display_name=excluded.display_name,avatar_url=excluded.avatar_url;
  return new;
end $$;
create trigger sync_profile after insert on auth.users for each row execute function handle_new_user();
insert into profiles(id,email,display_name,avatar_url)
select id,coalesce(email,''),raw_user_meta_data->>'full_name',raw_user_meta_data->>'avatar_url' from auth.users
on conflict do nothing;

create function is_plan_owner(p_plan_id uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select from plans where id=p_plan_id and owner_id=public.planner_uid())
$$;
create function is_plan_editor(p_plan_id uuid) returns boolean language sql stable security definer set search_path=public as $$
  select is_plan_owner(p_plan_id) or exists(select from plan_members where plan_id=p_plan_id and user_id=public.planner_uid() and role='editor')
$$;
create function is_plan_member(p_plan_id uuid) returns boolean language sql stable security definer set search_path=public as $$
  select is_plan_owner(p_plan_id) or exists(select from plan_members where plan_id=p_plan_id and user_id=public.planner_uid())
$$;
create function touch_updated_at() returns trigger language plpgsql set search_path=public as $$
begin
  new.updated_at = clock_timestamp();
  if tg_table_name='plans' then
    if new.owner_id<>old.owner_id or new.id<>old.id then raise exception 'immutable identity'; end if;
    if not is_plan_owner(old.id) and (new.is_archived,new.share_edit_token,new.share_view_token)
        is distinct from (old.is_archived,old.share_edit_token,old.share_view_token) then raise exception 'owner only'; end if;
  else
    if new.plan_id<>old.plan_id or new.id<>old.id then raise exception 'immutable identity'; end if;
    new.updated_by=public.planner_uid();
  end if;
  return new;
end $$;
create trigger plan_timestamp before update on plans for each row execute function touch_updated_at();
create trigger activity_timestamp before update on activities for each row execute function touch_updated_at();

alter table profiles enable row level security;
alter table plans enable row level security;
alter table plan_members enable row level security;
alter table activities enable row level security;
alter table checklist_items enable row level security;
alter table activity_photos enable row level security;
alter table ai_rate_limits enable row level security;
revoke all on profiles,plans,plan_members,activities,checklist_items,activity_photos,ai_rate_limits from anon,authenticated;
grant select(id,display_name,avatar_url,created_at),update(display_name,avatar_url) on profiles to authenticated;
grant select(id,owner_id,title,vibe,start_date,destination_name,center_lat,center_lng,is_archived,created_at,updated_at),
  insert(owner_id,title,vibe,start_date,destination_name,center_lat,center_lng),
  update(title,vibe,start_date,destination_name,center_lat,center_lng,is_archived), delete on plans to authenticated;
grant select,delete on plan_members to authenticated;
grant select,insert,update,delete on activities,checklist_items,activity_photos to authenticated;
grant select,insert on ai_rate_limits to authenticated;
create policy profile_read on profiles for select to authenticated using (
 id=public.planner_uid() or exists(select from plans p where p.owner_id=profiles.id)
 or exists(select from plan_members m where m.user_id=profiles.id));
create policy profile_write on profiles for update to authenticated using(id=public.planner_uid()) with check(id=public.planner_uid());
create policy plan_read on plans for select to authenticated using(owner_id=public.planner_uid() or is_plan_member(id));
create policy plan_add on plans for insert to authenticated with check(owner_id=public.planner_uid());
create policy plan_modify on plans for update to authenticated using(is_plan_editor(id)) with check(is_plan_editor(id));
create policy plan_remove on plans for delete to authenticated using(owner_id=public.planner_uid());
create policy members_read on plan_members for select to authenticated using(is_plan_member(plan_id));
create policy members_remove on plan_members for delete to authenticated using(is_plan_owner(plan_id) or user_id=public.planner_uid());
create policy members_read on activities for select to authenticated using(is_plan_member(plan_id));
create policy editors_write on activities for all to authenticated using(is_plan_editor(plan_id))
  with check(is_plan_editor(plan_id));
create policy members_read on checklist_items for select to authenticated using(is_plan_member(plan_id));
create policy editors_write on checklist_items for all to authenticated using(is_plan_editor(plan_id))
  with check(is_plan_editor(plan_id));
create policy members_read on activity_photos for select to authenticated using(is_plan_member(plan_id));
create policy editors_write on activity_photos for all to authenticated using(is_plan_editor(plan_id))
  with check(is_plan_editor(plan_id) and uploaded_by=public.planner_uid());
create policy own_usage on ai_rate_limits for select to authenticated using(user_id=public.planner_uid());
create policy add_usage on ai_rate_limits for insert to authenticated with check(user_id=public.planner_uid() and created_at=now());

create function join_plan_by_invite_token(p_token text) returns uuid language plpgsql security definer set search_path=public as $$
declare pid uuid;
begin
  if public.planner_uid() is null then raise exception 'login required'; end if;
  select id into strict pid from plans where share_edit_token=p_token for share;
  if not is_plan_owner(pid) then
    insert into plan_members(plan_id,user_id) values(pid,public.planner_uid())
    on conflict(plan_id,user_id) do update set role='editor';
  end if;
  return pid;
end $$;
create function rotate_plan_tokens(p_plan_id uuid,p_which text) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if not is_plan_owner(p_plan_id) or p_which not in ('read','view','edit','both') then raise exception 'owner only'; end if;
  if p_which <> 'read' then
    update plans set
      share_view_token=case when p_which in ('view','both') then replace(gen_random_uuid()::text,'-','') else share_view_token end,
      share_edit_token=case when p_which in ('edit','both') then replace(gen_random_uuid()::text,'-','') else share_edit_token end
    where id=p_plan_id;
  end if;
  return (select jsonb_build_object('view',share_view_token,'edit',share_edit_token) from plans where id=p_plan_id);
end $$;

create function get_public_plan_by_view_token(p_token text) returns jsonb language sql stable security definer set search_path=public as $$
 select jsonb_build_object(
 'plan',jsonb_build_object('id',id,'title',title,'vibe',vibe,'start_date',start_date,'destination_name',destination_name,'center_lat',center_lat,'center_lng',center_lng),
 'activities',coalesce((select jsonb_agg(to_jsonb(a) order by a.sort_order) from (
   select id,title,start_time,end_time,category,budget,location_name,address,lat,lng,place_verified,source_url,booking_url,
     notes,travel_mode,travel_minutes_from_prev,travel_distance_km,sort_order from activities where plan_id=p.id) a),'[]'),
 'checklist_items',coalesce((select jsonb_agg(to_jsonb(i) order by i.sort_order) from (
   select id,section,label,is_checked,sort_order from checklist_items where plan_id=p.id) i),'[]'))
 from plans p where public.planner_uid() is not null and share_view_token=p_token
$$;

create function clone_public_plan(p_view_token text default null,p_plan_id uuid default null) returns uuid
language plpgsql security definer set search_path=public as $$
declare source plans; pid uuid;
begin
 if public.planner_uid() is null then raise exception 'login required'; end if;
 select * into strict source from plans where
    (p_plan_id is null and share_view_token=p_view_token) or (id=p_plan_id and is_plan_member(id)) for share;
 insert into plans(owner_id,title,vibe,start_date,destination_name,center_lat,center_lng)
 values(public.planner_uid(),source.title,source.vibe,source.start_date,source.destination_name,source.center_lat,source.center_lng) returning id into pid;
 insert into activities(plan_id,title,start_time,end_time,category,budget,location_name,address,lat,lng,place_verified,
    source_url,booking_url,reservation_code,notes,travel_mode,travel_minutes_from_prev,travel_distance_km,sort_order)
 select pid,title,start_time,end_time,category,budget,location_name,address,lat,lng,place_verified,
    source_url,booking_url,case when p_plan_id is null then '' else reservation_code end,notes,travel_mode,travel_minutes_from_prev,travel_distance_km,sort_order
 from activities where plan_id=source.id;
 insert into checklist_items(plan_id,section,label,is_checked,sort_order)
 select pid,section,label,is_checked,sort_order from checklist_items where plan_id=source.id;
 return pid;
end $$;

-- Mutations from a preview or drag are atomic. Reject stale versions before updating any rows.
create function save_stops(p_plan_id uuid, p_versions jsonb, p_rows jsonb, p_title text default null, p_destination text default null,
 p_lat float8 default null,p_lng float8 default null)
returns void language plpgsql set search_path=public as $$
declare item activities; current_versions jsonb;
begin
 if not is_plan_editor(p_plan_id) then raise exception 'editor required'; end if;
 perform id from plans where id=p_plan_id for update;
 select coalesce(jsonb_object_agg(id,updated_at),'{}') into current_versions from activities where plan_id=p_plan_id;
 if current_versions is distinct from p_versions then raise exception 'stale plan'; end if;
 delete from activities where plan_id=p_plan_id and id not in (select (value->>'id')::uuid from jsonb_array_elements(p_rows));
 for item in select * from jsonb_populate_recordset(null::activities,p_rows) loop
   if current_versions ? item.id::text then
     update activities a set title=item.title,start_time=item.start_time,end_time=item.end_time,category=item.category,
      budget=item.budget,location_name=item.location_name,address=item.address,lat=item.lat,lng=item.lng,
      place_verified=item.place_verified,source_url=item.source_url,booking_url=item.booking_url,reservation_code=item.reservation_code,
      notes=item.notes,travel_mode=item.travel_mode,travel_minutes_from_prev=item.travel_minutes_from_prev,
      travel_distance_km=item.travel_distance_km,sort_order=item.sort_order
      where id=item.id and plan_id=p_plan_id and
      (to_jsonb(a)-array['updated_by','updated_at','created_at','plan_id']) is distinct from
      (to_jsonb(item)-array['updated_by','updated_at','created_at','plan_id']);
   else
     item.plan_id=p_plan_id;
     item.updated_by=public.planner_uid();
     item.created_at=now();
     item.updated_at=now();
     insert into activities select item.*;
   end if;
 end loop;
 update plans set title=coalesce(p_title,title),destination_name=coalesce(p_destination,destination_name),
 center_lat=case when p_destination is null then center_lat else p_lat end,
 center_lng=case when p_destination is null then center_lng else p_lng end where id=p_plan_id;
end $$;

create function import_plan(p_title text,p_vibe text,p_start date,p_rows jsonb) returns uuid language plpgsql security definer set search_path=public as $$
declare pid uuid;
begin
 if public.planner_uid() is null then raise exception 'login required'; end if;
 insert into plans(owner_id,title,vibe,start_date) values(public.planner_uid(),p_title,p_vibe,p_start) returning id into pid;
 perform save_stops(pid,'{}',p_rows);
 return pid;
end $$;

create function consume_ai_quota(p_action text) returns boolean language plpgsql security definer set search_path=public as $$
declare generating boolean = p_action='generate';
begin
 if public.planner_uid() is null then raise exception 'login required'; end if;
 perform pg_advisory_xact_lock(hashtext(public.planner_uid()::text));
 delete from ai_rate_limits where user_id=public.planner_uid() and created_at<=now()-interval '1 hour';
 if (select count(*) from ai_rate_limits where user_id=public.planner_uid() and (action_type='generate')=generating)
   >= (case when generating then 10 else 30 end) then return false; end if;
 insert into ai_rate_limits(user_id,action_type) values(public.planner_uid(),p_action);
 return true;
end $$;
do $$
declare fn regprocedure;
begin
 for fn in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in
 ('is_plan_member','is_plan_editor','is_plan_owner','join_plan_by_invite_token','get_public_plan_by_view_token',
 'clone_public_plan','rotate_plan_tokens','save_stops','import_plan','consume_ai_quota','handle_new_user','touch_updated_at') loop
 execute format('revoke execute on function %s from public,anon',fn);
 execute format('grant execute on function %s to authenticated',fn);
 end loop;
end $$;

alter publication supabase_realtime add table public.plans,public.activities,public.checklist_items;
create policy plan_presence_read on realtime.messages for select to authenticated
 using(extension='presence' and exists(select from public.plans where 'presence:plan:'||id::text=realtime.topic()));
create policy plan_presence_write on realtime.messages for insert to authenticated
 with check(extension='presence' and exists(select from public.plans where 'presence:plan:'||id::text=realtime.topic()));
commit;
