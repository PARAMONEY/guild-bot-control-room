import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Copy, Download, KeyRound } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { OwnerOnly, PageHeader, Panel, Pill, formatAgo } from "@/components/dashboard/ui";
import { Button } from "@/components/ui/button";
import { useDashboard } from "@/lib/dashboard-queries";
import { createConnectionKey } from "@/lib/dashboard.functions";
import { ADDON_FILE_NAME, botSyncOrigin } from "@/lib/site";

export const Route = createFileRoute("/_authenticated/connect")({
  head: () => ({
    meta: [
      { title: "Connect bot · Bot Dashboard" },
      { name: "description", content: "Link your Discord bot to this dashboard in a few steps." },
      { property: "og:title", content: "Connect bot · Bot Dashboard" },
      { property: "og:description", content: "Link your Discord bot to this dashboard in a few steps." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ConnectPage,
});

function Step({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
      <span className="grid size-7 place-items-center rounded-full bg-primary/15 text-sm font-semibold text-primary-glow">
        {number}
      </span>
      <div className="min-w-0">
        <p className="font-medium">{title}</p>
        <div className="mt-1.5 space-y-3 text-sm text-muted-foreground">{children}</div>
      </div>
    </li>
  );
}

function ConnectPage() {
  const { connection, isOwner } = useDashboard();
  const queryClient = useQueryClient();
  const createKey = useServerFn(createConnectionKey);
  const [token, setToken] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => createKey(),
    onSuccess: async (result) => {
      setToken(result.token);
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: () => toast.error("Couldn't create a key. Please try again."),
  });

  const envLines = `DASHBOARD_SYNC_URL=${botSyncOrigin()}\nDASHBOARD_SYNC_TOKEN=${token ?? "paste-your-key-here"}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(envLines);
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy. Select the text and copy it by hand.");
    }
  }

  if (!isOwner) return <OwnerOnly />;

  return (
    <>
      <PageHeader
        title="Connect bot"
        description="A small add-on links your bot to this dashboard: it shows the bot's activity here and applies what you change."
        action={
          connection?.lastSyncAt ? (
            <Pill tone="success">
              <CheckCircle2 className="size-3.5" />
              Last update {formatAgo(connection.lastSyncAt)}
            </Pill>
          ) : (
            <Pill tone="warning">Waiting for first update</Pill>
          )
        }
      />
      <Panel className="p-5 md:p-6">
        <ol className="space-y-7">
          <Step number={1} title="Download the add-on">
            <p>
              Put this file in your bot's <code className="font-mono text-foreground">addons</code> folder.
            </p>
            <Button asChild variant="outline">
              <a href={`/${ADDON_FILE_NAME}`} download={ADDON_FILE_NAME}>
                <Download />
                Download {ADDON_FILE_NAME}
              </a>
            </Button>
          </Step>
          <Step number={2} title="Create a connection key">
            <p>
              {connection
                ? `A key ending in …${connection.hint} already exists. Creating a new one stops the old one from working.`
                : "The key proves to the dashboard that updates really come from your bot."}
            </p>
            <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
              <KeyRound />
              {connection ? "Create a new key" : "Create key"}
            </Button>
          </Step>
          <Step number={3} title="Add these two lines to your bot's .env file">
            <pre className="overflow-x-auto rounded-lg border border-border bg-background p-3 font-mono text-xs text-foreground">
              {envLines}
            </pre>
            {token ? (
              <p className="text-warning">
                Copy the key now — it is shown only once and can't be recovered later.
              </p>
            ) : null}
            <Button variant="outline" onClick={() => void copy()} disabled={!token}>
              <Copy />
              Copy
            </Button>
          </Step>
          <Step number={4} title="Restart your bot">
            <p>
              Within a minute this dashboard fills in with your servers, commands and activity, and
              everything you saved under Branding, Commands and Module Settings is applied.
            </p>
          </Step>
        </ol>
      </Panel>
    </>
  );
}
