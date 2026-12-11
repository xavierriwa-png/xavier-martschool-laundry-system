create extension if not exists btree_gist;

create type public.user_role as enum ('student', 'admin');
create type public.machine_type as enum ('washer', 'dryer');
create type public.machine_status as enum ('available', 'in-use', 'reserved', 'offline');
create type public.booking_status as enum ('reserved', 'completed', 'cancelled');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  block text,
  role public.user_role not null default 'student',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_full_name_length check (char_length(full_name) between 2 and 80)
);

create table public.machines (
  id text primary key,
  name text not null,
  type public.machine_type not null,
  status public.machine_status not null default 'available',
  duration_minutes integer not null check (duration_minutes > 0),
  updated_at timestamptz not null default now()
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  machine_id text not null references public.machines(id),
  cycle text not null check (cycle in ('Regular', 'Quick', 'Delicate')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.booking_status not null default 'reserved',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_valid_interval check (ends_at > starts_at),
  constraint bookings_no_overlap
    exclude using gist (
      machine_id with =,
      tstzrange(starts_at, ends_at, '[)') with &&
    ) where (status = 'reserved')
);

create index bookings_user_id_idx on public.bookings(user_id, starts_at);
create index bookings_machine_status_idx on public.bookings(machine_id, status, starts_at);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, block)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'Laundry User'),
    nullif(trim(new.raw_user_meta_data ->> 'block'), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.prevent_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only administrators can change roles';
  end if;
  new.updated_at = now();
  return new;
end;
$$;

create trigger protect_profile_role
before update on public.profiles
for each row execute procedure public.prevent_role_change();

alter table public.profiles enable row level security;
alter table public.machines enable row level security;
alter table public.bookings enable row level security;

grant usage on schema public to authenticated;
grant select, update on public.profiles to authenticated;
grant select, update on public.machines to authenticated;
grant select, update, delete on public.bookings to authenticated;

create policy "Users can read their profile or admins can read all"
on public.profiles for select
to authenticated
using (id = auth.uid() or public.is_admin());

create policy "Users can update their profile"
on public.profiles for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy "Authenticated users can view machines"
on public.machines for select
to authenticated
using (true);

create policy "Admins can manage machines"
on public.machines for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "Users can view their bookings or admins can view all"
on public.bookings for select
to authenticated
using (user_id = auth.uid() or public.is_admin());

create policy "Admins can update bookings"
on public.bookings for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "Admins can delete bookings"
on public.bookings for delete
to authenticated
using (public.is_admin());

create or replace function public.reserve_machine(
  p_machine_id text,
  p_cycle text,
  p_starts_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_machine public.machines;
  v_duration integer;
  v_ends_at timestamptz;
  v_booking_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_cycle not in ('Regular', 'Quick', 'Delicate') then
    raise exception 'Invalid laundry cycle';
  end if;

  if p_starts_at <= now() then
    raise exception 'Reservations must be in the future';
  end if;

  select * into v_machine
  from public.machines
  where id = p_machine_id
  for update;

  if not found then
    raise exception 'Machine not found';
  end if;

  if v_machine.status <> 'available' then
    raise exception 'Machine is not available';
  end if;

  v_duration := case p_cycle
    when 'Quick' then 30
    when 'Delicate' then 60
    else v_machine.duration_minutes
  end;
  v_ends_at := p_starts_at + make_interval(mins => v_duration);

  insert into public.bookings (
    user_id,
    machine_id,
    cycle,
    starts_at,
    ends_at
  )
  values (
    v_user_id,
    p_machine_id,
    p_cycle,
    p_starts_at,
    v_ends_at
  )
  returning id into v_booking_id;

  update public.machines
  set status = 'reserved', updated_at = now()
  where id = p_machine_id;

  return v_booking_id;
end;
$$;

revoke all on function public.reserve_machine(text, text, timestamptz) from public;
grant execute on function public.reserve_machine(text, text, timestamptz) to authenticated;

create or replace function public.cancel_booking(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_booking public.bookings;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
    and user_id = v_user_id
    and status = 'reserved'
  for update;

  if not found then
    raise exception 'Booking not found or cannot be cancelled';
  end if;

  update public.bookings
  set status = 'cancelled', updated_at = now()
  where id = p_booking_id;

  update public.machines
  set status = 'available', updated_at = now()
  where id = v_booking.machine_id
    and not exists (
      select 1
      from public.bookings
      where machine_id = v_booking.machine_id
        and status = 'reserved'
        and ends_at > now()
    );
end;
$$;

revoke all on function public.cancel_booking(uuid) from public;
grant execute on function public.cancel_booking(uuid) to authenticated;

insert into public.machines (id, name, type, status, duration_minutes) values
  ('W-01', 'Washer 01', 'washer', 'available', 45),
  ('W-02', 'Washer 02', 'washer', 'in-use', 45),
  ('W-03', 'Washer 03', 'washer', 'available', 45),
  ('W-04', 'Washer 04', 'washer', 'reserved', 45),
  ('D-01', 'Dryer 01', 'dryer', 'available', 60),
  ('D-02', 'Dryer 02', 'dryer', 'in-use', 60),
  ('D-03', 'Dryer 03', 'dryer', 'available', 60),
  ('D-04', 'Dryer 04', 'dryer', 'available', 60);

-- After a user's first signup, promote that account explicitly:
-- update public.profiles set role = 'admin' where id = '<authenticated-user-uuid>';
