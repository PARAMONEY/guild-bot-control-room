create type public.app_role as enum ('admin');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "Users read their own roles" on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

-- The first account ever created becomes the dashboard owner.
create or replace function public.assign_first_owner()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(74210931);
  if not exists (select 1 from public.user_roles where role = 'admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  end if;
  return new;
end;
$$;
revoke execute on function public.assign_first_owner() from public, anon, authenticated;
create trigger on_auth_user_created_assign_owner
  after insert on auth.users
  for each row execute function public.assign_first_owner();

create table public.bot_connections (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  token_hint text not null,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  last_sync_at timestamptz
);
grant select, insert, delete on public.bot_connections to authenticated;
grant all on public.bot_connections to service_role;
alter table public.bot_connections enable row level security;
create policy "Owners read connections" on public.bot_connections
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Owners create connections" on public.bot_connections
  for insert to authenticated with check ((select public.has_role((select auth.uid()), 'admin')) and created_by = (select auth.uid()));
create policy "Owners delete connections" on public.bot_connections
  for delete to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

create table public.server_snapshots (
  guild_id text primary key,
  bot jsonb not null default '{}'::jsonb,
  guild jsonb not null default '{}'::jsonb,
  commands jsonb not null default '[]'::jsonb,
  leaderboard jsonb not null default '[]'::jsonb,
  cases jsonb not null default '[]'::jsonb,
  tickets jsonb not null default '[]'::jsonb,
  giveaways jsonb not null default '[]'::jsonb,
  suggestions jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default now()
);
grant select on public.server_snapshots to authenticated;
grant all on public.server_snapshots to service_role;
alter table public.server_snapshots enable row level security;
create policy "Owners read snapshots" on public.server_snapshots
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

create table public.command_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  guild_id text not null,
  user_id text not null,
  username text not null default '',
  avatar_url text,
  command text not null,
  occurred_at timestamptz not null default now()
);
create index command_events_guild_time_idx on public.command_events (guild_id, occurred_at desc);
grant select on public.command_events to authenticated;
grant all on public.command_events to service_role;
alter table public.command_events enable row level security;
create policy "Owners read command events" on public.command_events
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));