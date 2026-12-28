import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { OwnerOnly, PageHeader, Panel, Pill } from "@/components/dashboard/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ACCESS_LABELS } from "@/lib/access";
import { teamQuery, useDashboard } from "@/lib/dashboard-queries";
import { inviteMember, removeMember } from "@/lib/team.functions";

export const Route = createFileRoute("/_authenticated/team")({
  head: () => ({
    meta: [
      { title: "Team access · Bot Dashboard" },
      { name: "description", content: "Choose who else can open this dashboard and what they can do." },
      { property: "og:title", content: "Team access · Bot Dashboard" },
      { property: "og:description", content: "Choose who else can open this dashboard and what they can do." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TeamPage,
});

type InviteAccess = "editor" | "viewer";

function TeamPage() {
  const { isOwner } = useDashboard();
  const queryClient = useQueryClient();
  const team = useQuery({ ...teamQuery, enabled: isOwner });
  const [email, setEmail] = useState("");
  const [access, setAccess] = useState<InviteAccess>("viewer");

  const invite = useServerFn(inviteMember);
  const inviteMutation = useMutation({
    mutationFn: (input: { email: string; access: InviteAccess }) => invite({ data: input }),
    onSuccess: async (result, input) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: teamQuery.queryKey });
      setEmail("");
      toast.success(`${input.email} can now sign in as ${ACCESS_LABELS[input.access].toLowerCase()}`);
    },
    onError: () => toast.error("Enter a valid email address."),
  });

  const remove = useServerFn(removeMember);
  const removeMutation = useMutation({
    mutationFn: (target: string) => remove({ data: { email: target } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: teamQuery.queryKey });
      toast.success("Access removed");
    },
    onError: () => toast.error("Couldn't remove that person. Please try again."),
  });

  if (!isOwner) return <OwnerOnly />;
  const busy = inviteMutation.isPending || removeMutation.isPending;

  return (
    <>
      <PageHeader title="Team access" description="Choose who else can open this dashboard and what they can do." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-4">
          <Panel className="p-4 md:p-5">
            <h2 className="font-semibold">Invite someone</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              They sign in on this dashboard with that email address — no invitation email is sent, so let them know.
            </p>
            <form
              className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_auto]"
              onSubmit={(event) => {
                event.preventDefault();
                if (email.trim()) inviteMutation.mutate({ email: email.trim().toLowerCase(), access });
              }}
            >
              <Input
                type="email"
                required
                aria-label="Email address"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Select value={access} onValueChange={(value) => setAccess(value === "editor" ? "editor" : "viewer")}>
                <SelectTrigger aria-label="Access level">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="viewer">Viewer</SelectItem>
                  <SelectItem value="editor">Editor</SelectItem>
                </SelectContent>
              </Select>
              <Button type="submit" disabled={busy}>
                <UserPlus />
                Invite
              </Button>
            </form>
          </Panel>

          <Panel className="overflow-hidden">
            <h2 className="border-b border-border px-4 py-3 font-semibold md:px-5">People with access</h2>
            {team.isPending ? (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">Loading…</p>
            ) : team.isError ? (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">The list didn't load. Please reload the page.</p>
            ) : (
              <ul className="divide-y divide-border">
                {team.data.map((member) => (
                  <li key={`${member.email}:${member.access}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 md:px-5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{member.email}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <Pill tone={member.access === "admin" ? "primary" : member.access === "editor" ? "violet" : "muted"}>
                          {ACCESS_LABELS[member.access]}
                        </Pill>
                        {member.joined ? null : (
                          <Pill tone="warning">
                            <span className="normal-case">Hasn't signed in yet</span>
                          </Pill>
                        )}
                      </div>
                    </div>
                    {member.access === "admin" ? null : (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${member.email}`}
                        disabled={busy}
                        onClick={() => removeMutation.mutate(member.email)}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <Panel className="h-fit space-y-4 p-4 text-sm md:p-5">
          <h2 className="font-semibold">What each level can do</h2>
          <div>
            <p className="font-medium">Viewer</p>
            <p className="mt-1 text-muted-foreground">Sees every page, the settings and the analytics. Can't change anything.</p>
          </div>
          <div>
            <p className="font-medium">Editor</p>
            <p className="mt-1 text-muted-foreground">Everything a viewer sees, plus changing branding, module settings and command switches.</p>
          </div>
          <div>
            <p className="font-medium">Owner</p>
            <p className="mt-1 text-muted-foreground">Everything, plus this page and the bot's connection key.</p>
          </div>
        </Panel>
      </div>
    </>
  );
}
