-- Who may look, who may change.
create or replace function public.can_view(_user_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id)
$$;
create or replace function public.can_edit(_user_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role in ('admin', 'editor'))
$$;
revoke execute on function public.can_view(uuid) from public, anon;
revoke execute on function public.can_edit(uuid) from public, anon;
grant execute on function public.can_view(uuid) to authenticated, service_role;
grant execute on function public.can_edit(uuid) to authenticated, service_role;

alter policy "Owners read snapshots" on public.server_snapshots using ((select public.can_view((select auth.uid()))));
alter policy "Owners read command events" on public.command_events using ((select public.can_view((select auth.uid()))));
alter policy "Owners read bot settings" on public.bot_settings using ((select public.can_view((select auth.uid()))));
alter policy "Owners read module settings" on public.module_settings using ((select public.can_view((select auth.uid()))));
alter policy "Owners read brand images" on public.brand_images using ((select public.can_view((select auth.uid()))));
alter policy "Owners read module defaults" on public.module_defaults using ((select public.can_view((select auth.uid()))));
alter policy "Owners read command catalog" on public.command_catalog using ((select public.can_view((select auth.uid()))));
alter policy "Owners read apply reports" on public.apply_reports using ((select public.can_view((select auth.uid()))));

alter policy "Owners update bot settings" on public.bot_settings
  using ((select public.can_edit((select auth.uid())))) with check ((select public.can_edit((select auth.uid()))));
alter policy "Owners add module settings" on public.module_settings with check ((select public.can_edit((select auth.uid()))));
alter policy "Owners change module settings" on public.module_settings
  using ((select public.can_edit((select auth.uid())))) with check ((select public.can_edit((select auth.uid()))));
alter policy "Owners reset module settings" on public.module_settings using ((select public.can_edit((select auth.uid()))));
alter policy "Owners add brand images" on public.brand_images with check ((select public.can_edit((select auth.uid()))));
alter policy "Owners change brand images" on public.brand_images
  using ((select public.can_edit((select auth.uid())))) with check ((select public.can_edit((select auth.uid()))));
alter policy "Owners remove brand images" on public.brand_images using ((select public.can_edit((select auth.uid()))));

-- People the owner has invited, by email.
create table public.team_invites (
  email text primary key check (email = lower(email) and length(email) between 3 and 320),
  role public.app_role not null check (role in ('editor', 'viewer')),
  invited_by uuid not null,
  created_at timestamptz not null default now()
);
grant select on public.team_invites to authenticated;
grant all on public.team_invites to service_role;
alter table public.team_invites enable row level security;
create policy "Owners read team invites" on public.team_invites
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

create or replace function public.grant_team_access(_email text, _role public.app_role)
returns void language plpgsql security definer set search_path = public
as $$
declare
  _clean text := lower(trim(_email));
  _user uuid;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Only the dashboard owner can do this'; end if;
  if _role not in ('editor', 'viewer') then raise exception 'Unknown access level'; end if;
  if _clean !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(_clean) > 320 then raise exception 'That is not an email address'; end if;
  select id into _user from auth.users where lower(email) = _clean and email_confirmed_at is not null limit 1;
  if _user is not null and public.has_role(_user, 'admin') then raise exception 'That person is already an owner'; end if;
  insert into public.team_invites (email, role, invited_by) values (_clean, _role, auth.uid())
    on conflict (email) do update set role = excluded.role;
  if _user is not null then
    delete from public.user_roles where user_id = _user;
    insert into public.user_roles (user_id, role) values (_user, _role);
  end if;
end;
$$;

create or replace function public.revoke_team_access(_email text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  _clean text := lower(trim(_email));
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Only the dashboard owner can do this'; end if;
  delete from public.team_invites where email = _clean;
  delete from public.user_roles r using auth.users u
    where r.user_id = u.id and lower(u.email) = _clean and r.role in ('editor', 'viewer');
end;
$$;

-- An invited person gets their access the first time they open the dashboard.
create or replace function public.claim_team_access()
returns void language plpgsql security definer set search_path = public
as $$
declare
  _email text;
  _role public.app_role;
begin
  if auth.uid() is null or public.can_view(auth.uid()) then return; end if;
  select lower(email) into _email from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if _email is null then return; end if;
  select role into _role from public.team_invites where email = _email;
  if _role is null then return; end if;
  insert into public.user_roles (user_id, role) values (auth.uid(), _role) on conflict do nothing;
end;
$$;

create or replace function public.list_team()
returns table (email text, role public.app_role, joined boolean)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Only the dashboard owner can do this'; end if;
  return query
    select lower(u.email)::text, r.role, true
      from public.user_roles r join auth.users u on u.id = r.user_id where r.role = 'admin'
    union all
    select i.email, i.role,
      exists (select 1 from auth.users u join public.user_roles r on r.user_id = u.id where lower(u.email) = i.email)
      from public.team_invites i;
end;
$$;

revoke execute on function public.grant_team_access(text, public.app_role) from public, anon;
revoke execute on function public.revoke_team_access(text) from public, anon;
revoke execute on function public.claim_team_access() from public, anon;
revoke execute on function public.list_team() from public, anon;
grant execute on function public.grant_team_access(text, public.app_role) to authenticated;
grant execute on function public.revoke_team_access(text) to authenticated;
grant execute on function public.claim_team_access() to authenticated;
grant execute on function public.list_team() to authenticated;

-- Statistics over time and names for the pickers, sent by the bot.
alter table public.server_snapshots
  add column analytics jsonb not null default '{}'::jsonb,
  add column channels jsonb not null default '[]'::jsonb,
  add column roles jsonb not null default '[]'::jsonb;

-- Command usage, counted in the database. Runs with the caller's own access.
create or replace function public.command_usage(_guild text, _days integer)
returns jsonb language sql stable security invoker set search_path = public
as $$
  with ev as (
    select command, user_id, (occurred_at at time zone 'utc')::date as day
    from public.command_events
    where guild_id = _guild
      and occurred_at >= now() - make_interval(days => least(greatest(_days, 1), 365))
  )
  select jsonb_build_object(
    'total', (select count(*) from ev),
    'users', (select count(distinct user_id) from ev),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'uses', d.n) order by d.day)
                       from (select day, count(*) as n from ev group by day) d), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(jsonb_build_object('command', t.command, 'uses', t.n) order by t.n desc, t.command)
                     from (select command, count(*) as n from ev group by command order by n desc, command limit 10) t), '[]'::jsonb)
  )
$$;
revoke execute on function public.command_usage(text, integer) from public, anon;
grant execute on function public.command_usage(text, integer) to authenticated, service_role;