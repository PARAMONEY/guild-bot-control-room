alter table public.bot_actions drop constraint bot_actions_kind_check;
alter table public.bot_actions add constraint bot_actions_kind_check check (kind in (
  'ticket_panel', 'verification_panel', 'honeypot_warning',
  'emoji_add', 'emoji_remove', 'image_block', 'image_unblock', 'image_restore'
));
alter table public.bot_actions add column payload jsonb not null default '{}'::jsonb
  check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 2000000);

alter table public.server_snapshots add column emojis jsonb not null default '[]'::jsonb;
alter table public.server_snapshots add column image_filter jsonb not null default '{}'::jsonb;

create table public.blocked_images (
  guild_id text not null check (guild_id ~ '^[0-9]{1,32}$'),
  image_id text not null check (char_length(image_id) between 1 and 64),
  name text not null default '' check (char_length(name) <= 80),
  starter boolean not null default false,
  active boolean not null default true,
  preview text not null default '' check (char_length(preview) <= 40000),
  position integer not null default 0,
  primary key (guild_id, image_id)
);

grant select on public.blocked_images to authenticated;
grant all on public.blocked_images to service_role;
alter table public.blocked_images enable row level security;

create policy "Team reads blocked images" on public.blocked_images
  for select to authenticated using ((select public.can_view((select auth.uid()))));