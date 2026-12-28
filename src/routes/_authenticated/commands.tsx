import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Lock, Search, TerminalSquare } from "lucide-react";
import { toast } from "sonner";

import { ConnectPrompt, EmptyState, PageHeader, Panel } from "@/components/dashboard/ui";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { setCommandEnabled } from "@/lib/customize.functions";
import { customizationQuery, useCanEdit, useDashboard } from "@/lib/dashboard-queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/commands")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const q = search["q"];
    return typeof q === "string" && q.length > 0 ? { q: q.slice(0, 60) } : {};
  },
  head: () => ({
    meta: [
      { title: "Commands · Bot Dashboard" },
      { name: "description", content: "Every command your bot offers. Switch any of them on or off." },
      { property: "og:title", content: "Commands · Bot Dashboard" },
      { property: "og:description", content: "Every command your bot offers. Switch any of them on or off." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CommandsPage,
});

function CommandsPage() {
  const { snapshot } = useDashboard();
  const canEdit = useCanEdit();
  const customization = useSuspenseQuery(customizationQuery).data;
  const queryClient = useQueryClient();
  const { q } = Route.useSearch();
  const navigate = Route.useNavigate();
  const term = (q ?? "").trim().toLowerCase();

  // The live bot's list wins; before it connects we show the bot's standard commands.
  const all = snapshot && snapshot.commands.length > 0 ? snapshot.commands : customization.commands;
  const disabled = new Set(customization.disabledCommands);
  const commands = all.filter(
    (c) =>
      term === "" ||
      c.name.toLowerCase().includes(term) ||
      c.description.toLowerCase().includes(term) ||
      c.subcommands.some((s) => s.toLowerCase().includes(term)),
  );

  const toggle = useServerFn(setCommandEnabled);
  const mutation = useMutation({
    mutationFn: (input: { name: string; enabled: boolean }) => toggle({ data: input }),
    onSuccess: async (_result, input) => {
      await queryClient.invalidateQueries({ queryKey: customizationQuery.queryKey });
      toast.success(`/${input.name} switched ${input.enabled ? "on" : "off"}`);
    },
    onError: () => toast.error("Couldn't change that command. Please try again."),
  });

  return (
    <>
      <PageHeader
        title="Commands"
        description={`${all.length} commands · ${disabled.size} switched off. Members who try a switched-off command are told it's disabled.`}
      />
      {!snapshot ? <ConnectPrompt /> : null}
      <div className="relative mb-4 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Search commands"
          placeholder="Search commands"
          className="pl-9"
          value={q ?? ""}
          onChange={(e) => {
            const value = e.target.value;
            void navigate({
              to: ".",
              replace: true,
              search: (prev) => {
                const { q: _old, ...rest } = prev;
                return value ? { ...rest, q: value } : rest;
              },
            });
          }}
        />
      </div>
      {commands.length === 0 ? (
        <Panel>
          <EmptyState icon={TerminalSquare} title="No commands found" hint="Try a different search." />
        </Panel>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {commands.map((c) => {
            const enabled = !disabled.has(c.name);
            return (
              <Panel key={c.name} className={cn("p-4 transition-opacity", !enabled && "opacity-60")}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <p className="truncate font-mono text-sm font-medium text-primary-glow">/{c.name}</p>
                  {c.locked ? (
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      <Lock className="size-3.5" />
                      Always on
                    </span>
                  ) : (
                    <Switch
                      aria-label={`Enable /${c.name}`}
                      checked={enabled}
                      disabled={mutation.isPending || !canEdit}
                      onCheckedChange={(next) => mutation.mutate({ name: c.name, enabled: next })}
                    />
                  )}
                </div>
                <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                  {c.description || "No description"}
                </p>
                {c.subcommands.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {c.subcommands.slice(0, 8).map((s) => (
                      <span key={s} className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                        {s}
                      </span>
                    ))}
                    {c.subcommands.length > 8 ? (
                      <span className="px-1 text-xs text-muted-foreground">+{c.subcommands.length - 8}</span>
                    ) : null}
                  </div>
                ) : null}
              </Panel>
            );
          })}
        </div>
      )}
    </>
  );
}
