alter table public.bot_actions drop constraint bot_actions_kind_check;
alter table public.bot_actions add constraint bot_actions_kind_check check (kind in (
  'ticket_panel', 'verification_panel', 'honeypot_warning',
  'emoji_add', 'emoji_remove', 'image_block', 'image_unblock', 'image_restore',
  'card_preview',
  'channel_update', 'channel_create',
  'activity_add', 'activity_edit', 'activity_remove', 'activity_show', 'activity_clear'
));
create index bot_actions_channel_idx on public.bot_actions (guild_id, channel_id, created_at desc) where channel_id is not null;

create table public.bot_activity (
  id integer primary key default 1 check (id = 1),
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 200000),
  synced_at timestamptz not null default now()
);
grant select on public.bot_activity to authenticated;
grant all on public.bot_activity to service_role;
alter table public.bot_activity enable row level security;
create policy "Team reads bot activity" on public.bot_activity
  for select to authenticated using ((select public.can_view((select auth.uid()))));