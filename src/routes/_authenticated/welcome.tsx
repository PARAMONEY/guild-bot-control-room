import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ImageIcon, Pencil, RefreshCw } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { DirectoryProvider, IdPicker, isDiscordId } from "@/components/dashboard/id-picker";
import { DraftIssues, DraftStatus, SaveBar, useModuleDraft } from "@/components/dashboard/module-draft";
import { PageHeader, Panel } from "@/components/dashboard/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { requestCardPreview } from "@/lib/cards.functions";
import { cardPreviewQuery, useBotConnected, useCanEdit, useDashboard } from "@/lib/dashboard-queries";
import type { JsonObject } from "@/lib/settings-schema";
import { getAt, setAt } from "@/lib/settings-tools";
import { cn } from "@/lib/utils";
import {
  CARD_FONTS,
  CARD_MODULE,
  CARD_PRESETS,
  CARD_RANGES,
  CARD_TARGETS,
  CARD_TEXT_LIMITS,
  CARD_VARIABLES,
  cardFromPreset,
  cardNumber,
  cardString,
  clampCardNumber,
  readCard,
  setTextColor,
  setTextFont,
  setTitleColor,
  setTitleFont,
  titleFont,
  writeCard,
  type CardNumber,
  type CardTarget,
  type CardText,
} from "@/lib/welcome-cards";

