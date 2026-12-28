create table public.bot_actions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('ticket_panel', 'verification_panel', 'honeypot_warning')),
  guild_id text not null check (guild_id ~ '^[0-9]{1,32}$'),
  channel_id text check (channel_id is null or channel_id ~ '^[0-9]{1,32}$'),
  panel text check (panel is null or char_length(panel) <= 64),
  status text not null default 'pending' check (status in ('pending', 'sent', 'done', 'failed')),
  message text not null default '' check (char_length(message) <= 500),
  requested_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index bot_actions_status_idx on public.bot_actions (status, created_at);
create index bot_actions_guild_idx on public.bot_actions (guild_id, created_at desc);

grant select, insert on public.bot_actions to authenticated;
grant all on public.bot_actions to service_role;
alter table public.bot_actions enable row level security;

create policy "Team reads bot actions" on public.bot_actions
  for select to authenticated using ((select public.can_view((select auth.uid()))));
create policy "Editors request bot actions" on public.bot_actions
  for insert to authenticated
  with check (
    (select public.can_edit((select auth.uid())))
    and requested_by = (select auth.uid())
    and status = 'pending'
    and message = ''
    and finished_at is null
  );