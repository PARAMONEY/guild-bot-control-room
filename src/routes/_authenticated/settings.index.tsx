import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChevronRight, Download, SlidersHorizontal, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { ApplyStatus } from "@/components/dashboard/apply-status";
import { SettingsSearch } from "@/components/dashboard/settings-search";
import { EmptyState, PageHeader, Panel, Pill } from "@/components/dashboard/ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { exportSettings, importSettings, setModuleEnabled } from "@/lib/customize.functions";
import { customizationQuery, useBotConnected, useCanEdit } from "@/lib/dashboard-queries";
import { MAX_SETTINGS_FILE_BYTES, parseSettingsFile, type SettingsFile } from "@/lib/settings-tools";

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

function download(file: SettingsFile) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `bot-settings-${file.exportedAt.slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function SettingsPage() {
  const { modules } = useSuspenseQuery(customizationQuery).data;
  const { server } = Route.useSearch();
  const connected = useBotConnected();
  const canEdit = useCanEdit();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<SettingsFile | null>(null);

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: customizationQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: ["module"] }),
    ]);

  const setEnabled = useServerFn(setModuleEnabled);
  const switchMutation = useMutation({
    mutationFn: (input: { module: string; label: string; enabled: boolean }) =>
      setEnabled({ data: { module: input.module, enabled: input.enabled } }),
    onSuccess: async (_result, input) => {
      await refresh();
      toast.success(`${input.label} switched ${input.enabled ? "on" : "off"}`);
    },
    onError: () => toast.error("Couldn't change that module. Please try again."),
  });

  const runExport = useServerFn(exportSettings);
  const exportMutation = useMutation({
    mutationFn: () => runExport(),
    onSuccess: (file) => {
      const count = Object.keys(file.modules).length;
      if (count === 0) {
        toast.info("Nothing to export yet — every module is on its standard settings.");
        return;
      }
      download(file);
      toast.success(`Exported the settings of ${count} ${count === 1 ? "module" : "modules"}`);
    },
    onError: () => toast.error("Couldn't export. Please try again."),
  });

  const runImport = useServerFn(importSettings);
  const importMutation = useMutation({
    mutationFn: (file: SettingsFile) => runImport({ data: file }),
    onSuccess: async (result) => {
      await refresh();
      setPending(null);
      const skipped = result.skipped.length > 0 ? ` · ${result.skipped.length} unknown skipped` : "";
      toast.success(`Imported ${result.imported.length} ${result.imported.length === 1 ? "module" : "modules"}${skipped}`);
    },
    onError: () => toast.error("Couldn't import that file. Nothing was changed."),
  });

  async function chooseFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_SETTINGS_FILE_BYTES) {
      toast.error("That file is too large (5 MB at most).");
      return;
    }
    const parsed = parseSettingsFile(await file.text());
    if (parsed.ok) setPending(parsed.file);
    else toast.error(parsed.message);
  }

  const pendingNames = pending
    ? Object.keys(pending.modules).map((name) => modules.find((m) => m.module === name)?.label ?? name)
    : [];

  return (
    <>
      <PageHeader
        title="Module Settings"
        description="Every message, channel, role and option of each part of your bot."
        action={
          <div className="flex flex-wrap gap-2">
            <SettingsSearch server={server} />
            <Button variant="outline" disabled={exportMutation.isPending} onClick={() => exportMutation.mutate()}>
              <Download />
              Export
            </Button>
            {canEdit ? (
              <Button variant="outline" onClick={() => fileInput.current?.click()}>
                <Upload />
                Import
              </Button>
            ) : null}
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              aria-label="Settings file to import"
              className="hidden"
              onChange={(e) => void chooseFile(e)}
            />
          </div>
        }
      />
      {modules.length === 0 ? (
        <Panel>
          <EmptyState icon={SlidersHorizontal} title="No modules found" hint="Modules appear here once your bot connects." />
        </Panel>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {modules.map((m) => (
            <div
              key={m.module}
              className="group grid min-h-28 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary/40"
            >
              <Link
                to="/settings/$module"
                params={{ module: m.module }}
                search={server ? { server } : {}}
                className="min-w-0"
              >
                <span className="flex items-center gap-1.5">
                  <span className="min-w-0 text-sm font-medium leading-relaxed">{m.label}</span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </span>
                <span className="mt-2 flex flex-wrap gap-2">
                  {m.enabled === false ? <Pill>Switched off</Pill> : null}
                  {m.customizedAt ? (
                    <ApplyStatus changedAt={m.customizedAt} report={m.report} connected={connected} />
                  ) : (
                    <Pill>Standard settings</Pill>
                  )}
                </span>
              </Link>
              {m.enabled !== null ? (
                <Switch
                  aria-label={`Enable ${m.label}`}
                  checked={m.enabled}
                  disabled={!canEdit || switchMutation.isPending}
                  onCheckedChange={(enabled) => switchMutation.mutate({ module: m.module, label: m.label, enabled })}
                />
              ) : null}
            </div>
          ))}
        </div>
      )}

      <AlertDialog open={pending !== null} onOpenChange={(open) => (open ? undefined : setPending(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Import these settings?</AlertDialogTitle>
            <AlertDialogDescription>
              This replaces the saved settings of {pendingNames.length}{" "}
              {pendingNames.length === 1 ? "module" : "modules"}: {pendingNames.join(", ")}. Other modules stay as they are.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={importMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={importMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (pending) importMutation.mutate(pending);
              }}
            >
              Import
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