export const Route = createFileRoute("/_authenticated/welcome")({
  head: () => ({
    meta: [
      { title: "Welcome & Leave · Bot Dashboard" },
      { name: "description", content: "Choose what your bot sends when someone joins or leaves, and design the welcome card." },
      { property: "og:title", content: "Welcome & Leave · Bot Dashboard" },
      { property: "og:description", content: "Choose what your bot sends when someone joins or leaves, and design the welcome card." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WelcomePage,
});

function WelcomePage() {
  const draft = useModuleDraft(CARD_MODULE);
  const { snapshot } = useDashboard();
  const canEdit = useCanEdit();

  return (
    <>
      <PageHeader
        title="Welcome & Leave"
        description="What your bot sends when someone joins or leaves: a designed message, or a picture card with their name and avatar."
        action={<DraftStatus draft={draft} />}
      />
      <DraftIssues draft={draft} />
      {draft.loading ? (
        <Panel className="p-8 text-center text-sm text-muted-foreground">Loading…</Panel>
      ) : draft.failed || !draft.detail ? (
        <Panel className="p-8 text-center text-sm text-muted-foreground">These settings didn't load. Please reload the page.</Panel>
      ) : (
        <DirectoryProvider value={{ channels: snapshot?.channels ?? [], roles: snapshot?.roles ?? [] }}>
          <Tabs defaultValue="welcome">
            <TabsList className="mb-4 h-auto flex-wrap justify-start">
              {CARD_TARGETS.map((target) => (
                <TabsTrigger key={target.key} value={target.key}>
                  {target.label}
                </TabsTrigger>
              ))}
            </TabsList>
            {CARD_TARGETS.map((target) => (
              <TabsContent key={target.key} value={target.key} className="mt-0">
                <fieldset disabled={!canEdit} className="min-w-0 space-y-4">
                  <TargetEditor target={target} document={draft.value} onChange={draft.change} />
                </fieldset>
              </TabsContent>
            ))}
          </Tabs>
        </DirectoryProvider>
      )}
      <SaveBar draft={draft} />
    </>
  );
}

function TargetEditor({
  target,
  document,
  onChange,
}: {
  target: CardTarget;
  document: JsonObject;
  onChange: (next: JsonObject) => void;
}) {
  const { server } = Route.useSearch();
  const path = [...target.path];
  const enabled = getAt(document, [...path, "Enabled"]) === true;
  const channelValue = getAt(document, [...path, "ChannelID"]);
  const channels = Array.isArray(channelValue) ? channelValue.filter((id): id is string => typeof id === "string" && isDiscordId(id)) : [];
  const card = readCard(document, target);
  const cardOn = card["Enabled"] === true;
  const setCard = (next: JsonObject) => onChange(writeCard(document, target, next));
  const noun = target.kind === "leave" ? "leaves" : "joins";

  return (
    <>
      <Panel className="p-4 md:p-5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
          <div className="min-w-0">
            <Label htmlFor={`${target.key}-enabled`} className="text-base font-semibold">
              {target.key === "welcomeDm" ? "Send a private message to new members" : `Send a message when someone ${noun}`}
            </Label>
            <p className="mt-1 text-sm text-muted-foreground">
              {cardOn
                ? "Your bot sends the picture card below. Switch the card off to send the designed message instead."
                : "Your bot sends the designed message. Switch the card on below to send a picture instead."}
            </p>
          </div>
          <Switch
            id={`${target.key}-enabled`}
            checked={enabled}
            onCheckedChange={(checked) => onChange(setAt(document, [...path, "Enabled"], checked))}
          />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          {target.hasChannel ? (
            <div className="min-w-0 space-y-1.5">
              <p className="text-sm font-medium">Channel</p>
              <IdPicker
                label={`channel for the ${target.label.toLowerCase()}`}
                kind="channel"
                values={channels}
                multiple={false}
                onChange={(values) => onChange(setAt(document, [...path, "ChannelID"], values.length > 0 ? values : ["CHANNEL_ID"]))}
              />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Goes straight to the new member; members who closed their DMs don't get it.</p>
          )}
          <Button asChild variant="outline">
            <Link to="/settings/$module" params={{ module: CARD_MODULE }} search={{ ...(server ? { server } : {}), section: target.section }}>
              <Pencil />
              Edit message design
            </Link>
          </Button>
        </div>
      </Panel>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <Panel className="divide-y divide-border">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 p-4 md:p-5">
            <div className="min-w-0">
              <Label htmlFor={`${target.key}-card`} className="text-base font-semibold">
                Picture card
              </Label>
              <p className="mt-1 text-sm text-muted-foreground">A drawn picture with the member's name and avatar, sent instead of the message.</p>
            </div>
            <Switch id={`${target.key}-card`} checked={cardOn} onCheckedChange={(checked) => setCard({ ...card, Enabled: checked })} />
          </div>

          <Group title="Start from a design" hint="Picking one replaces the colours, sizes and words below.">
            <div className="grid grid-cols-2 gap-3 sm:col-span-2 2xl:grid-cols-4">
              {CARD_PRESETS.map((preset) => {
                const active = card["Preset"] === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCard(cardFromPreset(target.kind, preset.id, cardOn))}
                    className={cn(
                      "min-w-0 overflow-hidden rounded-lg border text-left transition-colors disabled:opacity-60",
                      active ? "border-primary ring-1 ring-primary" : "border-border hover:border-muted-foreground/50",
                    )}
                  >
                    <span
                      className="block h-12"
                      style={{ backgroundImage: `linear-gradient(135deg, ${preset.swatch[0]} 55%, ${preset.swatch[1]})` }}
                    />
                    <span className="block px-3 py-2">
                      <span className="block truncate text-sm font-medium">{preset.name}</span>
                      <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{preset.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </Group>

          <Group title="Words" hint={`Your bot fills in: ${CARD_VARIABLES.map((name) => `{${name}}`).join(" ")}`}>
            <TextSetting card={card} name="Title" label="First line" onChange={setCard} />
            <TextSetting card={card} name="Subtitle" label="Second line" onChange={setCard} />
            <TextSetting card={card} name="Footer" label="Small line" onChange={setCard} />
            <TextSetting card={card} name="Time" label="Time line" placeholder="{dateTime}" onChange={setCard} />
            <TextSetting card={card} name="Content" label="Text above the card" placeholder="{userMention}" multiline onChange={setCard} />
          </Group>

          <Group title="Text look">
            <ChoiceSetting label="First line font" value={titleFont(card)} choices={CARD_FONTS} onChange={(font) => setCard(setTitleFont(card, font))} />
            <ChoiceSetting label="Other lines font" value={cardString(card, "Font")} choices={CARD_FONTS} onChange={(font) => setCard(setTextFont(card, font))} />
            <ColorSetting label="First line colour" value={cardString(card, "TextColor")} onChange={(color) => setCard(setTitleColor(card, color))} />
            <ColorSetting label="Other lines colour" value={cardString(card, "SubtitleColor")} onChange={(color) => setCard(setTextColor(card, color))} />
            <NumberSetting card={card} name="TitleSize" label="First line size" onChange={setCard} />
            <NumberSetting card={card} name="SubtitleSize" label="Second line size" onChange={setCard} />
            <NumberSetting card={card} name="FooterSize" label="Small line size" onChange={setCard} />
            <NumberSetting card={card} name="TimeSize" label="Time line size" onChange={setCard} />
          </Group>

          <Group title="Background">
            <ColorSetting label="Background colour" value={cardString(card, "BackgroundColor")} onChange={(color) => setCard({ ...card, BackgroundColor: color })} />
            <ColorSetting label="Second colour" value={cardString(card, "GradientColor")} onChange={(color) => setCard({ ...card, GradientColor: color })} />
            <ColorSetting label="Accent colour" value={cardString(card, "AccentColor")} onChange={(color) => setCard({ ...card, AccentColor: color })} />
            <Setting label="Background picture" id={`${target.key}-background`} wide>
              <Input
                id={`${target.key}-background`}
                type="url"
                inputMode="url"
                placeholder="https://… (leave empty for the design's own background)"
                value={cardString(card, "BackgroundImage")}
                onChange={(event) => setCard({ ...card, BackgroundImage: event.target.value.trim() })}
              />
            </Setting>
            {cardString(card, "BackgroundImage") ? (
              <>
                <ChoiceSetting
                  label="Picture fit"
                  value={cardString(card, "BackgroundFit")}
                  choices={[
                    { id: "cover", name: "Fill the card" },
                    { id: "contain", name: "Show the whole picture" },
                    { id: "stretch", name: "Stretch" },
                  ]}
                  onChange={(fit) => setCard({ ...card, BackgroundFit: fit })}
                />
                <NumberSetting card={card} name="BackgroundX" label="Picture position, left to right" onChange={setCard} />
                <NumberSetting card={card} name="BackgroundY" label="Picture position, top to bottom" onChange={setCard} />
                <NumberSetting card={card} name="OverlayOpacity" label="Darken the picture" onChange={setCard} />
              </>
            ) : null}
          </Group>

          <Group title="Member picture">
            <Setting label="Show the member's avatar" id={`${target.key}-avatar`}>
              <Switch
                id={`${target.key}-avatar`}
                checked={card["AvatarEnabled"] === true}
                onCheckedChange={(checked) => setCard({ ...card, AvatarEnabled: checked })}
              />
            </Setting>
            {card["AvatarEnabled"] === true ? (
              <>
                <ChoiceSetting
                  label="Shape"
                  value={cardString(card, "AvatarShape")}
                  choices={[
                    { id: "circle", name: "Circle" },
                    { id: "rounded", name: "Rounded square" },
                    { id: "square", name: "Square" },
                  ]}
                  onChange={(shape) => setCard({ ...card, AvatarShape: shape })}
                />
                <NumberSetting card={card} name="AvatarSize" label="Size" onChange={setCard} />
                <NumberSetting card={card} name="AvatarBorderWidth" label="Border width" onChange={setCard} />
                <ColorSetting
                  label="Border colour"
                  value={cardString(card, "AvatarBorderColor")}
                  emptyLabel="Same as accent"
                  onChange={(color) => setCard({ ...card, AvatarBorderColor: color })}
                />
                <NumberSetting card={card} name="AvatarShadowBlur" label="Shadow" onChange={setCard} />
              </>
            ) : null}
          </Group>

          <Group title="Card size">
            <NumberSetting card={card} name="Width" label="Width" onChange={setCard} />
            <NumberSetting card={card} name="Height" label="Height" onChange={setCard} />
            <NumberSetting card={card} name="BorderRadius" label="Rounded corners" onChange={setCard} />
            <NumberSetting card={card} name="Padding" label="Space around the edge" onChange={setCard} />
          </Group>
        </Panel>

        <CardPreviewPanel target={target} card={card} />
      </div>
    </>
  );
}

function CardPreviewPanel({ target, card }: { target: CardTarget; card: JsonObject }) {
  const { snapshot } = useDashboard();
  const server = snapshot?.guildId ?? null;
  const canEdit = useCanEdit();
  const connected = useBotConnected();
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [drawn, setDrawn] = useState<string | null>(null);

  const ask = useServerFn(requestCardPreview);
  const request = useMutation({
    mutationFn: () => ask({ data: { server: server ?? "", target: target.key, design: card } }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setPreviewId(result.id);
      setDrawn(JSON.stringify(card));
    },
    onError: () => toast.error("Couldn't ask your bot for a preview. Please try again."),
  });
  const preview = useQuery({
    ...cardPreviewQuery(previewId ?? ""),
    enabled: previewId !== null,
    refetchInterval: (query) => (query.state.data?.state === "waiting" ? 3_000 : false),
  });

  const result = previewId ? preview.data : null;
  const waiting = request.isPending || (previewId !== null && (!result || result.state === "waiting"));
  const reason = !server
    ? "The preview is drawn by your bot, so it appears once your bot is connected. You can already design and save the card."
    : !connected
      ? "Your bot is offline right now, so it can't draw a preview. You can still design and save the card."
      : null;
  const stale = drawn !== null && drawn !== JSON.stringify(card);
  const ratio = `${cardNumber(card, "Width")} / ${cardNumber(card, "Height")}`;

  return (
    <Panel className="p-4 md:p-5 xl:sticky xl:top-6">
      <h2 className="font-semibold">Preview</h2>
      <p className="mt-1 text-sm text-muted-foreground">Drawn by your bot exactly as members will get it, with the bot standing in for the member.</p>
      <div className="mt-4 grid place-items-center overflow-hidden rounded-lg border border-border bg-muted/40" style={{ aspectRatio: ratio }}>
        {result?.image ? (
          <img src={result.image} alt={`Preview of the ${target.label.toLowerCase()} card`} className={cn("size-full object-contain", stale && "opacity-50")} />
        ) : (
          <div className="flex flex-col items-center gap-2 p-6 text-center text-sm text-muted-foreground">
            <ImageIcon className="size-6" aria-hidden />
            {waiting ? "Your bot is drawing the card…" : "No preview yet"}
          </div>
        )}
      </div>
      <div className="mt-3 space-y-2 text-sm" aria-live="polite">
        {result?.state === "failed" ? <p className="rounded-md bg-destructive/10 px-3 py-2 text-destructive">{result.message || "Your bot couldn't draw this card."}</p> : null}
        {result?.state === "unanswered" ? (
          <p className="rounded-md bg-warning/10 px-3 py-2 text-warning">Your bot didn't answer. Check that it is online and has the newest add-on file.</p>
        ) : null}
        {result?.warnings.map((warning) => (
          <p key={warning} className="rounded-md bg-warning/10 px-3 py-2 text-warning">
            {warning}
          </p>
        ))}
        {stale && result?.image ? <p className="text-muted-foreground">You changed the design since this was drawn.</p> : null}
        {reason ? <p className="rounded-md bg-muted px-3 py-2 text-muted-foreground">{reason}</p> : null}
      </div>
      {canEdit ? (
        <Button type="button" className="mt-4 w-full" disabled={Boolean(reason) || waiting} onClick={() => request.mutate()}>
          <RefreshCw className={cn(waiting && "animate-spin motion-reduce:animate-none")} />
          {waiting ? "Drawing…" : result?.image ? "Draw again" : "Draw preview"}
        </Button>
      ) : null}
    </Panel>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="p-4 md:p-5">
      <h3 className="text-sm font-semibold">{title}</h3>
      {hint ? <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
      <div className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function Setting({ label, id, wide, children }: { label: string; id: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn("min-w-0 space-y-1.5", wide && "sm:col-span-2")}>
      <Label htmlFor={id} className="text-sm text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

const idOf = (label: string) => `card-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

function TextSetting({
  card,
  name,
  label,
  placeholder,
  multiline,
  onChange,
}: {
  card: JsonObject;
  name: CardText;
  label: string;
  placeholder?: string;
  multiline?: boolean;
  onChange: (next: JsonObject) => void;
}) {
  const id = idOf(label);
  const shared = {
    id,
    value: cardString(card, name),
    maxLength: CARD_TEXT_LIMITS[name],
    ...(placeholder ? { placeholder } : {}),
  };
  return (
    <Setting label={label} id={id} wide={Boolean(multiline)}>
      {multiline ? (
        <Textarea {...shared} rows={2} onChange={(event) => onChange({ ...card, [name]: event.target.value })} />
      ) : (
        <Input {...shared} onChange={(event) => onChange({ ...card, [name]: event.target.value.replace(/[\r\n]/g, " ") })} />
      )}
    </Setting>
  );
}

function NumberSetting({
  card,
  name,
  label,
  onChange,
}: {
  card: JsonObject;
  name: CardNumber;
  label: string;
  onChange: (next: JsonObject) => void;
}) {
  const id = idOf(label);
  const [min, max] = CARD_RANGES[name];
  const value = cardNumber(card, name);
  const set = (next: number) => onChange({ ...card, [name]: clampCardNumber(name, next) });
  return (
    <Setting label={label} id={id}>
      <div className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-3">
        <Slider aria-label={label} min={min} max={max} step={1} value={[value]} onValueChange={(values) => set(values[0] ?? value)} />
        <Input id={id} type="number" inputMode="numeric" min={min} max={max} value={value} onChange={(event) => set(Number(event.target.value))} />
      </div>
    </Setting>
  );
}

function ColorSetting({
  label,
  value,
  emptyLabel,
  onChange,
}: {
  label: string;
  value: string;
  /** Shown when no colour is set; such a setting may be cleared again. */
  emptyLabel?: string;
  onChange: (next: string) => void;
}) {
  const id = idOf(label);
  const valid = /^#[0-9a-f]{6}$/i.test(value);
  return (
    <Setting label={label} id={id}>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="color"
          value={valid ? value : "#ffffff"}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
          className="size-9 shrink-0 cursor-pointer rounded-md border border-border bg-transparent p-0.5 disabled:cursor-not-allowed"
        />
        <span className="min-w-0 truncate font-mono text-sm">{valid ? value.toUpperCase() : (emptyLabel ?? "Not set")}</span>
        {emptyLabel && valid ? (
          <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={() => onChange("")}>
            Clear
          </Button>
        ) : null}
      </div>
    </Setting>
  );
}

function ChoiceSetting({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: string;
  choices: readonly { id: string; name: string }[];
  onChange: (next: string) => void;
}) {
  const id = idOf(label);
  return (
    <Setting label={label} id={id}>
      <Select value={choices.some((choice) => choice.id === value) ? value : ""} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent>
          {choices.map((choice) => (
            <SelectItem key={choice.id} value={choice.id}>
              {choice.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Setting>
  );
}

