import { Link, createFileRoute } from "@tanstack/react-router";
import { Pencil, Send, X } from "lucide-react";
import type { ReactNode } from "react";

import { DirectoryProvider, IdPicker } from "@/components/dashboard/id-picker";
import { DraftIssues, DraftStatus, SaveBar, useModuleDraft } from "@/components/dashboard/module-draft";
import { PageHeader, Panel } from "@/components/dashboard/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useCanEdit, useDashboard } from "@/lib/dashboard-queries";
import { HONEYPOT_ACTIONS, HONEYPOT_PERMISSIONS, permissionLabel, readHoneyPot, storedIds } from "@/lib/honeypot";
import type { JsonObject, JsonValue } from "@/lib/settings-schema";

export const Route = createFileRoute("/_authenticated/honeypot")({
  head: () => ({
    meta: [
      { title: "Honey Pot · Bot Dashboard" },
      { name: "description", content: "Trap channels that catch spam bots: anyone who writes there is punished automatically." },
      { property: "og:title", content: "Honey Pot · Bot Dashboard" },
      { property: "og:description", content: "Trap channels that catch spam bots: anyone who writes there is punished automatically." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HoneyPotPage,
});

function Row({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="grid gap-3 p-4 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] md:gap-6 md:p-5">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{hint}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function HoneyPotPage() {
  const draft = useModuleDraft("moderation");
  const { snapshot } = useDashboard();
  const canEdit = useCanEdit();
  const { server } = Route.useSearch();
  const section = draft.value["HoneyPot"];
  const ready = !draft.loading && !draft.failed && draft.detail && typeof section === "object" && section !== null && !Array.isArray(section);
  const pot = readHoneyPot(draft.value);
  const set = (key: string, value: JsonValue) => {
    if (!ready) return;
    draft.change({ ...draft.value, HoneyPot: { ...(section as JsonObject), [key]: value } });
  };
  const spare = HONEYPOT_PERMISSIONS.filter((item) => !pot.bypassPerms.includes(item));
  const search = server ? { server } : {};

  return (
    <>
      <PageHeader
        title="Honey Pot"
        description="Trap channels that real members leave alone. Spam bots write everywhere, so anyone who posts there is punished automatically."
        action={<DraftStatus draft={draft} />}
      />
      <DraftIssues draft={draft} />
      {draft.loading ? (
        <Panel className="p-8 text-center text-sm text-muted-foreground">Loading…</Panel>
      ) : !ready ? (
        <Panel className="p-8 text-center text-sm text-muted-foreground">These settings didn't load. Please reload the page.</Panel>
      ) : (
        <DirectoryProvider value={{ channels: snapshot?.channels ?? [], roles: snapshot?.roles ?? [] }}>
          <fieldset disabled={!canEdit} className="min-w-0 space-y-4">
            <Panel className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 p-4 md:p-5">
              <div className="min-w-0">
                <Label htmlFor="honeypot-on" className="text-base font-semibold">
                  Honey Pot
                </Label>
                <p className="mt-1 text-sm text-muted-foreground">
                  {pot.enabled
                    ? pot.channels.length > 0
                      ? `On — watching ${pot.channels.length} trap ${pot.channels.length === 1 ? "channel" : "channels"}.`
                      : "On, but no trap channel is chosen yet, so nothing is caught."
                    : "Off — nobody is punished for writing in the trap channels."}
                </p>
              </div>
              <Switch id="honeypot-on" checked={pot.enabled} onCheckedChange={(checked) => set("Enabled", checked)} />
            </Panel>

            <Panel className="divide-y divide-border">
              <Row title="Trap channels" hint="Make a channel only for this, at the top of your server. Without your bot online you can paste a channel's ID.">
                <IdPicker label="trap channels" kind="channel" values={pot.channels} multiple onChange={(values) => set("Channels", storedIds(values))} />
              </Row>
              <Row title="What happens" hint="The message is always deleted. Choose what happens to whoever wrote it.">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="honeypot-action">Punishment</Label>
                    <Select value={pot.action} onValueChange={(value) => set("Action", value)}>
                      <SelectTrigger id="honeypot-action" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {HONEYPOT_ACTIONS.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                        {HONEYPOT_ACTIONS.some((item) => item.value === pot.action) ? null : <SelectItem value={pot.action}>{pot.action}</SelectItem>}
                      </SelectContent>
                    </Select>
                  </div>
                  {pot.action === "Timeout" ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="honeypot-time">Timeout length</Label>
                      <Input id="honeypot-time" value={pot.timeoutTime} maxLength={20} placeholder="5m" onChange={(event) => set("TimeoutTime", event.target.value)} />
                      <p className="text-xs text-muted-foreground">Like 30s, 5m, 2h or 1d.</p>
                    </div>
                  ) : null}
                </div>
              </Row>
              <Row title="Never punished" hint="Staff who may write in the trap channels, by role or by a permission they have.">
                <div className="space-y-3">
                  <IdPicker label="roles that are never punished" kind="role" values={pot.bypassRoles} multiple onChange={(values) => set("BypassRoles", storedIds(values))} />
                  <div className="space-y-1.5">
                    {pot.bypassPerms.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {pot.bypassPerms.map((item) => (
                          <span key={item} className="inline-flex max-w-full items-center gap-1 rounded-md bg-muted py-1 pl-2 pr-1 text-xs">
                            <span className="truncate">{permissionLabel(item)}</span>
                            <button
                              type="button"
                              aria-label={`Remove ${permissionLabel(item)}`}
                              onClick={() => set("BypassPerms", pot.bypassPerms.filter((value) => value !== item))}
                              className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
                            >
                              <X className="size-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : null}
                    {spare.length > 0 ? (
                      <Select value="" onValueChange={(value) => set("BypassPerms", [...pot.bypassPerms, value])}>
                        <SelectTrigger aria-label="Add a permission that is never punished" className="w-full text-muted-foreground">
                          <SelectValue placeholder="Add a permission" />
                        </SelectTrigger>
                        <SelectContent>
                          {spare.map((item) => (
                            <SelectItem key={item} value={item}>
                              {permissionLabel(item)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : null}
                  </div>
                </div>
              </Row>
              <Row title="Log channels" hint="Where your bot reports each catch. Leave empty for no reports.">
                <IdPicker label="log channels" kind="channel" values={pot.logChannels} multiple onChange={(values) => set("LogsChannelID", storedIds(values))} />
              </Row>
            </Panel>

            <Panel className="divide-y divide-border">
              <Row title="Warning text" hint="The words after “Your message will be deleted and …” in the warning. Empty uses the standard wording for the punishment.">
                <Textarea
                  aria-label="Warning text"
                  rows={2}
                  maxLength={1000}
                  value={pot.consequenceText}
                  placeholder="you will be timed out"
                  onChange={(event) => set("ConsequenceText", event.target.value)}
                />
              </Row>
              <Row title="Warning in the channels" hint="Post the warning in the trap channels so nobody writes there by accident. Save your changes first.">
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline">
                    <Link to="/panels" search={search}>
                      <Send />
                      Post the warning
                    </Link>
                  </Button>
                  <Button asChild variant="ghost">
                    <Link to="/settings/$module" params={{ module: "moderation" }} search={{ ...search, section: "HoneyPot" }}>
                      <Pencil />
                      Edit warning and log design
                    </Link>
                  </Button>
                </div>
              </Row>
            </Panel>
          </fieldset>
        </DirectoryProvider>
      )}
      <SaveBar draft={draft} />
    </>
  );
}

