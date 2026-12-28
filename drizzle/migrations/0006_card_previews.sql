alter table public.bot_actions drop constraint bot_actions_kind_check;
alter table public.bot_actions add constraint bot_actions_kind_check check (kind in (
  'ticket_panel', 'verification_panel', 'honeypot_warning',
  'emoji_add', 'emoji_remove', 'image_block', 'image_unblock', 'image_restore',
  'card_preview'
));

create table public.card_previews (
  action_id uuid primary key references public.bot_actions(id) on delete cascade,
  image text not null check (char_length(image) <= 2800000),
  warnings jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

grant select on public.card_previews to authenticated;
grant all on public.card_previews to service_role;
alter table public.card_previews enable row level security;

create policy "Team reads card previews" on public.card_previews
  for select to authenticated using ((select public.can_view((select auth.uid()))));