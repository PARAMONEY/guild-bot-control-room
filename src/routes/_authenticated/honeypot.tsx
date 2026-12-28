import { Link, createFileRoute } from "@tanstack/react-router";
import { Send } from "lucide-react";

import { DraftIssues, DraftStatus, ModuleSectionEditor, SaveBar, useModuleDraft } from "@/components/dashboard/module-draft";
import { PageHeader, Panel } from "@/components/dashboard/ui";
import { Button } from "@/components/ui/button";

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

function HoneyPotPage() {
  const draft = useModuleDraft("moderation");
  const { server } = Route.useSearch();
  return (
    <>
      <PageHeader
        title="Honey Pot"
        description="Trap channels that real members leave alone. Spam bots write everywhere, so anyone who posts there is punished automatically."
        action={<DraftStatus draft={draft} />}
      />
      <DraftIssues draft={draft} />
      <div className="space-y-4">
        <Panel className="grid grid-cols-1 items-center gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] md:p-5">
          <p className="min-w-0 text-sm leading-relaxed">
            <span className="font-medium">Warn your members.</span>{" "}
            <span className="text-muted-foreground">
              After choosing the trap channels, post the warning in them so nobody writes there by accident.
            </span>
          </p>
          <Button asChild variant="outline" className="justify-self-start sm:justify-self-end">
            <Link to="/panels" search={server ? { server } : {}}>
              <Send />
              Post the warning
            </Link>
          </Button>
        </Panel>
        <ModuleSectionEditor draft={draft} section="HoneyPot" />
      </div>
      <SaveBar draft={draft} />
    </>
  );
}
