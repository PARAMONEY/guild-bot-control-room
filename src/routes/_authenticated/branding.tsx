import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ImageUp, Save, Trash2 } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { ApplyIssues, ApplyStatus } from "@/components/dashboard/apply-status";
import { ConnectPrompt, PageHeader, Panel } from "@/components/dashboard/ui";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { saveBrandImage, saveBranding } from "@/lib/customize.functions";
import {
  brandImagesQuery,
  customizationQuery,
  useBotConnected, useCanEdit,
  useDashboard,
} from "@/lib/dashboard-queries";
import { resizeImage } from "@/lib/image-resize";
import {
  ACTIVITY_TYPES,
  STATUSES,
  brandingSchema,
  type Branding,
  type ImageKind,
} from "@/lib/settings-schema";

export const Route = createFileRoute("/_authenticated/branding")({
  head: () => ({
    meta: [
      { title: "Branding · Bot Dashboard" },
      { name: "description", content: "Give your bot its own name, picture, status and colour." },
      { property: "og:title", content: "Branding · Bot Dashboard" },
      { property: "og:description", content: "Give your bot its own name, picture, status and colour." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BrandingPage,
});

const UNCHANGED = "unchanged";
const statusLabels: Record<(typeof STATUSES)[number], string> = {
  online: "Online",
  idle: "Idle",
  dnd: "Do not disturb",
  invisible: "Invisible",
};
const activityLabels: Record<(typeof ACTIVITY_TYPES)[number], string> = {
  playing: "Playing …",
  watching: "Watching …",
  listening: "Listening to …",
  competing: "Competing in …",
  custom: "Custom status",
};

function Card({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <Panel className="p-5">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
      <div className="mt-5 space-y-4">{children}</div>
    </Panel>
  );
}

function FieldRow({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function BrandingPage() {
  const { snapshot } = useDashboard();
  const customization = useSuspenseQuery(customizationQuery).data;
  const images = useQuery(brandImagesQuery).data;
  const queryClient = useQueryClient();
  const connected = useBotConnected();
  const canEdit = useCanEdit();
  const bot = snapshot?.bot ?? null;

  const [draft, setDraft] = useState<{ branding: Branding; nickname: string } | null>(null);
  const stored = { branding: customization.branding, nickname: customization.nickname ?? "" };
  const form = draft ?? stored;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(stored);
  const set = (patch: Partial<Branding>) => setDraft({ ...form, branding: { ...form.branding, ...patch } });

  const save = useServerFn(saveBranding);
  const saveMutation = useMutation({
    mutationFn: (input: { branding: Branding; nickname: string }) =>
      save({ data: { branding: input.branding, nickname: input.nickname || null } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: customizationQuery.queryKey });
      setDraft(null);
      toast.success("Branding saved");
    },
    onError: () => toast.error("Couldn't save. Please try again."),
  });

  const saveImage = useServerFn(saveBrandImage);
  const imageMutation = useMutation({
    mutationFn: async (input: { kind: ImageKind; file: File | null }) => {
      const dataUrl = input.file ? await resizeImage(input.file, input.kind) : null;
      return saveImage({ data: { kind: input.kind, dataUrl } });
    },
    onSuccess: async (_result, input) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: brandImagesQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: customizationQuery.queryKey }),
      ]);
      toast.success(input.file ? "Picture saved" : "Picture removed");
    },
    onError: () => toast.error("That picture couldn't be used. Try a PNG or JPG."),
  });

  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);
  const pick = (kind: ImageKind) => (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) imageMutation.mutate({ kind, file });
  };

  function submit() {
    const parsed = brandingSchema.safeParse(form.branding);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please check the fields");
      return;
    }
    saveMutation.mutate({ branding: parsed.data, nickname: form.nickname.trim() });
  }

  const avatar = images?.avatar ?? bot?.avatarUrl ?? null;
  const shownName = form.branding.username || bot?.username || "Your bot";

  return (
    <>
      <PageHeader
        title="Branding"
        description="Make the bot yours: its name, pictures, status and colour."
        action={
          <ApplyStatus
            changedAt={customization.brandingChangedAt}
            report={customization.reports.branding}
            connected={connected}
          />
        }
      />
      {!snapshot ? <ConnectPrompt /> : null}
      <ApplyIssues changedAt={customization.brandingChangedAt} report={customization.reports.branding} />
      {bot && !bot.control ? (
        <div className="mb-4 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-muted-foreground">
          Another dashboard add-on is installed in your bot and owns its module settings and command
          switches. Name, pictures, status and nickname still work from here.
        </div>
      ) : null}

      <fieldset disabled={!canEdit} className="min-w-0">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Identity" hint="How your bot appears everywhere on Discord. Discord allows about two name changes per hour.">
          <div className="overflow-hidden rounded-xl border border-border">
            <div
              className="h-24 bg-muted bg-cover bg-center"
              style={images?.banner ? { backgroundImage: `url(${images.banner})` } : undefined}
            />
            <div className="flex items-end gap-3 px-4 pb-4">
              <Avatar className="-mt-8 size-16 shrink-0 border-4 border-card">
                {avatar ? <AvatarImage src={avatar} alt="" /> : null}
                <AvatarFallback className="bg-muted text-lg">{shownName.slice(0, 1).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 pb-1">
                <p className="truncate font-semibold">{shownName}</p>
                <p className="truncate text-xs text-muted-foreground">Preview</p>
              </div>
            </div>
          </div>
          <input ref={avatarInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pick("avatar")} />
          <input ref={bannerInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pick("banner")} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={imageMutation.isPending} onClick={() => avatarInput.current?.click()}>
              <ImageUp />
              Upload avatar
            </Button>
            <Button type="button" variant="outline" disabled={imageMutation.isPending} onClick={() => bannerInput.current?.click()}>
              <ImageUp />
              Upload banner
            </Button>
            {customization.hasAvatar ? (
              <Button type="button" variant="ghost" disabled={imageMutation.isPending} onClick={() => imageMutation.mutate({ kind: "avatar", file: null })}>
                <Trash2 />
                Remove avatar
              </Button>
            ) : null}
            {customization.hasBanner ? (
              <Button type="button" variant="ghost" disabled={imageMutation.isPending} onClick={() => imageMutation.mutate({ kind: "banner", file: null })}>
                <Trash2 />
                Remove banner
              </Button>
            ) : null}
          </div>
          <FieldRow id="bot-name" label="Bot name">
            <Input
              id="bot-name"
              maxLength={32}
              placeholder={bot?.username || "Leave empty to keep the current name"}
              value={form.branding.username ?? ""}
              onChange={(e) => set({ username: e.target.value })}
            />
          </FieldRow>
          <FieldRow id="bot-nickname" label="Nickname in your servers">
            <Input
              id="bot-nickname"
              maxLength={32}
              placeholder="Leave empty for no nickname"
              value={form.nickname}
              onChange={(e) => setDraft({ ...form, nickname: e.target.value })}
            />
          </FieldRow>
          <FieldRow id="bot-about" label="About me">
            <Textarea
              id="bot-about"
              rows={3}
              maxLength={400}
              placeholder="Shown on the bot's profile"
              value={form.branding.description ?? ""}
              onChange={(e) => set({ description: e.target.value })}
            />
          </FieldRow>
        </Card>

        <div className="space-y-4">
          <Card title="Status" hint="What members see next to the bot's name. Activities set up on the Bot Activity page are shown instead of this one.">
            <FieldRow id="bot-status" label="Presence">
              <Select
                value={form.branding.status ?? UNCHANGED}
                onValueChange={(v) => set({ status: STATUSES.find((s) => s === v) ?? null })}
              >
                <SelectTrigger id="bot-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNCHANGED}>Leave as it is</SelectItem>
                  {STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {statusLabels[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FieldRow>
            <FieldRow id="bot-activity-type" label="Activity">
              <Select
                value={form.branding.activityType ?? UNCHANGED}
                onValueChange={(v) => set({ activityType: ACTIVITY_TYPES.find((a) => a === v) ?? null })}
              >
                <SelectTrigger id="bot-activity-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNCHANGED}>No activity from the dashboard</SelectItem>
                  {ACTIVITY_TYPES.map((a) => (
                    <SelectItem key={a} value={a}>
                      {activityLabels[a]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FieldRow>
            <FieldRow id="bot-activity-text" label="Activity text">
              <Input
                id="bot-activity-text"
                maxLength={128}
                placeholder="e.g. over your server"
                value={form.branding.activityText ?? ""}
                onChange={(e) => set({ activityText: e.target.value })}
              />
            </FieldRow>
          </Card>

          <Card
            title="Brand colour"
            hint="Used for the accent of the bot's messages that follow its theme colour. Built-in messages outside the module settings keep the colour from the bot's own files."
          >
            <div className="flex items-center gap-3">
              <input
                type="color"
                aria-label="Pick brand colour"
                value={/^#[0-9a-fA-F]{6}$/.test(form.branding.brandColor ?? "") ? (form.branding.brandColor ?? "#1769ff") : "#1769ff"}
                onChange={(e) => set({ brandColor: e.target.value })}
                className="size-10 shrink-0 cursor-pointer rounded-md border border-input bg-transparent p-1"
              />
              <Input
                aria-label="Brand colour"
                placeholder="#1769FF — empty keeps the bot's own colour"
                value={form.branding.brandColor ?? ""}
                onChange={(e) => set({ brandColor: e.target.value })}
              />
            </div>
          </Card>
        </div>
      </div>
      </fieldset>

      {canEdit ? (
      <div className="sticky bottom-0 -mx-4 mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-background/90 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
        {dirty ? (
          <Button variant="ghost" disabled={saveMutation.isPending} onClick={() => setDraft(null)}>
            Discard changes
          </Button>
        ) : null}
        <Button disabled={!dirty || saveMutation.isPending} onClick={submit}>
          <Save />
          Save branding
        </Button>
      </div>
      ) : null}
    </>
  );
}
