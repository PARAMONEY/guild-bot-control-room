import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Send } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { DirectoryProvider, IdPicker } from "@/components/dashboard/id-picker";
import { MessagePreview } from "@/components/dashboard/message-preview";
import { ConnectPrompt, PageHeader, Panel, Pill, formatAgo, type Tone } from "@/components/dashboard/ui";
import { Button } from "@/components/ui/button";
import { panelsQuery, useBotConnected, useCanEdit, useDashboard } from "@/lib/dashboard-queries";
import { actionState, isPostableChannel, type ActionKind, type ActionState } from "@/lib/panels";
import { postPanel, type PanelAction } from "@/lib/panels.functions";
import type { JsonObject } from "@/lib/settings-schema";

export const Route = createFileRoute("/_authenticated/panels")({
  head: () => ({
    meta: [
      { title: "Panels · Bot Dashboard" },
      { name: "description", content: "Preview and post your ticket panels, the verification panel and the Honey Pot warning." },
      { property: "og:title", content: "Panels · Bot Dashboard" },
      { property: "og:description", content: "Preview and post your ticket panels, the verification panel and the Honey Pot warning." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PanelsPage,
});

const STATE_LABELS: Record<ActionState, { tone: Tone; label: string }> = {
  waiting: { tone: "info", label: "Posting…" },
  done: { tone: "success", label: "Posted" },
  failed: { tone: "danger", label: "Not posted" },
  unanswered: { tone: "warning", label: "No answer" },
};

const KIND_LABELS: Record<ActionKind, string> = {
  ticket_panel: "Ticket panel",
  verification_panel: "Verification panel",
  honeypot_warning: "Honey Pot warning",
};

interface PostTarget {
  kind: ActionKind;
  panel: string | null;
  /** False for messages that go to channels chosen in the settings. */
  needsChannel: boolean;
}

function PanelsPage() {
  const { snapshot } = useDashboard();
  const { server: chosenServer } = Route.useSearch();
  const server = snapshot?.guildId ?? null;
  const panels = useQuery({
    ...panelsQuery(server),
    // Look more often while the bot is still working on a request.
    refetchInterval: (query) =>
      query.state.data?.actions.some((action) => actionState(action.status, action.createdAt, Date.now()) === "waiting")
        ? 4_000
        : 30_000,
  });
  const channels = (snapshot?.channels ?? []).filter((channel) => isPostableChannel(channel.kind));
  const nameOf = (id: string | null) => {
    const channel = channels.find((item) => item.id === id);
    return channel ? `#${channel.name}` : id ? `channel ${id}` : "";
  };
  const search = chosenServer ? { server: chosenServer } : {};

  return (
    <>
      <PageHeader
        title="Panels"
        description="See each message exactly as members will, then have your bot post it in Discord. Posting uses the settings you last saved."
      />
      {!snapshot ? <ConnectPrompt /> : null}
      {panels.isPending ? (
        <Panel className="p-8 text-center text-sm text-muted-foreground">Loading…</Panel>
      ) : panels.isError ? (
        <Panel className="p-8 text-center text-sm text-muted-foreground">The panels didn't load. Please reload the page.</Panel>
      ) : (
        <DirectoryProvider value={{ channels, roles: [] }}>
          <div className="space-y-4">
            {panels.data.tickets.panels.length === 0 ? (
              <Panel className="p-5 text-sm text-muted-foreground">
                No ticket panel is set up yet. Add one under Module Settings → Tickets.
              </Panel>
            ) : null}
            {panels.data.tickets.panels.map((panel) => (
              <PostCard
                key={panel.name}
                title={`Ticket panel · ${panel.name}`}
                description="The message members use to pick a ticket type and open a ticket."
                target={{ kind: "ticket_panel", panel: panel.name, needsChannel: true }}
                server={server}
                preview={panel.preview}
                actions={panels.data.actions}
                blocked={
                  !panels.data.tickets.enabled
                    ? "Tickets are switched off. Turn the module on in Module Settings first."
                    : panel.types.length === 0
                      ? "No ticket type is linked to this panel yet, so it would have nothing to open."
                      : null
                }
                edit={
                  <Link to="/settings/$module" params={{ module: "tickets" }} search={{ ...search, section: "TicketPanelSettings" }}>
                    <Pencil />
                    Edit design
                  </Link>
                }
              >
                <p className="text-sm text-muted-foreground">
                  {panel.types.length > 0 ? `Opens: ${panel.types.join(", ")}` : "No ticket types linked"}
                </p>
              </PostCard>
            ))}

            <PostCard
              title="Verification panel"
              description="New members press its button to prove they are human. Posting again in the same channel refreshes the existing panel."
              target={{ kind: "verification_panel", panel: null, needsChannel: true }}
              server={server}
              preview={panels.data.verification.preview}
              actions={panels.data.actions}
              suggestedChannel={panels.data.verification.channelIds[0] ?? null}
              blocked={panels.data.verification.enabled ? null : "Verification is switched off. Turn it on in Module Settings first."}
              edit={
                <Link to="/settings/$module" params={{ module: "verification" }} search={{ ...search, section: "Panel" }}>
                  <Pencil />
                  Edit design
                </Link>
              }
            />

            <PostCard
              title="Honey Pot warning"
              description="Tells members not to write in your trap channels. It is posted in every Honey Pot channel, and refreshed where it already exists."
              target={{ kind: "honeypot_warning", panel: null, needsChannel: false }}
              server={server}
              preview={panels.data.honeyPot.preview}
              actions={panels.data.actions}
              blocked={
                !panels.data.honeyPot.enabled
                  ? "Honey Pot is switched off. Turn it on in Module Settings → Moderation first."
                  : panels.data.honeyPot.channelIds.length === 0
                    ? "No Honey Pot channel is chosen yet. Pick one in Module Settings → Moderation."
                    : null
              }
              edit={
                <Link to="/settings/$module" params={{ module: "moderation" }} search={{ ...search, section: "HoneyPot" }}>
                  <Pencil />
                  Edit design
                </Link>
              }
            >
              {panels.data.honeyPot.channelIds.length > 0 ? (
                <p className="text-sm text-muted-foreground">
                  Goes to: {panels.data.honeyPot.channelIds.map((id) => nameOf(id)).join(", ")}
                </p>
              ) : null}
            </PostCard>

            <Panel className="overflow-hidden">
              <h2 className="border-b border-border px-4 py-3 font-semibold md:px-5">Recent posts</h2>
              {panels.data.actions.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-muted-foreground">Nothing has been posted from the dashboard yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {panels.data.actions.map((action) => (
                    <ActionRow key={action.id} action={action} where={nameOf(action.channelId)} />
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </DirectoryProvider>
      )}
    </>
  );
}

function ActionRow({ action, where }: { action: PanelAction; where: string }) {
  const state = actionState(action.status, action.createdAt, Date.now());
  const detail =
    state === "unanswered"
      ? "Your bot didn't pick this up. Check that it is online and has the newest add-on file."
      : action.message;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-4 py-3 md:px-5">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">
          {KIND_LABELS[action.kind]}
          {action.panel ? ` · ${action.panel}` : ""}
          {where ? <span className="font-normal text-muted-foreground"> in {where}</span> : null}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {formatAgo(action.createdAt)}
          {detail ? ` · ${detail}` : ""}
        </p>
      </div>
      <Pill tone={STATE_LABELS[state].tone}>
        <span className="normal-case">{STATE_LABELS[state].label}</span>
      </Pill>
    </li>
  );
}

function PostCard({
  title,
  description,
  target,
  server,
  preview,
  actions,
  blocked,
  suggestedChannel = null,
  edit,
  children,
}: {
  title: string;
  description: string;
  target: PostTarget;
  server: string | null;
  preview: JsonObject | null;
  actions: PanelAction[];
  /** Why this cannot be posted right now, in plain words. */
  blocked: string | null;
  suggestedChannel?: string | null;
  edit: ReactNode;
  children?: ReactNode;
}) {
  const canEdit = useCanEdit();
  const connected = useBotConnected();
  const queryClient = useQueryClient();
  const mine = actions.filter((action) => action.kind === target.kind && action.panel === target.panel);
  const latest = mine[0] ?? null;
  // Start on the channel used last time, so reposting is one click.
  const [channel, setChannel] = useState<string | null>(latest?.channelId ?? suggestedChannel);
  const state = latest ? actionState(latest.status, latest.createdAt, Date.now()) : null;

  const post = useServerFn(postPanel);
  const mutation = useMutation({
    mutationFn: () =>
      post({ data: { server: server ?? "", kind: target.kind, panel: target.panel, channelId: target.needsChannel ? channel : null } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["panels"] });
      toast.success("Sent to your bot — it posts within about 15 seconds");
    },
    onError: () => toast.error("Couldn't send that to your bot. Please try again."),
  });

  const reason = !server
    ? null
    : !connected
      ? "Your bot is offline right now, so it can't post."
      : blocked;
  const ready = Boolean(server) && !reason && (!target.needsChannel || Boolean(channel)) && state !== "waiting";

  return (
    <Panel className="grid gap-5 p-4 md:p-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-3">
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>
        {children}
        {canEdit ? (
          <>
            {target.needsChannel ? (
              <div className="space-y-1.5">
                <p className="text-sm font-medium">Channel</p>
                <IdPicker
                  label={`channel for ${title}`}
                  kind="channel"
                  values={channel ? [channel] : []}
                  multiple={false}
                  onChange={(values) => setChannel(values[0] ?? null)}
                />
              </div>
            ) : null}
            {reason ? <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">{reason}</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={!ready || mutation.isPending} onClick={() => mutation.mutate()}>
                <Send />
                {state === "waiting" || mutation.isPending ? "Posting…" : mine.some((a) => a.status === "done") ? "Post again" : "Post panel"}
              </Button>
              <Button asChild variant="outline">
                {edit}
              </Button>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Your access lets you look at panels, not post them.</p>
        )}
        {latest && state ? (
          <p className="text-xs text-muted-foreground" aria-live="polite">
            Last time: <span className="font-medium text-foreground">{STATE_LABELS[state].label}</span> {formatAgo(latest.createdAt)}
            {state === "failed" && latest.message ? ` — ${latest.message}` : ""}
          </p>
        ) : null}
      </div>
      <div className="min-w-0">
        {preview ? (
          <MessagePreview value={preview} />
        ) : (
          <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
            Your bot uses its standard warning here. Add your own design in the settings to see it previewed.
          </p>
        )}
      </div>
    </Panel>
  );
}
