import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, createFileRoute, notFound, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, RotateCcw, Save } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ApplyIssues, ApplyStatus } from "@/components/dashboard/apply-status";
import { DirectoryProvider } from "@/components/dashboard/id-picker";
import { SettingsEditor } from "@/components/dashboard/settings-editor";
import { PageHeader, Panel } from "@/components/dashboard/ui";
import { Button } from "@/components/ui/button";
import { resetModule, saveModule } from "@/lib/customize.functions";
import { customizationQuery, moduleQuery, useBotConnected, useCanEdit, useDashboard } from "@/lib/dashboard-queries";
import type { JsonObject } from "@/lib/settings-schema";

export const Route = createFileRoute("/_authenticated/settings/$module")({
  validateSearch: (search: Record<string, unknown>): { section?: string } => {
    const section = search["section"];
    return typeof section === "string" && /^[A-Za-z0-9_-]{1,60}$/.test(section) ? { section } : {};
  },
  loader: async ({ context, params }) => {
    const detail = await context.queryClient.ensureQueryData(moduleQuery(params.module));
    if (!detail) throw notFound();
    return detail;
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.label} settings · Bot Dashboard` },
          { name: "description", content: `Customize the ${loaderData.label} part of your bot.` },
          { property: "og:title", content: `${loaderData.label} settings · Bot Dashboard` },
          { property: "og:description", content: `Customize the ${loaderData.label} part of your bot.` },
          { property: "og:type", content: "website" },
          { name: "twitter:card", content: "summary" },
        ]
      : [{ title: "Module settings · Bot Dashboard" }, { name: "robots", content: "noindex" }],
  }),
  component: ModulePage,
  notFoundComponent: () => (
    <div className="py-16 text-center">
      <p className="font-medium">That module doesn't exist.</p>
      <Button asChild variant="outline" className="mt-4">
        <Link to="/settings">Back to module settings</Link>
      </Button>
    </div>
  ),
  errorComponent: ({ error }: ErrorComponentProps) => {
    console.error(error);
    return <p className="py-16 text-center text-sm text-muted-foreground">These settings didn't load. Please reload the page.</p>;
  },
});

function ModulePage() {
  const { module } = Route.useParams();
  const { server, section } = Route.useSearch();
  const canEdit = useCanEdit();
  const { snapshot } = useDashboard();
  const detail = useSuspenseQuery(moduleQuery(module)).data;
  const queryClient = useQueryClient();
  const connected = useBotConnected();

  // The form starts from what is saved, or from the bot's standard settings.
  const stored = detail?.saved ?? detail?.defaults ?? {};
  const [draft, setDraft] = useState<JsonObject | null>(null);
  const value = draft ?? stored;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(stored);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: moduleQuery(module).queryKey }),
      queryClient.invalidateQueries({ queryKey: customizationQuery.queryKey }),
    ]);
    setDraft(null);
  };
  const save = useServerFn(saveModule);
  const reset = useServerFn(resetModule);
  const saveMutation = useMutation({
    mutationFn: (document: JsonObject) => save({ data: { module, document } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Saved");
    },
    onError: () => toast.error("Couldn't save. Please try again."),
  });
  const resetMutation = useMutation({
    mutationFn: () => reset({ data: { module } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Back to the standard settings");
    },
    onError: () => toast.error("Couldn't reset. Please try again."),
  });

  if (!detail) return null;
  const busy = saveMutation.isPending || resetMutation.isPending;

  return (
    <>
      <Link
        to="/settings"
        search={server ? { server } : {}}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        All modules
      </Link>
      <PageHeader
        title={detail.label}
        description={canEdit ? "Open a section, change what you need, then save." : "You can look at these settings; changing them needs editor access."}
        action={<ApplyStatus changedAt={detail.customizedAt} report={detail.report} connected={connected} />}
      />
      <ApplyIssues changedAt={detail.customizedAt} report={detail.report} />
      <Panel className="p-3 md:p-4">
        <DirectoryProvider value={{ channels: snapshot?.channels ?? [], roles: snapshot?.roles ?? [] }}>
          {/* Viewers get the same form with every control switched off. */}
          <fieldset disabled={!canEdit} className="min-w-0">
            <SettingsEditor value={value} defaults={detail.defaults} openSection={section} onChange={setDraft} />
          </fieldset>
        </DirectoryProvider>
      </Panel>
      {canEdit ? (
      <div className="sticky bottom-0 -mx-4 mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-background/90 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
        {detail.saved ? (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Put ${detail.label} back to the standard settings?`)) resetMutation.mutate();
            }}
          >
            <RotateCcw />
            Reset to standard
          </Button>
        ) : null}
        {dirty ? (
          <Button variant="ghost" disabled={busy} onClick={() => setDraft(null)}>
            Discard changes
          </Button>
        ) : null}
        <Button disabled={!dirty || busy} onClick={() => saveMutation.mutate(value)}>
          <Save />
          Save changes
        </Button>
      </div>
      ) : null}
    </>
  );
}
