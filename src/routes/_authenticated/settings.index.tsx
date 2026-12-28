import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronRight, SlidersHorizontal } from "lucide-react";

import { ApplyStatus } from "@/components/dashboard/apply-status";
import { EmptyState, PageHeader, Panel, Pill } from "@/components/dashboard/ui";
import { customizationQuery, useBotConnected } from "@/lib/dashboard-queries";

export const Route = createFileRoute("/_authenticated/settings/")({
  head: () => ({
    meta: [
      { title: "Module Settings · Bot Dashboard" },
      { name: "description", content: "Customize every part of your bot: tickets, moderation, welcome messages, leveling and more." },
      { property: "og:title", content: "Module Settings · Bot Dashboard" },
      { property: "og:description", content: "Customize every part of your bot: tickets, moderation, welcome messages, leveling and more." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { modules } = useSuspenseQuery(customizationQuery).data;
  const { server } = Route.useSearch();
  const connected = useBotConnected();

  return (
    <>
      <PageHeader
        title="Module Settings"
        description="Every message, channel, role and option of each part of your bot."
      />
      {modules.length === 0 ? (
        <Panel>
          <EmptyState icon={SlidersHorizontal} title="No modules found" hint="Modules appear here once your bot connects." />
        </Panel>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {modules.map((m) => (
            <Link
              key={m.module}
              to="/settings/$module"
              params={{ module: m.module }}
              search={server ? { server } : {}}
              className="group rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50"
            >
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <p className="truncate font-medium">{m.label}</p>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {m.customizedAt ? (
                  <ApplyStatus changedAt={m.customizedAt} report={m.report} connected={connected} />
                ) : (
                  <Pill>Standard settings</Pill>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
