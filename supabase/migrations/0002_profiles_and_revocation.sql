-- Migration: profiles table, admin role, is_active soft-delete, and revocation.
-- All tables live in `public`; isolation is RLS-enforced (auth.uid() = user_id).
-- Run this SQL in the Supabase Dashboard SQL Editor.
-- Do NOT run destructive commands; this only adds a new table and functions.

-- -------------------------------------------------------------------
-- 1. profiles table
-- -------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'user' check (role in ('user', 'admin')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Users can read their own profile only.
create policy profiles_select_own on public.profiles
  for select using (auth.uid() = id);

-- Users can update their own profile, but the BEFORE UPDATE trigger below
-- guards changes to role / is_active so no authenticated user can self-escalate
-- or deactivate themselves / others.
create policy profiles_update_own on public.profiles
  for update using (auth.uid() = id)
  with check (auth.uid() = id);

-- -------------------------------------------------------------------
-- 2. Auto-update updated_at on profiles
-- -------------------------------------------------------------------
create or replace function public.set_profiles_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_profiles_updated_at();

-- -------------------------------------------------------------------
-- 3. Guard: prevent non-admins from changing role or is_active
--    (BEFORE UPDATE trigger; no reliance on auth.jwt() ->> 'role',
--     which is 'authenticated', not 'admin'.)
-- -------------------------------------------------------------------
create or replace function public.profiles_update_guard()
returns trigger language plpgsql as $$
begin
  -- If role or is_active is changing, the caller must be an active admin.
  if (new.role is distinct from old.role) or (new.is_active is distinct from old.is_active) then
    if not exists (
      select 1 from public.profiles
      where id = auth.uid()
        and role = 'admin'
        and is_active = true
    ) then
      raise exception 'Only active admins can modify role or is_active';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_update_guard_trigger
  before update on public.profiles
  for each row
  execute function public.profiles_update_guard();

-- -------------------------------------------------------------------
-- 4. Helper: ensure a profile row exists for a user (call from signUp).
--    Supabase does not support triggers directly on auth.users, so this
--    function is invoked from the client after successful signup, and a
--    one-time backfill can be run in the Dashboard for existing users.
-- -------------------------------------------------------------------
create or replace function public.ensure_profile_for_user(p_user_id uuid)
returns void language sql security definer as $$
  insert into public.profiles (id, role, is_active)
  values (p_user_id, 'user', true)
  on conflict (id) do nothing;
$$;

-- -------------------------------------------------------------------
-- 5. RPC: activate / deactivate a user (admin only, SECURITY DEFINER).
--    Explicit caller check: only an active admin may call this.
-- -------------------------------------------------------------------
create or replace function public.set_user_active(p_user_id uuid, p_is_active boolean)
returns void language plpgsql security definer as $$
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and is_active = true
  ) then
    raise exception 'Only active admins can activate or deactivate users';
  end if;

  update public.profiles
  set is_active = p_is_active, updated_at = now()
  where id = p_user_id;
end;
$$;

-- Restrict execution: only service_role and authenticated users can call.
-- The BEFORE UPDATE trigger inside set_user_active verifies the caller is
-- an active admin before allowing any change.
revoke execute on function public.set_user_active(uuid, boolean) from public, anon;
grant execute on function public.set_user_active(uuid, boolean) to authenticated;

-- -------------------------------------------------------------------
-- 6. RPC: delete my own account (guarded SECURITY DEFINER, scoped to auth.uid()).
--    Documented here for Dashboard execution; not auto-applied.
-- -------------------------------------------------------------------
-- CREATE OR REPLACE FUNCTION public.delete_my_account()
-- RETURNS void
-- LANGUAGE plpgsql
-- SECURITY DEFINER
-- AS $$
-- BEGIN
--   -- Only the authenticated user themselves can delete their own account.
--   delete from auth.users where id = auth.uid();
-- END;
-- $$;
-- REVOKE EXECUTE ON FUNCTION public.delete_my_account() FROM public, anon;

-- -------------------------------------------------------------------
-- Table Editor step (Supabase Dashboard):
--   1. After running this migration, insert a profile row for yourself:
--        insert into public.profiles (id, role, is_active)
--        values (auth.uid(), 'admin', true)
--        on conflict (id) do update set role = 'admin', is_active = true;
--   2. Verify: select id, role, is_active from public.profiles where id = auth.uid();
-- -------------------------------------------------------------------
