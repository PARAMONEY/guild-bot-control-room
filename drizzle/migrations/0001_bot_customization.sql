create table public.bot_settings (
  id integer primary key default 1 check (id = 1),
  branding jsonb not null default '{}'::jsonb,
  nickname text,
  disabled_commands text[] not null default '{}',
  revision bigint not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.bot_settings (id) values (1);
grant select, update on public.bot_settings to authenticated;
grant all on public.bot_settings to service_role;
alter table public.bot_settings enable row level security;
create policy "Owners read bot settings" on public.bot_settings
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Owners update bot settings" on public.bot_settings
  for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));

create table public.module_settings (
  module text primary key,
  document jsonb not null,
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.module_settings to authenticated;
grant all on public.module_settings to service_role;
alter table public.module_settings enable row level security;
create policy "Owners read module settings" on public.module_settings
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Owners add module settings" on public.module_settings
  for insert to authenticated with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Owners change module settings" on public.module_settings
  for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Owners reset module settings" on public.module_settings
  for delete to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

create table public.brand_images (
  kind text primary key check (kind in ('avatar', 'banner')),
  data_url text not null,
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.brand_images to authenticated;
grant all on public.brand_images to service_role;
alter table public.brand_images enable row level security;
create policy "Owners read brand images" on public.brand_images
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Owners add brand images" on public.brand_images
  for insert to authenticated with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Owners change brand images" on public.brand_images
  for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Owners remove brand images" on public.brand_images
  for delete to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

create table public.module_defaults (
  module text primary key,
  label text not null default '',
  document jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
grant select on public.module_defaults to authenticated;
grant all on public.module_defaults to service_role;
alter table public.module_defaults enable row level security;
create policy "Owners read module defaults" on public.module_defaults
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

create table public.command_catalog (
  name text primary key,
  description text not null default '',
  subcommands jsonb not null default '[]'::jsonb,
  locked boolean not null default false
);
grant select on public.command_catalog to authenticated;
grant all on public.command_catalog to service_role;
alter table public.command_catalog enable row level security;
create policy "Owners read command catalog" on public.command_catalog
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

create table public.apply_reports (
  key text primary key,
  ok boolean not null,
  issues jsonb not null default '[]'::jsonb,
  reported_at timestamptz not null default now()
);
grant select on public.apply_reports to authenticated;
grant all on public.apply_reports to service_role;
alter table public.apply_reports enable row level security;
create policy "Owners read apply reports" on public.apply_reports
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

-- Every change the bot has to pick up moves the revision forward.
create or replace function public.bump_settings_revision()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  update public.bot_settings set revision = revision + 1 where id = 1;
  return null;
end;
$$;
revoke execute on function public.bump_settings_revision() from public, anon, authenticated;

create trigger module_settings_bump_revision
  after insert or update or delete on public.module_settings
  for each statement execute function public.bump_settings_revision();
create trigger brand_images_bump_revision
  after insert or update or delete on public.brand_images
  for each statement execute function public.bump_settings_revision();

create or replace function public.bot_settings_touch()
returns trigger language plpgsql set search_path = public
as $$
begin
  if new.branding is distinct from old.branding
     or new.nickname is distinct from old.nickname
     or new.disabled_commands is distinct from old.disabled_commands then
    new.revision := old.revision + 1;
    new.updated_at := now();
  end if;
  return new;
end;
$$;
revoke execute on function public.bot_settings_touch() from public, anon, authenticated;
create trigger bot_settings_touch
  before update on public.bot_settings
  for each row execute function public.bot_settings_touch();