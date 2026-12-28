import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Folder, Hash, Megaphone, MessagesSquare, Pencil, Plus, Radio, Search, Smile, Volume2, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { EmojiPicker } from "@/components/dashboard/emoji-picker";
import { ToolActivity, sendBlocker, useServerTools, useToolRequest } from "@/components/dashboard/tool-requests";
import { ConnectPrompt, EmptyState, PageHeader, Panel, Pill } from "@/components/dashboard/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  CHANNEL_TYPE_LABELS,
  CREATABLE_TYPES,
  MAX_CHANNEL_NAME,
  MAX_TOPIC,
  MAX_USER_LIMIT,
  SEPARATORS,
  SLOW_MODES,
  channelAbilities,
  channelNameFor,
  channelNameProblem,
  decorateName,
  groupChannels,
  slowModeLabel,
  splitDecoration,
  type ChannelChanges,
  type Decoration,
} from "@/lib/channels";
import { useBotConnected, useCanEdit, useDashboard } from "@/lib/dashboard-queries";
import { actionState } from "@/lib/panels";
import { ACTIONS_PER_POLL } from "@/lib/server-tools";
import type { ChannelInfo } from "@/lib/sync-schema";
import { requestTool } from "@/lib/tools.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/channels")({
  head: () => ({
    meta: [
      { title: "Channels · Bot Dashboard" },
      { name: "description", content: "Rename channels and categories, add emojis to their names, and change topics, slow mode and more." },
      { property: "og:title", content: "Channels · Bot Dashboard" },
      { property: "og:description", content: "Rename channels and categories, add emojis to their names, and change topics, slow mode and more." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChannelsPage,
});

const KIND_ICONS: Record<string, LucideIcon> = {
  text: Hash,
  voice: Volume2,
  category: Folder,
  announcement: Megaphone,
  forum: MessagesSquare,
  stage: Radio,
};
const NO_CATEGORY = "none";

function ChannelsPage() {
  const { snapshot } = useDashboard();
  const server = snapshot?.guildId ?? null;
  const canEdit = useCanEdit();
  const connected = useBotConnected();
  const tools = useServerTools(server);
  const queryClient = useQueryClient();
  const blocker = sendBlocker(server, connected, canEdit);

  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<ChannelInfo | null>(null);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [decorating, setDecorating] = useState(false);
  const request = useToolRequest(server, () => {
    setEditing(null);
    setCreating(false);
  });

  const channels = useMemo(() => snapshot?.channels ?? [], [snapshot]);
  const categories = channels.filter((channel) => channel.kind === "category");
  const wanted = search.trim().toLowerCase();
  const groups = groupChannels(channels)
    .map((group) => {
      const categoryMatches = group.category ? group.category.name.toLowerCase().includes(wanted) : false;
      return { ...group, channels: categoryMatches ? group.channels : group.channels.filter((channel) => channel.name.toLowerCase().includes(wanted)), categoryMatches };
    })
    .filter((group) => wanted === "" || group.categoryMatches || group.channels.length > 0);

  const actions = tools.data?.actions ?? [];
  const waiting = new Set(
    actions.flatMap((action) =>
      action.kind === "channel_update" && action.target && actionState(action.status, action.createdAt, Date.now()) === "waiting" ? [action.target] : [],
    ),
  );
  // Once the bot has answered, fetch the server's channels again so new names show.
  const answered = actions.filter((action) => action.kind.startsWith("channel_") && action.status !== "pending" && action.status !== "sent").length;
  useEffect(() => {
    if (answered === 0) return;
    const refresh = () => void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    refresh();
    const later = setTimeout(refresh, 5_000);
    return () => clearTimeout(later);
  }, [answered, queryClient]);

  // In the order they are listed on the page, so the check-list reads the same way.
  const chosen = groupChannels(channels)
    .flatMap((group) => group.channels)
    .filter((channel) => selected.includes(channel.id));
  const toggle = (id: string, on: boolean) => setSelected((current) => (on ? [...current.filter((item) => item !== id), id] : current.filter((item) => item !== id)));

  return (
    <>
      <PageHeader
        title="Channels"
        description="Rename channels and categories, put emojis in their names and change topics, slow mode and more. Your bot makes each change in Discord."
        action={
          canEdit && snapshot ? (
            <Button disabled={Boolean(blocker)} onClick={() => setCreating(true)}>
              <Plus />
              New channel
            </Button>
          ) : null
        }
      />
      {!snapshot ? <ConnectPrompt /> : null}
      <div className="space-y-4">
        {blocker && server && canEdit ? <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">{blocker}</p> : null}

        <Panel className="overflow-hidden">
          <div className="grid grid-cols-1 gap-3 border-b border-border px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center md:px-5">
            <div className="relative min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search channels" aria-label="Search channels" className="pl-9" />
            </div>
            {canEdit ? (
              <div className="flex flex-wrap items-center gap-2">
                {chosen.length > 0 ? (
                  <Button variant="ghost" size="sm" onClick={() => setSelected([])}>
                    Clear {chosen.length} selected
                  </Button>
                ) : null}
                <Button variant="outline" disabled={chosen.length === 0 || Boolean(blocker)} onClick={() => setDecorating(true)}>
                  <Smile />
                  Add emoji to selected
                </Button>
              </div>
            ) : null}
          </div>

          {channels.length === 0 ? (
            <EmptyState
              icon={Hash}
              title="No channels yet"
              hint="Your server's channels show up here once your bot is online with the newest add-on file."
            />
          ) : groups.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">No channel or category matches “{search}”.</p>
          ) : (
            <div className="divide-y divide-border">
              {groups.map((group) => (
                <section key={group.category?.id ?? NO_CATEGORY} aria-label={group.category?.name ?? "Channels without a category"}>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 bg-muted/40 px-4 py-2 md:px-5">
                    <div className="flex min-w-0 items-center gap-2">
                      <Folder className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <h2 className="min-w-0 truncate text-xs font-semibold uppercase tracking-wider">
                        {group.category?.name ?? "No category"}
                      </h2>
                      <span className="shrink-0 text-xs text-muted-foreground">{group.channels.length}</span>
                      {group.category && waiting.has(group.category.id) ? <Pill tone="info"><span className="normal-case">Changing…</span></Pill> : null}
                    </div>
                    {canEdit ? (
                      <div className="flex items-center gap-1">
                        {group.channels.length > 0 ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 text-xs text-muted-foreground"
                            onClick={() => {
                              const ids = group.channels.map((channel) => channel.id);
                              const all = ids.every((id) => selected.includes(id));
                              setSelected((current) => (all ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])]));
                            }}
                          >
                            {group.channels.every((channel) => selected.includes(channel.id)) ? "Unselect all" : "Select all"}
                          </Button>
                        ) : null}
                        {group.category ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 text-muted-foreground"
                            aria-label={`Edit category ${group.category.name}`}
                            onClick={() => setEditing(group.category)}
                          >
                            <Pencil />
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  {group.channels.length === 0 ? (
                    <p className="px-5 py-3 text-sm text-muted-foreground">No channels in this category.</p>
                  ) : (
                    <ul className="divide-y divide-border/60">
                      {group.channels.map((channel) => (
                        <ChannelRow
                          key={channel.id}
                          channel={channel}
                          canEdit={canEdit}
                          busy={waiting.has(channel.id)}
                          checked={selected.includes(channel.id)}
                          onCheck={(on) => toggle(channel.id, on)}
                          onEdit={() => setEditing(channel)}
                        />
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          )}
        </Panel>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Discord lets a channel's name and topic change only twice every 10 minutes, and only standard emojis fit in a name — not your
          server's own ones.
        </p>

        <ToolActivity actions={actions} kinds={["channel_update", "channel_create"]} />
      </div>

      {editing ? (
        <ChannelEditor
          key={editing.id}
          channel={editing}
          categories={categories}
          blocker={blocker}
          sending={request.isPending}
          onClose={() => setEditing(null)}
          onSave={(changes) => request.mutate({ kind: "channel_update", id: editing.id, name: editing.name, changes })}
        />
      ) : null}
      {creating ? (
        <ChannelCreator
          categories={categories}
          blocker={blocker}
          sending={request.isPending}
          onClose={() => setCreating(false)}
          onCreate={(type, name, categoryId) => request.mutate({ kind: "channel_create", type, name, categoryId })}
        />
      ) : null}
      {decorating && server ? (
        <EmojiDecorator
          server={server}
          channels={chosen}
          onClose={() => setDecorating(false)}
          onSent={() => {
            setDecorating(false);
            setSelected([]);
          }}
        />
      ) : null}
    </>
  );
}

function ChannelRow({
  channel,
  canEdit,
  busy,
  checked,
  onCheck,
  onEdit,
}: {
  channel: ChannelInfo;
  canEdit: boolean;
  busy: boolean;
  checked: boolean;
  onCheck: (on: boolean) => void;
  onEdit: () => void;
}) {
  const Icon = KIND_ICONS[channel.kind] ?? Hash;
  return (
    <li className={cn("grid items-center gap-3 px-4 py-2 md:px-5", canEdit ? "grid-cols-[auto_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)]")}>
      {canEdit ? <Checkbox checked={checked} onCheckedChange={(value) => onCheck(value === true)} aria-label={`Select ${channel.name}`} /> : null}
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 truncate text-sm font-medium">{channel.name}</span>
          {busy ? <Pill tone="info"><span className="normal-case">Changing…</span></Pill> : null}
          {channel.slowMode > 0 ? <Pill><span className="normal-case">Slow mode</span></Pill> : null}
          {channel.ageRestricted ? <Pill tone="warning">18+</Pill> : null}
          {!channel.editable ? <Pill tone="danger"><span className="normal-case">Bot can't change</span></Pill> : null}
        </div>
        {channel.topic ? <p className="mt-0.5 truncate pl-6 text-xs text-muted-foreground">{channel.topic}</p> : null}
      </div>
      {canEdit ? (
        <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label={`Edit ${channel.name}`} onClick={onEdit}>
          <Pencil />
        </Button>
      ) : null}
    </li>
  );
}

/** A name box with an emoji button that puts the emoji in front, swapping one already there. */
function NameField({
  id,
  kind,
  value,
  onChange,
}: {
  id: string;
  kind: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [separator, setSeparator] = useState("・");
  const input = useRef<HTMLInputElement>(null);
  const stored = channelNameFor(kind, value);
  const problem = value.trim() ? channelNameProblem(stored) : null;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Name</Label>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <Input
          id={id}
          ref={input}
          value={value}
          maxLength={MAX_CHANNEL_NAME * 2}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={problem ? true : undefined}
        />
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 sm:flex">
          <EmojiPicker
            chosen={splitDecoration(value).emoji}
            onPick={(emoji) => {
              onChange(decorateName(kind, value.trim() || "channel", { emoji, separator, position: "front", replace: true }));
              input.current?.focus();
            }}
          />
          <Select value={separator === "" ? "empty" : separator} onValueChange={(next) => setSeparator(next === "empty" ? "" : next)}>
            <SelectTrigger aria-label="Between emoji and name" className="sm:w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SEPARATORS.map((item) => (
                <SelectItem key={item.label} value={item.value === "" ? "empty" : item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {problem ? (
        <p className="text-sm text-destructive">{problem}</p>
      ) : stored && stored !== value ? (
        <p className="text-xs text-muted-foreground">
          Discord saves this as <span className="font-medium text-foreground">{stored}</span>
        </p>
      ) : null}
    </div>
  );
}

function CategorySelect({
  id,
  categories,
  value,
  onChange,
}: {
  id: string;
  categories: ChannelInfo[];
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Category</Label>
      <Select value={value ?? NO_CATEGORY} onValueChange={(next) => onChange(next === NO_CATEGORY ? null : next)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_CATEGORY}>No category</SelectItem>
          {categories.map((category) => (
            <SelectItem key={category.id} value={category.id}>
              {category.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function ChannelEditor({
  channel,
  categories,
  blocker,
  sending,
  onClose,
  onSave,
}: {
  channel: ChannelInfo;
  categories: ChannelInfo[];
  blocker: string | null;
  sending: boolean;
  onClose: () => void;
  onSave: (changes: ChannelChanges) => void;
}) {
  const can = channelAbilities(channel.kind);
  const [name, setName] = useState(channel.name);
  const [topic, setTopic] = useState(channel.topic);
  const [slowMode, setSlowMode] = useState(channel.slowMode);
  const [ageRestricted, setAgeRestricted] = useState(channel.ageRestricted);
  const [categoryId, setCategoryId] = useState(channel.parentId);
  const [userLimit, setUserLimit] = useState(channel.userLimit);

  const stored = channelNameFor(channel.kind, name);
  const changes: ChannelChanges = {};
  if (stored !== channel.name) changes.name = stored;
  if (can.topic && topic !== channel.topic) changes.topic = topic;
  if (can.slowMode && slowMode !== channel.slowMode) changes.slowMode = slowMode;
  if (can.ageRestricted && ageRestricted !== channel.ageRestricted) changes.ageRestricted = ageRestricted;
  if (can.category && categoryId !== channel.parentId) changes.categoryId = categoryId;
  if (can.userLimit && userLimit !== channel.userLimit) changes.userLimit = userLimit;
  const changed = Object.keys(changes).length > 0;
  const problem = channelNameProblem(stored);
  const slowOptions = SLOW_MODES.some((seconds) => seconds === channel.slowMode) ? SLOW_MODES : [...SLOW_MODES, channel.slowMode].sort((a, b) => a - b);
  const what = channel.kind === "category" ? "category" : "channel";

  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Edit {what}</DialogTitle>
          <DialogDescription>
            {CHANNEL_TYPE_LABELS[channel.kind as keyof typeof CHANNEL_TYPE_LABELS] ?? "Channel"} · your bot makes the change within about 15
            seconds.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <NameField id="channel-name" kind={channel.kind} value={name} onChange={setName} />
          {can.topic ? (
            <div className="space-y-1.5">
              <Label htmlFor="channel-topic">Topic</Label>
              <Textarea
                id="channel-topic"
                rows={3}
                maxLength={MAX_TOPIC}
                value={topic}
                placeholder="Shown at the top of the channel"
                onChange={(event) => setTopic(event.target.value)}
              />
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            {can.category ? <CategorySelect id="channel-category" categories={categories} value={categoryId} onChange={setCategoryId} /> : null}
            {can.slowMode ? (
              <div className="space-y-1.5">
                <Label htmlFor="channel-slow">Slow mode</Label>
                <Select value={String(slowMode)} onValueChange={(next) => setSlowMode(Number(next))}>
                  <SelectTrigger id="channel-slow" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {slowOptions.map((seconds) => (
                      <SelectItem key={seconds} value={String(seconds)}>
                        {slowModeLabel(seconds)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            {can.userLimit ? (
              <div className="space-y-1.5">
                <Label htmlFor="channel-limit">Most people at once</Label>
                <Input
                  id="channel-limit"
                  type="number"
                  min={0}
                  max={MAX_USER_LIMIT}
                  value={userLimit}
                  onChange={(event) => setUserLimit(Math.min(MAX_USER_LIMIT, Math.max(0, Math.round(Number(event.target.value)) || 0)))}
                />
                <p className="text-xs text-muted-foreground">0 means no limit.</p>
              </div>
            ) : null}
          </div>
          {can.ageRestricted ? (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-lg border border-border p-3">
              <div className="min-w-0">
                <Label htmlFor="channel-age">Age-restricted</Label>
                <p className="mt-0.5 text-xs text-muted-foreground">Members must confirm they are 18 or older to open it.</p>
              </div>
              <Switch id="channel-age" checked={ageRestricted} onCheckedChange={setAgeRestricted} />
            </div>
          ) : null}
          {!channel.editable ? (
            <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
              Your bot isn't allowed to change this {what}. Give its role Manage Channels there first.
            </p>
          ) : blocker ? (
            <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">{blocker}</p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!changed || Boolean(problem) || Boolean(blocker) || !channel.editable || sending} onClick={() => onSave(changes)}>
            {sending ? "Sending…" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ChannelCreator({
  categories,
  blocker,
  sending,
  onClose,
  onCreate,
}: {
  categories: ChannelInfo[];
  blocker: string | null;
  sending: boolean;
  onClose: () => void;
  onCreate: (type: (typeof CREATABLE_TYPES)[number], name: string, categoryId: string | null) => void;
}) {
  const [type, setType] = useState<(typeof CREATABLE_TYPES)[number]>("text");
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const stored = channelNameFor(type, name);
  const problem = channelNameProblem(stored);
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>New channel</DialogTitle>
          <DialogDescription>Your bot creates it in Discord. It gets the permissions of the category you put it in.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="new-kind">Kind</Label>
            <Select value={type} onValueChange={(next) => setType(CREATABLE_TYPES.find((item) => item === next) ?? "text")}>
              <SelectTrigger id="new-kind" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CREATABLE_TYPES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {CHANNEL_TYPE_LABELS[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {type === "announcement" || type === "forum" ? (
              <p className="text-xs text-muted-foreground">Discord only allows this kind in servers with Community switched on.</p>
            ) : null}
          </div>
          <NameField id="new-name" kind={type} value={name} onChange={setName} />
          {type !== "category" ? <CategorySelect id="new-category" categories={categories} value={categoryId} onChange={setCategoryId} /> : null}
          {blocker ? <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">{blocker}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={Boolean(problem) || Boolean(blocker) || sending} onClick={() => onCreate(type, stored, type === "category" ? null : categoryId)}>
            {sending ? "Sending…" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Puts one emoji on many channel names at once. */
function EmojiDecorator({
  server,
  channels,
  onClose,
  onSent,
}: {
  server: string;
  channels: ChannelInfo[];
  onClose: () => void;
  onSent: () => void;
}) {
  const queryClient = useQueryClient();
  const send = useServerFn(requestTool);
  const [style, setStyle] = useState<Decoration>({ emoji: "", separator: "・", position: "front", replace: true });
  const [sending, setSending] = useState(false);
  const plan = channels
    .map((channel) => ({ channel, next: style.emoji ? decorateName(channel.kind, channel.name, style) : channel.name }))
    .map((item) => ({ ...item, changes: item.next !== item.channel.name && channelNameProblem(item.next) === null }));
  const todo = plan.filter((item) => item.changes);
  const tooMany = todo.length > ACTIONS_PER_POLL;

  async function run() {
    setSending(true);
    let sent = 0;
    const refused: string[] = [];
    try {
      for (const item of todo) {
        const result = await send({
          data: { server, request: { kind: "channel_update", id: item.channel.id, name: item.channel.name, changes: { name: item.next } } },
        });
        if (result.ok) sent += 1;
        else refused.push(result.message);
      }
    } catch {
      refused.push("Couldn't send everything to your bot. Please try again.");
    }
    setSending(false);
    await queryClient.invalidateQueries({ queryKey: ["server-tools"] });
    if (sent > 0) toast.success(`Sent ${sent} ${sent === 1 ? "rename" : "renames"} to your bot`);
    const first = refused[0];
    if (first) toast.error(refused.length > 1 ? `${refused.length} were not sent. ${first}` : first);
    if (sent > 0) onSent();
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add an emoji to {channels.length} {channels.length === 1 ? "channel" : "channels"}</DialogTitle>
          <DialogDescription>Pick the emoji and how it sits next to the name. Check the new names before sending.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Emoji</p>
              <EmojiPicker label={style.emoji ? "Change" : "Choose"} chosen={style.emoji} onPick={(emoji) => setStyle({ ...style, emoji })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bulk-separator">Between</Label>
              <Select value={style.separator === "" ? "empty" : style.separator} onValueChange={(next) => setStyle({ ...style, separator: next === "empty" ? "" : next })}>
                <SelectTrigger id="bulk-separator" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SEPARATORS.map((item) => (
                    <SelectItem key={item.label} value={item.value === "" ? "empty" : item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bulk-position">Place</Label>
              <Select value={style.position} onValueChange={(next) => setStyle({ ...style, position: next === "end" ? "end" : "front" })}>
                <SelectTrigger id="bulk-position" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="front">In front of the name</SelectItem>
                  <SelectItem value="end">After the name</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-lg border border-border p-3">
            <Label htmlFor="bulk-replace" className="min-w-0 font-normal">
              Swap an emoji a name already has, instead of adding a second one
            </Label>
            <Switch id="bulk-replace" checked={style.replace} onCheckedChange={(replace) => setStyle({ ...style, replace })} />
          </div>
          <ul className="max-h-56 divide-y divide-border overflow-y-auto rounded-lg border border-border" aria-label="New names">
            {plan.map((item) => (
              <li key={item.channel.id} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-3 py-2 text-sm">
                <span className="truncate text-muted-foreground">{item.channel.name}</span>
                <span className="text-muted-foreground" aria-hidden>
                  →
                </span>
                <span className={cn("truncate font-medium", !item.changes && "font-normal text-muted-foreground")}>
                  {item.changes ? item.next : "stays the same"}
                </span>
              </li>
            ))}
          </ul>
          {tooMany ? (
            <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
              Your bot takes {ACTIONS_PER_POLL} changes at a time. Select fewer channels and do the rest afterwards.
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={todo.length === 0 || tooMany || sending} onClick={() => void run()}>
            {sending ? "Sending…" : `Rename ${todo.length} ${todo.length === 1 ? "channel" : "channels"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
