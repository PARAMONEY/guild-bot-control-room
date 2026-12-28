import { createFileRoute } from "@tanstack/react-router";

import { ActivityTable } from "@/components/dashboard/activity-table";
import { ConnectPrompt, PageHeader, Panel } from "@/components/dashboard/ui";
import { useDashboard } from "@/lib/dashboard-queries";

export const Route = createFileRoute("/_authenticated/activity")({
  head: () => ({
    meta: [
      { title: "Activity · Bot Dashboard" },
      { name: "description", content: "Every command people used in your server, newest first." },
      { property: "og:title", content: "Activity · Bot Dashboard" },
      { property: "og:description", content: "Every command people used in your server, newest first." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ActivityPage,
});

function ActivityPage() {
  const { snapshot, events } = useDashboard();
  return (
    <>
      <PageHeader title="Activity" description="The 200 most recent commands people used." />
      {!snapshot ? (
        <ConnectPrompt />
      ) : (
        <Panel className="overflow-hidden">
          <ActivityTable events={events} />
        </Panel>
      )}
    </>
  );
}
