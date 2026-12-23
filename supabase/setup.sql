-- Incident Reporting: database, access rules and photo storage.
-- Paste all of this into Supabase > SQL Editor and press Run, once, on a new project.

create table public.cities (
  name text primary key,
  active boolean not null default true
);
create table public.routes (
  id bigint generated always as identity primary key,
  city text not null references public.cities(name) on update cascade,
  code text not null, name text not null default '', active boolean not null default true,
  unique (city, code)
);
create table public.drivers (
  id bigint generated always as identity primary key,
  employee_id text not null unique check (employee_id ~ '^[A-Z]+-[0-9]+$'),
  name text not null, city text not null references public.cities(name) on update cascade,
  active boolean not null default true
);
create table public.vehicles (
  id bigint generated always as identity primary key,
  number text not null unique, city text not null references public.cities(name) on update cascade,
  active boolean not null default true
);
insert into public.cities(name) values ('Karachi'),('Hyderabad'),('Sukkur'),('Larkana'),('Mirpur Khas'),('Nawabshah');

-- One profile per login. New logins can see nothing until an admin switches them on.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '', full_name text not null default '',
  role text not null default 'viewer' check (role in ('admin','editor','supervisor','viewer')),
  city text references public.cities(name) on update cascade,
  active boolean not null default false
);
create function public.add_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, email) values (new.id, coalesce(new.email, ''));
  return new;
end $$;
create trigger add_profile after insert on auth.users for each row execute function public.add_profile();

create function public.my_role() returns text language sql stable security definer set search_path = '' as
$$ select role from public.profiles where id = auth.uid() and active $$;
create function public.my_city() returns text language sql stable security definer set search_path = '' as
$$ select city from public.profiles where id = auth.uid() and active $$;

create sequence public.incident_number;
create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  incident_date date not null, incident_time time not null,
  city text not null references public.cities(name) on update cascade,
  route_id bigint references public.routes(id),
  -- typed by hand; the drivers and vehicles lists only offer suggestions
  driver_name text not null check (length(trim(driver_name)) > 0), driver_code text not null default '',
  fc_name text not null default '', fc_code text not null default '',
  vehicle_no text not null check (length(trim(vehicle_no)) > 0),
  location text not null check (length(trim(location)) > 0),
  type text not null check (type in ('Collision','Scratch','Glass damage','Breakdown','Passenger incident','Other')),
  severity text not null check (severity in ('Minor','Moderate','Major','Critical')),
  injuries integer not null default 0 check (injuries >= 0),
  third_party text not null default '',
  police boolean not null default false, police_ref text not null default '',
  description text not null check (length(trim(description)) > 0), remarks text not null default '',
  estimated_cost numeric check (estimated_cost >= 0), actual_cost numeric check (actual_cost >= 0),
  recovery numeric check (recovery >= 0), penalty numeric check (penalty >= 0),
  driver_guilty text not null default 'Pending' check (driver_guilty in ('Pending','Yes','No')),
  root_cause text not null default '', action_taken text not null default '',
  status text not null default 'Reported' check (status in ('Reported','Verified','Investigation','Closed','Cancelled')),
  created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), closed_at timestamptz
);
create index on public.incidents (incident_date);

create table public.incident_history (
  id bigint generated always as identity primary key,
  incident_id uuid not null references public.incidents(id) on delete cascade,
  at timestamptz not null default now(), by_name text not null, changes jsonb not null
);
create table public.incident_photos (
  id bigint generated always as identity primary key,
  incident_id uuid not null references public.incidents(id) on delete cascade,
  kind text not null default 'incident' check (kind in ('incident','recovery')),
  path text not null unique, added_at timestamptz not null default now(),
  check (path like incident_id::text || '/%')
);

-- EVP 3767, evp3767 and EVP-3767 are all stored as EVP-3767
create function public.tidy_code(t text) returns text language sql immutable set search_path = '' as
$$ select regexp_replace(upper(trim(t)), '^([A-Z]+)[\s-]*([0-9]+)$', '\1-\2') $$;

-- Rules that hold whatever the website sends
create function public.check_incident() returns trigger language plpgsql security definer set search_path = '' as $$
declare r text := public.my_role();
begin
  if tg_op = 'INSERT' then
    new.id := gen_random_uuid();
    new.ref := 'SND-' || to_char(new.incident_date, 'YYYY') || '-' || lpad(nextval('public.incident_number')::text, 5, '0');
    new.created_by := auth.uid(); new.created_at := now(); new.status := 'Reported';
    if r = 'supervisor' then
      new.driver_guilty := 'Pending'; new.root_cause := ''; new.action_taken := '';
      new.penalty := null; new.actual_cost := null; new.recovery := null;
    end if;
  else
    new.id := old.id; new.ref := old.ref; new.created_by := old.created_by; new.created_at := old.created_at;
    if r = 'supervisor' and (new.status, new.driver_guilty, new.root_cause, new.action_taken, new.penalty, new.actual_cost, new.recovery)
       is distinct from (old.status, old.driver_guilty, old.root_cause, old.action_taken, old.penalty, old.actual_cost, old.recovery) then
      raise exception 'Supervisors cannot change the investigation or status';
    end if;
  end if;
  new.driver_code := public.tidy_code(new.driver_code); new.fc_code := public.tidy_code(new.fc_code); new.vehicle_no := public.tidy_code(new.vehicle_no);
  if new.incident_date > (now() at time zone 'Asia/Karachi')::date then raise exception 'The incident date is in the future'; end if;
  if new.status = 'Closed' and (new.actual_cost is null or new.driver_guilty = 'Pending' or trim(new.action_taken) = '') then
    raise exception 'To close, fill in the damage cost, driver guilty and action taken';
  end if;
  new.updated_at := clock_timestamp();
  new.closed_at := case when new.status <> 'Closed' then null when tg_op = 'UPDATE' and old.status = 'Closed' then old.closed_at else now() end;
  return new;
