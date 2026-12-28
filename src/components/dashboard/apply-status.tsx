import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";

import { applyState, type ApplyReport } from "@/lib/settings-schema";

import { Pill } from "./ui";

/** Tells the owner whether the bot has picked up their last saved change. */
export function ApplyStatus({
  changedAt,
  report,
  connected,
}: {
  changedAt: string | null;
  report: ApplyReport | null;
  connected: boolean;
}) {
  const state = applyState(changedAt, report);
  if (state === "none") return null;
  if (state === "applied") {
    return (
      <Pill tone="success">
        <CheckCircle2 className="size-3.5" />
        <span className="normal-case">Applied by your bot</span>
      </Pill>
    );
  }
  if (state === "waiting") {
    return (
      <Pill tone={connected ? "info" : "warning"}>
        <Clock className="size-3.5" />
        <span className="normal-case">
          {connected ? "Sending to your bot…" : "Saved · applies when your bot connects"}
        </span>
      </Pill>
    );
  }
  return (
    <Pill tone="danger">
      <AlertTriangle className="size-3.5" />
      <span className="normal-case">Your bot couldn't apply this</span>
    </Pill>
  );
}

export function ApplyIssues({ changedAt, report }: { changedAt: string | null; report: ApplyReport | null }) {
  if (!report || report.issues.length === 0 || applyState(changedAt, report) === "waiting") return null;
  return (
    <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm">
      <p className="font-medium text-destructive">
        {report.ok ? "Applied, with notes from your bot:" : "Your bot kept its previous settings because:"}
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
        {report.issues.map((issue) => (
          <li key={issue} className="break-words">
            {issue}
          </li>
        ))}
      </ul>
    </div>
  );
}
