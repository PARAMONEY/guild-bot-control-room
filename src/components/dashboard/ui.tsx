import { Link } from "@tanstack/react-router";
import { PlugZap, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDashboard } from "@/lib/dashboard-queries";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col items-start justify-between gap-4 border-b border-border pb-6 lg:flex-row lg:items-center">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight md:text-[28px]">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("min-w-0 rounded-lg border border-border bg-card", className)}>{children}</div>
  );
}

export type Tone = "primary" | "success" | "warning" | "danger" | "info" | "violet" | "muted";

const toneClasses: Record<Tone, string> = {
  primary: "bg-primary/15 text-primary-glow",
  success: "bg-success/15 text-success",
  warning: "bg-warning/15 text-warning",
  danger: "bg-destructive/15 text-destructive",
  info: "bg-info/15 text-info",
  violet: "bg-violet/15 text-violet",
  muted: "bg-muted text-muted-foreground",
};

export function Pill({ tone = "muted", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
        toneClasses[tone],
      )}
    >
      {children}
    </span>
  );
}

export function StatCard({
  icon: Icon,
  label,
  value,
  tone = "primary",
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  tone?: Tone;
}) {
  return (
    <Panel className="p-4 md:p-5">
      <div className="flex items-center gap-3">
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", toneClasses[tone])}>
          <Icon className="size-4" />
        </span>
        <span className="truncate text-sm text-muted-foreground">{label}</span>
      </div>
      <p className="mt-4 text-[28px] font-semibold leading-none tracking-tight tabular-nums">{value}</p>
    </Panel>
  );
}

export function UserCell({
  name,
  id,
  avatarUrl,
}: {
  name: string;
  id: string;
  avatarUrl?: string | null;
}) {
  const label = name || id || "Unknown";
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar className="size-8 shrink-0">
        {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
        <AvatarFallback className="bg-muted text-xs">{label.slice(0, 1).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{label}</p>
        {id ? <p className="truncate font-mono text-xs text-muted-foreground">{id}</p> : null}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground">
        <Icon className="size-5" />
      </span>
      <p className="mt-4 font-medium">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{hint}</p>
    </div>
  );
}

/** A slim note on every page until the bot has sent its first update. Pages stay usable. */
export function ConnectPrompt() {
  const canConnect = useDashboard().isOwner;
  return (
    <div className="mb-6 grid grid-cols-1 items-center gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex min-w-0 items-center gap-3">
        <PlugZap className="size-4 shrink-0 text-muted-foreground" />
        <p className="min-w-0 text-sm leading-relaxed">
          <span className="font-medium">Your bot isn't online yet.</span>{" "}
          <span className="text-muted-foreground">
            Live numbers appear once it connects. Anything you change now is saved and applied then.
          </span>
        </p>
      </div>
      {canConnect ? (
        <Button asChild size="sm" variant="outline" className="justify-self-start shrink-0 sm:justify-self-end">
          <Link to="/connect">Connect</Link>
        </Button>
      ) : null}
    </div>
  );
}

export interface Column<T> {
  header: string;
  cell: (row: T, index: number) => ReactNode;
  /** Hide on phones to keep the table readable. */
  wideOnly?: boolean;
  className?: string;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {columns.map((c) => (
            <TableHead
              key={c.header}
              className={cn(
                "h-11 px-4 text-xs font-medium uppercase tracking-wider text-muted-foreground",
                c.wideOnly && "hidden md:table-cell",
              )}
            >
              {c.header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, i) => (
          <TableRow key={rowKey(row, i)}>
            {columns.map((c) => (
              <TableCell
                key={c.header}
                className={cn("px-4 py-3 align-middle", c.wideOnly && "hidden md:table-cell", c.className)}
              >
                {c.cell(row, i)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

const numberFormat = new Intl.NumberFormat("en-US");
export const formatNumber = (value: number) => numberFormat.format(Math.round(value));

export function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function formatAgo(value: string | null): string {
  if (!value) return "never";
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h ago`;
  return `${Math.floor(seconds / 86_400)} d ago`;
}

export function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

/** Shown on owner-only pages when an editor or viewer opens them by address. */
export function OwnerOnly() {
  return (
    <Panel>
      <EmptyState icon={PlugZap} title="Only the owner can open this page" hint="Ask the dashboard owner if something here needs changing." />
    </Panel>
  );
}