end $$;
create trigger check_incident before insert or update on public.incidents for each row execute function public.check_incident();

create function public.log_incident() returns trigger language plpgsql security definer set search_path = '' as $$
declare who text; diff jsonb;
begin
  select coalesce(nullif(full_name, ''), email) into who from public.profiles where id = auth.uid();
  if tg_op = 'INSERT' then diff := '{}'::jsonb;
  else
    select coalesce(jsonb_object_agg(n.key, jsonb_build_array(o.value, n.value)), '{}'::jsonb) into diff
    from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o using (key)
    where n.value is distinct from o.value and n.key not in ('updated_at','closed_at');
    if diff = '{}'::jsonb then return null; end if;
  end if;
  insert into public.incident_history(incident_id, by_name, changes) values (new.id, coalesce(who, 'Database admin'), diff);
  return null;
end $$;
create trigger log_incident after insert or update on public.incidents for each row execute function public.log_incident();

create function public.can_see(i public.incidents) returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce(public.my_role() in ('admin','editor','viewer') or (public.my_role() = 'supervisor' and (i.city = public.my_city() or i.created_by = auth.uid())), false) $$;
create function public.can_edit_incident(incident uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.incidents i where i.id = incident and (public.my_role() in ('admin','editor')
     or (public.my_role() = 'supervisor' and i.created_by = auth.uid() and i.status = 'Reported'))) $$;

-- Who can do what
alter table public.cities enable row level security;
alter table public.routes enable row level security;
alter table public.drivers enable row level security;
alter table public.vehicles enable row level security;
alter table public.profiles enable row level security;
alter table public.incidents enable row level security;
alter table public.incident_history enable row level security;
alter table public.incident_photos enable row level security;

create policy read on public.cities for select to authenticated using (public.my_role() is not null);
create policy manage on public.cities for all to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
create policy read on public.routes for select to authenticated using (public.my_role() in ('admin','editor','viewer') or city = public.my_city());
create policy manage on public.routes for all to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
create policy read on public.drivers for select to authenticated using (public.my_role() in ('admin','editor','viewer') or city = public.my_city());
create policy manage on public.drivers for all to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
create policy read on public.vehicles for select to authenticated using (public.my_role() in ('admin','editor','viewer') or city = public.my_city());
create policy manage on public.vehicles for all to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

create policy read on public.profiles for select to authenticated using (id = auth.uid() or public.my_role() = 'admin');
-- an admin cannot change their own row, so the last admin can never be locked out by accident
create policy manage on public.profiles for update to authenticated using (public.my_role() = 'admin' and id <> auth.uid()) with check (public.my_role() = 'admin');

create policy read on public.incidents for select to authenticated using (public.can_see(incidents));
create policy add on public.incidents for insert to authenticated with check (public.my_role() in ('admin','editor') or (public.my_role() = 'supervisor' and city = public.my_city()));
create policy edit on public.incidents for update to authenticated
  using (public.my_role() in ('admin','editor') or (public.my_role() = 'supervisor' and created_by = auth.uid() and status = 'Reported'))
  with check (public.my_role() in ('admin','editor') or (public.my_role() = 'supervisor' and city = public.my_city()));
create policy remove on public.incidents for delete to authenticated using (public.my_role() = 'admin');

create policy read on public.incident_history for select to authenticated using (exists (select 1 from public.incidents i where i.id = incident_id));
create policy read on public.incident_photos for select to authenticated using (exists (select 1 from public.incidents i where i.id = incident_id));
create policy add on public.incident_photos for insert to authenticated with check (public.can_edit_incident(incident_id) and (kind = 'incident' or public.my_role() in ('admin','editor')));

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.cities, public.routes, public.drivers, public.vehicles, public.incidents to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.incident_history to authenticated;
grant select, insert on public.incident_photos to authenticated;
revoke all on public.cities, public.routes, public.drivers, public.vehicles, public.incidents, public.profiles, public.incident_history, public.incident_photos from anon;

-- Private photo storage: JPEG only, 2 MB at most
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('incident-photos', 'incident-photos', false, 2097152, array['image/jpeg']);
create policy "see incident photos" on storage.objects for select to authenticated
  using (bucket_id = 'incident-photos' and exists (select 1 from public.incidents i where i.id::text = split_part(name, '/', 1)));
create policy "add incident photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'incident-photos' and exists (select 1 from public.incidents i where i.id::text = split_part(name, '/', 1) and public.can_edit_incident(i.id)));
