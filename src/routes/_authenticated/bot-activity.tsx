import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Eye, Pencil, Plus, Radio, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { DraftIssues, DraftStatus, ModuleSectionEditor, SaveBar, useModuleDraft } from "@/components/dashboard/module-draft";
import { ToolActivity, sendBlocker, useServerTools, useToolRequest } from "@/components/dashboard/tool-requests";
import { ConnectPrompt, EmptyState, PageHeader, Panel, Pill } from "@/components/dashboard/ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ACTIVITY_WORDS,
  MAX_ACTIVITY_TEXT,
  PRESENCES,
  PRESENCE_LABELS,
  activityExample,
  isStreamingUrl,
  rotationLabel,
  type BotActivity,
  type Presence,
} from "@/lib/bot-activity";
import { botActivityQuery, useBotConnected, useCanEdit, useDashboard } from "@/lib/dashboard-queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/bot-activity")({
  head: () => ({
    meta: [
      { title: "Bot Activity · Bot Dashboard" },
      { name: "description", content: "Choose the activities your bot shows under its name and rotates through." },
      { property: "og:title", content: "Bot Activity · Bot Dashboard" },
      { property: "og:description", content: "Choose the activities your bot shows under its name and rotates through." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BotActivityPage,
});

const DOT: Record<Presence, string> = {
  online: "bg-success",
  idle: "bg-warning",
  dnd: "bg-destructive",
  invisible: "bg-muted-foreground",
};
const isPresence = (value: string | null): value is Presence => PRESENCES.some((item) => item === value);

function BotActivityPage() {
  const { snapshot } = useDashboard();
  const server = snapshot?.guildId ?? null;
  const canEdit = useCanEdit();
  const connected = useBotConnected();
  const queryClient = useQueryClient();
  const tools = useServerTools(server);
  const draft = useModuleDraft("serverStats");
  const actions = tools.data?.actions ?? [];
  const working = actions.some((action) => action.kind.startsWith("activity_") && (action.status === "pending" || action.status === "sent"));
  const activity = useQuery({ ...botActivityQuery, refetchInterval: working ? 4_000 : 20_000 });

  const [form, setForm] = useState<{ editing: BotActivity | null } | null>(null);
  const [removing, setRemoving] = useState<BotActivity | null>(null);
  const [clearing, setClearing] = useState(false);
  const request = useToolRequest(server, () => setForm(null));

  const answered = actions.filter((action) => action.kind.startsWith("activity_") && action.status !== "pending" && action.status !== "sent").length;
  useEffect(() => {
    if (answered === 0) return;
    const refresh = () => void queryClient.invalidateQueries({ queryKey: botActivityQuery.queryKey });
    refresh();
    const later = setTimeout(refresh, 5_000);
    return () => clearTimeout(later);
  }, [answered, queryClient]);

  const known = activity.data?.known ?? false;
  const state = activity.data?.state;
  const list = state?.activities ?? [];
  const limit = state?.limit ?? 10;
  const off = known && state?.enabled === false;
  const blocker =
    sendBlocker(server, connected, canEdit) ??
    (!known ? "Your bot hasn't sent its activities yet. It needs the newest add-on file." : off ? "Bot activity is switched off. Switch it on in the settings below first." : null);
  const reported = state?.status ?? null;
  const status = isPresence(reported) ? reported : null;
  const bot = snapshot?.bot;

  return (
    <>
      <PageHeader
        title="Bot Activity"
        description="What your bot shows under its name. Add several and it rotates through them, the same in every server."
        action={<DraftStatus draft={draft} />}
      />
      {!snapshot ? <ConnectPrompt /> : null}
      <DraftIssues draft={draft} />
      <div className="space-y-4">
        <Panel className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 p-4 md:p-5">
          <div className="relative">
            <Avatar className="size-12">
              {bot?.avatarUrl ? <AvatarImage src={bot.avatarUrl} alt="" /> : null}
              <AvatarFallback className="bg-muted">{(bot?.username ?? "B").slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span
              className={cn("absolute -bottom-0.5 -right-0.5 size-4 rounded-full border-[3px] border-card", status ? DOT[status] : "bg-muted-foreground")}
              aria-hidden
            />
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold">{bot?.username || "Your bot"}</p>
            <p className="truncate text-sm text-muted-foreground" aria-live="polite">
              {!known ? "Shown here once your bot is online with the newest add-on file" : state?.showing ? `Showing now: ${state.showing}` : "Showing no activity right now"}
            </p>
          </div>
        </Panel>

        <Panel className="overflow-hidden">
          <div className="grid grid-cols-1 gap-3 border-b border-border px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center md:px-5">
            <div className="min-w-0">
              <h2 className="font-semibold">Rotation</h2>
              <p className="text-sm text-muted-foreground">
                {list.length} of {limit} activities
                {list.length > 1 && state ? ` · changes every ${rotationLabel(state.rotationSeconds)}` : ""}
              </p>
            </div>
            {canEdit ? (
              <div className="flex flex-wrap gap-2">
                {list.length > 0 ? (
                  <Button variant="ghost" disabled={Boolean(blocker)} onClick={() => setClearing(true)}>
                    Clear all
                  </Button>
                ) : null}
                <Button disabled={Boolean(blocker) || list.length >= limit} onClick={() => setForm({ editing: null })}>
                  <Plus />
                  Add activity
                </Button>
              </div>
            ) : null}
          </div>
          {blocker && server && canEdit ? <p className="border-b border-border bg-warning/10 px-4 py-2 text-sm text-warning md:px-5">{blocker}</p> : null}
          {activity.isPending ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">Loading…</p>
          ) : activity.isError ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">The activities didn't load. Please reload the page.</p>
          ) : list.length === 0 ? (
            <EmptyState
              icon={Radio}
              title="No activities yet"
              hint="Add one and your bot shows it under its name, for example “Playing with 1,284 members”."
            />
          ) : (
            <ol className="divide-y divide-border">
              {list.map((item, index) => {
                const example = activityExample(item.text);
                return (
                  <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] md:px-5">
                    <span className="grid size-7 place-items-center rounded-md bg-muted text-xs font-medium tabular-nums text-muted-foreground">{index + 1}</span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{item.text}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <span className={cn("size-2 rounded-full", DOT[item.presence])} aria-hidden />
                          {PRESENCE_LABELS[item.presence]}
                        </span>
                        {item.streamingUrl ? <Pill tone="violet">Streaming</Pill> : null}
                        {example !== item.text ? <span className="min-w-0 truncate">Looks like: {example}</span> : null}
                      </div>
                    </div>
                    {canEdit ? (
                      <div className="col-span-2 flex flex-wrap gap-1 sm:col-span-1">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={Boolean(blocker) || request.isPending}
                          onClick={() => request.mutate({ kind: "activity_show", id: item.id, name: item.text })}
                        >
                          <Eye />
                          Show now
                        </Button>
                        <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label={`Edit ${item.text}`} disabled={Boolean(blocker)} onClick={() => setForm({ editing: item })}>
                          <Pencil />
                        </Button>
                        <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label={`Remove ${item.text}`} disabled={Boolean(blocker)} onClick={() => setRemoving(item)}>
                          <Trash2 />
                        </Button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>

        <div>
          <h2 className="mb-2 font-semibold">Settings</h2>
          <p className="mb-3 text-sm text-muted-foreground">Switch the rotation on or off, set how often it changes and how many activities fit.</p>
          <ModuleSectionEditor draft={draft} section="BotActivity" />
        </div>

        <ToolActivity actions={actions} kinds={["activity_add", "activity_edit", "activity_remove", "activity_show", "activity_clear"]} />
      </div>
      <SaveBar draft={draft} />

      {form ? (
        <ActivityForm
          key={form.editing?.id ?? "new"}
          editing={form.editing}
          sending={request.isPending}
          onClose={() => setForm(null)}
          onSave={(values) =>
            request.mutate(form.editing ? { kind: "activity_edit", id: form.editing.id, ...values } : { kind: "activity_add", ...values })
          }
        />
      ) : null}

      <AlertDialog open={removing !== null} onOpenChange={(open) => (open ? null : setRemoving(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this activity?</AlertDialogTitle>
            <AlertDialogDescription>“{removing?.text}” leaves the rotation. Your bot carries on with the others.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (removing) request.mutate({ kind: "activity_remove", id: removing.id, name: removing.text });
                setRemoving(null);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={clearing} onOpenChange={setClearing}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear every activity?</AlertDialogTitle>
            <AlertDialogDescription>All {list.length} activities are removed and your bot shows nothing under its name.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep them</AlertDialogCancel>
            <AlertDialogAction onClick={() => request.mutate({ kind: "activity_clear" })}>Clear all</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function ActivityForm({
  editing,
  sending,
  onClose,
  onSave,
}: {
  editing: BotActivity | null;
  sending: boolean;
  onClose: () => void;
  onSave: (values: { text: string; presence: Presence; streamingUrl: string | null }) => void;
}) {
  const [text, setText] = useState(editing?.text ?? "");
  const [presence, setPresence] = useState<Presence>(editing?.presence ?? "online");
  const [stream, setStream] = useState(editing?.streamingUrl ?? "");
  const input = useRef<HTMLInputElement>(null);
  const link = stream.trim();
  const linkProblem = link !== "" && !isStreamingUrl(link);
  const ready = text.trim() !== "" && !linkProblem;

  function insert(word: string) {
    const at = input.current?.selectionStart ?? text.length;
    setText(`${text.slice(0, at)}${word}${text.slice(at)}`.slice(0, MAX_ACTIVITY_TEXT));
    input.current?.focus();
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Change activity" : "Add activity"}</DialogTitle>
          <DialogDescription>Your bot shows it straight away, then carries on rotating.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="activity-text">Activity text</Label>
            <Input
              id="activity-text"
              ref={input}
              value={text}
              maxLength={MAX_ACTIVITY_TEXT}
              placeholder="with {members} members"
              onChange={(event) => setText(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {text.trim() ? (
                <>
                  Members see: <span className="font-medium text-foreground">{link && !linkProblem ? "Streaming" : "Playing"} {activityExample(text.trim())}</span>
                </>
              ) : (
                "Up to 128 characters."
              )}
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Live numbers</p>
            <div className="flex flex-wrap gap-1.5">
              {ACTIVITY_WORDS.map((item) => (
                <button
                  key={item.word}
                  type="button"
                  title={item.meaning}
                  aria-label={`Insert ${item.word}: ${item.meaning}`}
                  className="rounded-md border border-border bg-background px-2 py-1 font-mono text-xs hover:bg-accent"
                  onClick={() => insert(item.word)}
                >
                  {item.word}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="activity-presence">Status dot</Label>
              <Select value={presence} onValueChange={(next) => setPresence(PRESENCES.find((item) => item === next) ?? "online")}>
                <SelectTrigger id="activity-presence" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRESENCES.map((item) => (
                    <SelectItem key={item} value={item}>
                      {PRESENCE_LABELS[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="activity-stream">Streaming link (optional)</Label>
              <Input
                id="activity-stream"
                value={stream}
                maxLength={2000}
                placeholder="https://twitch.tv/yourname"
                onChange={(event) => setStream(event.target.value)}
                aria-invalid={linkProblem ? true : undefined}
              />
            </div>
          </div>
          {linkProblem ? <p className="text-sm text-destructive">Use an https link to Twitch or YouTube, or leave it empty.</p> : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!ready || sending} onClick={() => onSave({ text: text.trim(), presence, streamingUrl: link || null })}>
            {sending ? "Sending…" : editing ? "Save changes" : "Add activity"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
