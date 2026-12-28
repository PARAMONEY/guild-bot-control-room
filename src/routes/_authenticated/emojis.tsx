import { createFileRoute } from "@tanstack/react-router";
import { Smile, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { ToolActivity, sendBlocker, useServerTools, useToolRequest, waitingNames } from "@/components/dashboard/tool-requests";
import { ConnectPrompt, EmptyState, PageHeader, Panel } from "@/components/dashboard/ui";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBotConnected, useCanEdit, useDashboard } from "@/lib/dashboard-queries";
import { prepareEmoji } from "@/lib/image-resize";
import { emojiNameFrom, emojiNameSchema, type EmojiInfo } from "@/lib/server-tools";

export const Route = createFileRoute("/_authenticated/emojis")({
  head: () => ({
    meta: [
      { title: "Emojis · Bot Dashboard" },
      { name: "description", content: "See your server's emojis, add new ones from a picture and remove old ones." },
      { property: "og:title", content: "Emojis · Bot Dashboard" },
      { property: "og:description", content: "See your server's emojis, add new ones from a picture and remove old ones." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EmojisPage,
});

function EmojisPage() {
  const { snapshot } = useDashboard();
  const server = snapshot?.guildId ?? null;
  const canEdit = useCanEdit();
  const connected = useBotConnected();
  const tools = useServerTools(server);
  const blocker = sendBlocker(server, connected, canEdit);

  const [picture, setPicture] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [removing, setRemoving] = useState<EmojiInfo | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const request = useToolRequest(server, () => {
    setPicture(null);
    setName("");
  });

  const emojis = tools.data?.emojis ?? [];
  const still = emojis.filter((emoji) => !emoji.animated).length;
  const moving = emojis.length - still;
  const slots = tools.data?.emojiSlots ?? 50;
  const waiting = waitingNames(tools.data?.actions ?? [], ["emoji_add", "emoji_remove"]);
  const nameCheck = emojiNameSchema.safeParse(name);
  const nameProblem = name && !nameCheck.success ? "Use 2 to 32 letters, digits or underscores." : null;

  async function choose(file: File | undefined) {
    if (!file) return;
    try {
      setPicture(await prepareEmoji(file));
      setName((current) => current || emojiNameFrom(file.name));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That picture couldn't be used.");
    }
  }

  return (
    <>
      <PageHeader
        title="Emojis"
        description="Your server's own emojis. Add one from a picture or remove one — your bot makes the change in Discord."
      />
      {!snapshot ? <ConnectPrompt /> : null}
      <div className="space-y-4">
        {canEdit ? (
          <Panel className="p-4 md:p-5">
            <h2 className="font-semibold">Add an emoji</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              PNG, JPG or WebP pictures are shrunk to emoji size for you. Moving GIFs must already be under 256 KB.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end">
              <div className="grid size-20 place-items-center rounded-lg border border-dashed border-border bg-muted/40">
                {picture ? (
                  <img src={picture} alt="Chosen emoji" className="size-14 object-contain" />
                ) : (
                  <Smile className="size-6 text-muted-foreground" aria-hidden />
                )}
              </div>
              <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="emoji-name">Emoji name</Label>
                  <Input
                    id="emoji-name"
                    value={name}
                    maxLength={32}
                    placeholder="party_cat"
                    onChange={(event) => setName(event.target.value)}
                    aria-invalid={nameProblem ? true : undefined}
                    aria-describedby={nameProblem ? "emoji-name-problem" : undefined}
                  />
                </div>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="sr-only"
                  aria-label="Emoji picture"
                  onChange={(event) => {
                    void choose(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
                  <Upload />
                  {picture ? "Change picture" : "Choose picture"}
                </Button>
                <Button
                  type="button"
                  disabled={Boolean(blocker) || !picture || !nameCheck.success || request.isPending}
                  onClick={() => {
                    if (picture && nameCheck.success) request.mutate({ kind: "emoji_add", name: nameCheck.data, image: picture });
                  }}
                >
                  {request.isPending ? "Sending…" : "Add emoji"}
                </Button>
              </div>
            </div>
            {nameProblem ? (
              <p id="emoji-name-problem" className="mt-2 text-sm text-destructive">
                {nameProblem}
              </p>
            ) : null}
            {blocker && server ? <p className="mt-3 rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">{blocker}</p> : null}
          </Panel>
        ) : null}

        <Panel className="overflow-hidden">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-3 md:px-5">
            <h2 className="font-semibold">In this server</h2>
            <p className="text-sm text-muted-foreground">
              {still} of {slots} still · {moving} of {slots} moving
            </p>
          </div>
          {tools.isPending && server ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">Loading…</p>
          ) : tools.isError ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">The emojis didn't load. Please reload the page.</p>
          ) : emojis.length === 0 ? (
            <EmptyState icon={Smile} title="No emojis yet" hint="Emojis you add here or in Discord show up once your bot sends its next update." />
          ) : (
            <ul className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2 md:p-5 lg:grid-cols-3 xl:grid-cols-4">
              {emojis.map((emoji) => (
                <li
                  key={emoji.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border bg-background py-1.5 pl-3 pr-1.5"
                >
                  {emoji.url ? (
                    <img src={emoji.url} alt="" loading="lazy" width={32} height={32} className="size-8 object-contain" />
                  ) : (
                    <span className="size-8 rounded bg-muted" />
                  )}
                  <span className="min-w-0 truncate text-sm" title={emoji.name}>
                    {emoji.name}
                  </span>
                  {canEdit ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 text-muted-foreground"
                      aria-label={`Remove ${emoji.name}`}
                      disabled={Boolean(blocker) || waiting.has(emoji.name)}
                      onClick={() => setRemoving(emoji)}
                    >
                      <Trash2 />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <ToolActivity actions={tools.data?.actions ?? []} kinds={["emoji_add", "emoji_remove"]} />
      </div>

      <AlertDialog open={removing !== null} onOpenChange={(open) => (open ? null : setRemoving(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The emoji disappears from your server for everyone. Messages that used it keep showing it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (removing) request.mutate({ kind: "emoji_remove", id: removing.id, name: removing.name });
                setRemoving(null);
              }}
            >
              Remove emoji
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
