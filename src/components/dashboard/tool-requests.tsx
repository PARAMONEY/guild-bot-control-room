import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { Panel, Pill, formatAgo, type Tone } from "@/components/dashboard/ui";
import { serverToolsQuery } from "@/lib/dashboard-queries";
import { actionState, type ActionState } from "@/lib/panels";
import { TOOL_LABELS, type ToolKind, type ToolRequest } from "@/lib/server-tools";
import { requestTool, type ToolAction } from "@/lib/tools.functions";

const STATE_LABELS: Record<ActionState, { tone: Tone; label: string }> = {
  waiting: { tone: "info", label: "Working…" },
  done: { tone: "success", label: "Done" },
  failed: { tone: "danger", label: "Not done" },
  unanswered: { tone: "warning", label: "No answer" },
};

const isWaiting = (action: ToolAction) => actionState(action.status, action.createdAt, Date.now()) === "waiting";

/** Emojis, blocked pictures and what the bot did with recent requests; refreshes faster while the bot works. */
export function useServerTools(server: string | null) {
  return useQuery({
    ...serverToolsQuery(server),
    refetchInterval: (query) => (query.state.data?.actions.some(isWaiting) ? 4_000 : 20_000),
  });
}

/** Sends one request to the bot and tells the user what happens next. */
export function useToolRequest(server: string | null, onSent?: () => void) {
  const queryClient = useQueryClient();
  const send = useServerFn(requestTool);
  return useMutation({
    mutationFn: (request: ToolRequest) => send({ data: { server: server ?? "", request } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["server-tools"] });
      toast.success("Sent to your bot — it does this within about 15 seconds");
      onSent?.();
    },
    onError: () => toast.error("Couldn't send that to your bot. Please try again."),
  });
}

/** Names with a request still on its way, so their buttons can show it. */
export function waitingNames(actions: ToolAction[], kinds: ToolKind[]): Set<string> {
  return new Set(actions.filter((action) => kinds.includes(action.kind) && isWaiting(action)).map((action) => action.name));
}

export function ToolActivity({ actions, kinds }: { actions: ToolAction[]; kinds: ToolKind[] }) {
  const shown = actions.filter((action) => kinds.includes(action.kind)).slice(0, 10);
  return (
    <Panel className="overflow-hidden">
      <h2 className="border-b border-border px-4 py-3 font-semibold md:px-5">Recent requests</h2>
      {shown.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">Nothing has been requested from the dashboard yet.</p>
      ) : (
        <ul className="divide-y divide-border" aria-live="polite">
          {shown.map((action) => {
            const state = actionState(action.status, action.createdAt, Date.now());
            const detail =
              state === "unanswered"
                ? "Your bot didn't pick this up. Check that it is online and has the newest add-on file."
                : action.message;
            return (
              <li key={action.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-4 py-3 md:px-5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {TOOL_LABELS[action.kind]}
                    {action.name ? <span className="font-normal text-muted-foreground"> · {action.name}</span> : null}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatAgo(action.createdAt)}
                    {detail ? ` · ${detail}` : ""}
                  </p>
                </div>
                <Pill tone={STATE_LABELS[state].tone}>
                  <span className="normal-case">{STATE_LABELS[state].label}</span>
                </Pill>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/** Why nothing can be sent right now, in plain words; null when everything is ready. */
export function sendBlocker(server: string | null, connected: boolean, canEdit: boolean): string | null {
  if (!server) return "Connect your bot first.";
  if (!canEdit) return "Your access lets you look, not change things.";
  if (!connected) return "Your bot is offline right now, so it can't do this.";
  return null;
}
