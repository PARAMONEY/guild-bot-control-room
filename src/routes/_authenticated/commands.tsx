import { createFileRoute } from "@tanstack/react-router";
import { Search, TerminalSquare } from "lucide-react";

import { ConnectPrompt, EmptyState, PageHeader, Panel } from "@/components/dashboard/ui";
import { Input } from "@/components/ui/input";
import { useDashboard } from "@/lib/dashboard-queries";

export const Route = createFileRoute("/_authenticated/commands")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const q = search["q"];
    return typeof q === "string" && q.length > 0 ? { q: q.slice(0, 60) } : {};
  },
  head: () => ({
    meta: [
      { title: "Commands · Bot Dashboard" },
      { name: "description", content: "Every command your bot offers, with a quick search." },
      { property: "og:title", content: "Commands · Bot Dashboard" },
      { property: "og:description", content: "Every command your bot offers, with a quick search." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CommandsPage,
});

function CommandsPage() {
  const { snapshot } = useDashboard();
  const { q } = Route.useSearch();
  const navigate = Route.useNavigate();
  const term = (q ?? "").trim().toLowerCase();

  const commands = (snapshot?.commands ?? []).filter(
    (c) =>
      term === "" ||
      c.name.toLowerCase().includes(term) ||
      c.description.toLowerCase().includes(term) ||
      c.subcommands.some((s) => s.toLowerCase().includes(term)),
  );

  return (
    <>
      <PageHeader
        title="Commands"
        description={snapshot ? `${snapshot.commands.length} commands available in your bot.` : "Every command your bot offers."}
      />
      {!snapshot ? (
        <ConnectPrompt />
      ) : (
        <>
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
              {commands.map((c) => (
                <Panel key={c.name} className="p-4">
                  <p className="font-mono text-sm font-medium text-primary-glow">/{c.name}</p>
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
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
