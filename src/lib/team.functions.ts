import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { requireAccess, type AccessLevel } from "./access";

export interface TeamMember {
  email: string;
  access: AccessLevel;
  /** False until the invited person has signed in once. */
  joined: boolean;
}

const emailSchema = z.string().trim().toLowerCase().max(320).email("Enter an email address");

export const getTeam = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<TeamMember[]> => {
    const { supabase, userId } = context;
    await requireAccess(supabase, userId, "admin");
    const team = await supabase.rpc("list_team");
    if (team.error) throw new Error("Could not load the team");
    return team.data
      .map((row) => ({ email: row.email, access: row.role, joined: row.joined }))
      .sort((a, b) => Number(b.access === "admin") - Number(a.access === "admin") || a.email.localeCompare(b.email));
  });

export const inviteMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ email: emailSchema, access: z.enum(["editor", "viewer"]) }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean; message: string }> => {
    const { supabase, userId } = context;
    await requireAccess(supabase, userId, "admin");
    const result = await supabase.rpc("grant_team_access", { _email: data.email, _role: data.access });
    if (result.error) {
      const owner = result.error.message.includes("already an owner");
      return { ok: false, message: owner ? "That person is already an owner." : "Couldn't save that. Please try again." };
    }
    return { ok: true, message: "" };
  });

export const removeMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ email: emailSchema }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { supabase, userId } = context;
    await requireAccess(supabase, userId, "admin");
    const result = await supabase.rpc("revoke_team_access", { _email: data.email });
    if (result.error) throw new Error("Could not remove that person");
    return { ok: true };
  });
