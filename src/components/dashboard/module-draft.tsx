import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Save } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { saveModule } from "@/lib/customize.functions";
import { customizationQuery, moduleQuery, useBotConnected, useCanEdit, useDashboard } from "@/lib/dashboard-queries";
import type { JsonObject, JsonValue } from "@/lib/settings-schema";

import { ApplyIssues, ApplyStatus } from "./apply-status";
import { DirectoryProvider } from "./id-picker";
import { SettingsEditor } from "./settings-editor";
import { Panel } from "./ui";

const isObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** One module's settings with unsaved changes kept apart until they are saved. */
export function useModuleDraft(module: string) {
  const query = useQuery(moduleQuery(module));
  const queryClient = useQueryClient();
  const detail = query.data ?? null;
  const stored = detail?.saved ?? detail?.defaults ?? {};
  const [draft, setDraft] = useState<JsonObject | null>(null);
  const value = draft ?? stored;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(stored);

  const save = useServerFn(saveModule);
  const mutation = useMutation({
    mutationFn: (document: JsonObject) => save({ data: { module, document } }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: moduleQuery(module).queryKey }),
        queryClient.invalidateQueries({ queryKey: customizationQuery.queryKey }),
      ]);
      setDraft(null);
      toast.success("Saved");
    },
    onError: () => toast.error("Couldn't save. Please try again."),
  });

  return {
    loading: query.isPending,
    failed: query.isError,
    detail,
    value,
    dirty,
    busy: mutation.isPending,
    change: setDraft,
    discard: () => setDraft(null),
    save: () => mutation.mutate(value),
  };
}
export type ModuleDraft = ReturnType<typeof useModuleDraft>;

/** The bar at the foot of a page that saves or drops unsaved changes. */
export function SaveBar({ draft }: { draft: ModuleDraft }) {
  if (!useCanEdit()) return null;
  return (
    <div className="sticky bottom-0 -mx-4 mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-background/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 md:-mx-8 md:px-8">
      {draft.dirty ? (
        <Button variant="ghost" disabled={draft.busy} onClick={draft.discard}>
          Discard changes
        </Button>
      ) : null}
      <Button disabled={!draft.dirty || draft.busy} onClick={draft.save}>
        <Save />
        Save changes
      </Button>
    </div>
  );
}

export function DraftStatus({ draft }: { draft: ModuleDraft }) {
  const connected = useBotConnected();
  if (!draft.detail) return null;
  return <ApplyStatus changedAt={draft.detail.customizedAt} report={draft.detail.report} connected={connected} />;
}

export function DraftIssues({ draft }: { draft: ModuleDraft }) {
  if (!draft.detail) return null;
  return <ApplyIssues changedAt={draft.detail.customizedAt} report={draft.detail.report} />;
}

/** One part of a module's settings, such as Honey Pot inside Moderation, as a form of its own. */
export function ModuleSectionEditor({ draft, section }: { draft: ModuleDraft; section: string }) {
  const canEdit = useCanEdit();
  const { snapshot } = useDashboard();
  if (draft.loading) return <Panel className="p-8 text-center text-sm text-muted-foreground">Loading…</Panel>;
  const part = draft.value[section];
  if (draft.failed || !draft.detail || !isObject(part)) {
    return <Panel className="p-8 text-center text-sm text-muted-foreground">These settings didn't load. Please reload the page.</Panel>;
  }
  const standard = draft.detail.defaults[section];
  return (
    <Panel className="p-3 md:p-4">
      <DirectoryProvider value={{ channels: snapshot?.channels ?? [], roles: snapshot?.roles ?? [] }}>
        <fieldset disabled={!canEdit} className="min-w-0">
          <SettingsEditor
            value={part}
            defaults={isObject(standard) ? standard : {}}
            onChange={(next) => draft.change({ ...draft.value, [section]: next })}
          />
        </fieldset>
      </DirectoryProvider>
    </Panel>
  );
}
