import { createFileRoute } from "@tanstack/react-router";
import { ImageOff, RotateCcw, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { ToolActivity, sendBlocker, useServerTools, useToolRequest, waitingNames } from "@/components/dashboard/tool-requests";
import { DraftIssues, DraftStatus, ModuleSectionEditor, SaveBar, useModuleDraft } from "@/components/dashboard/module-draft";
import { ConnectPrompt, EmptyState, PageHeader, Panel } from "@/components/dashboard/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBotConnected, useCanEdit, useDashboard } from "@/lib/dashboard-queries";
import { prepareBlockedPicture } from "@/lib/image-resize";

export const Route = createFileRoute("/_authenticated/blocked-pictures")({
  head: () => ({
    meta: [
      { title: "Scam Blocker · Bot Dashboard" },
      { name: "description", content: "Pictures your bot deletes on sight, such as scam screenshots. Add your own or switch the standard ones off." },
      { property: "og:title", content: "Scam Blocker · Bot Dashboard" },
      { property: "og:description", content: "Pictures your bot deletes on sight, such as scam screenshots. Add your own or switch the standard ones off." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BlockedPicturesPage,
});

const ALL_KINDS = ["image_block", "image_unblock", "image_restore"] as const;

/** A small label that stays readable on top of any picture. */
function Tag({ children }: { children: string }) {
  return <span className="rounded-full bg-background/85 px-2 py-0.5 text-xs font-medium text-foreground">{children}</span>;
}

function BlockedPicturesPage() {
  const { snapshot } = useDashboard();
  const server = snapshot?.guildId ?? null;
  const canEdit = useCanEdit();
  const connected = useBotConnected();
  const tools = useServerTools(server);
  const draft = useModuleDraft("moderation");
  const blocker = sendBlocker(server, connected, canEdit);

  const [picture, setPicture] = useState<string | null>(null);
  const [name, setName] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const request = useToolRequest(server, () => {
    setPicture(null);
    setName("");
  });

  const data = tools.data;
  const images = data?.images ?? [];
  const waiting = waitingNames(data?.actions ?? [], [...ALL_KINDS]);
  const full = data ? data.filter.custom >= data.filter.limit : false;
  const label = name.trim();

  async function choose(file: File | undefined) {
    if (!file) return;
    try {
      setPicture(await prepareBlockedPicture(file));
      setName((current) => current || file.name.replace(/\.[A-Za-z0-9]+$/, "").slice(0, 80));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That picture couldn't be used.");
    }
  }

  return (
    <>
      <PageHeader
        title="Scam Blocker"
        description="Your bot deletes messages that contain one of these pictures or a close copy — handy against scam screenshots that keep coming back."
        action={<DraftStatus draft={draft} />}
      />
      <DraftIssues draft={draft} />
      {!snapshot ? <ConnectPrompt /> : null}
      <div className="space-y-4">
        {data && !data.filterEnabled ? (
          <Panel className="grid grid-cols-1 items-center gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
            <p className="text-sm leading-relaxed">
              <span className="font-medium">Picture blocking is switched off.</span>{" "}
              <span className="text-muted-foreground">The list below is kept, but nothing is deleted until you turn it on under Settings at the bottom of this page.</span>
            </p>
          </Panel>
        ) : null}

        {canEdit ? (
          <Panel className="p-4 md:p-5">
            <h2 className="font-semibold">Block a picture</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Upload the picture you want gone. Your bot remembers what it looks like, not the file itself.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end">
              <div className="grid size-20 place-items-center overflow-hidden rounded-lg border border-dashed border-border bg-muted/40">
                {picture ? (
                  <img src={picture} alt="Chosen picture" className="size-full object-cover" />
                ) : (
                  <ImageOff className="size-6 text-muted-foreground" aria-hidden />
                )}
              </div>
              <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="picture-name">Label</Label>
                  <Input
                    id="picture-name"
                    value={name}
                    maxLength={80}
                    placeholder="Fake giveaway screenshot"
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="sr-only"
                  aria-label="Picture to block"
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
                  disabled={Boolean(blocker) || !picture || !label || full || request.isPending}
                  onClick={() => {
                    if (picture && label) request.mutate({ kind: "image_block", name: label, image: picture });
                  }}
                >
                  {request.isPending ? "Sending…" : "Block picture"}
                </Button>
              </div>
            </div>
            {full ? (
              <p className="mt-3 rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
                This server already has {data?.filter.limit} pictures of its own. Remove one before adding another.
              </p>
            ) : blocker && server ? (
              <p className="mt-3 rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">{blocker}</p>
            ) : null}
          </Panel>
        ) : null}

        <Panel className="overflow-hidden">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-3 md:px-5">
            <h2 className="font-semibold">The list</h2>
            {data?.filterKnown ? (
              <p className="text-sm text-muted-foreground">
                {data.filter.custom} of {data.filter.limit} of your own
                {data.filter.total > images.length ? ` · showing ${images.length} of ${data.filter.total}` : ""}
              </p>
            ) : null}
          </div>
          {tools.isPending && server ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">Loading…</p>
          ) : tools.isError ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">The pictures didn't load. Please reload the page.</p>
          ) : images.length === 0 ? (
            <EmptyState
              icon={ImageOff}
              title={data?.filterKnown ? "No blocked pictures" : "Waiting for your bot"}
              hint={
                data?.filterKnown
                  ? "Upload a picture above and your bot starts deleting it."
                  : "The list appears once your bot is online with the newest add-on file."
              }
            />
          ) : (
            <ul className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 md:p-5 lg:grid-cols-4 xl:grid-cols-6">
              {images.map((image) => (
                <li key={image.id} className="min-w-0 overflow-hidden rounded-lg border border-border bg-background">
                  <div className="relative aspect-square bg-muted">
                    {image.preview ? (
                      <img
                        src={image.preview}
                        alt={image.name}
                        loading="lazy"
                        className={`size-full object-cover ${image.active ? "" : "opacity-30 grayscale"}`}
                      />
                    ) : null}
                    <div className="absolute left-2 top-2 flex gap-1">
                      {image.starter ? <Tag>Standard</Tag> : null}
                      {!image.active ? <Tag>Off</Tag> : null}
                    </div>
                    {canEdit ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="icon"
                        className="absolute right-2 top-2 size-8 bg-background/85 hover:bg-background"
                        aria-label={image.active ? `Stop blocking ${image.name}` : `Block ${image.name} again`}
                        disabled={Boolean(blocker) || waiting.has(image.name) || request.isPending}
                        onClick={() =>
                          request.mutate({ kind: image.active ? "image_unblock" : "image_restore", id: image.id, name: image.name })
                        }
                      >
                        {image.active ? <Trash2 /> : <RotateCcw />}
                      </Button>
                    ) : null}
                  </div>
                  <p className="truncate px-3 py-2 text-sm" title={image.name}>
                    {image.name}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <ToolActivity actions={data?.actions ?? []} kinds={[...ALL_KINDS]} />

        <div>
          <h2 className="mb-3 font-semibold">Settings</h2>
          <ModuleSectionEditor draft={draft} section="ImageFilter" />
        </div>
      </div>
      <SaveBar draft={draft} />
    </>
  );
}
