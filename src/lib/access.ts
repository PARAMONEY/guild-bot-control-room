import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

/** Owner: everything. Editor: change the bot. Viewer: look only. */
export type AccessLevel = "admin" | "editor" | "viewer";

const RANK: Record<AccessLevel, number> = { viewer: 1, editor: 2, admin: 3 };

export const ACCESS_LABELS: Record<AccessLevel, string> = { admin: "Owner", editor: "Editor", viewer: "Viewer" };

/** True when someone with `level` may do something that needs `needed`. */
export function allows(level: AccessLevel | null, needed: AccessLevel): boolean {
  return level !== null && RANK[level] >= RANK[needed];
}

/** Reads the caller's own access with their own session; the database enforces it again. */
export async function accessLevel(supabase: SupabaseClient<Database>, userId: string): Promise<AccessLevel | null> {
  const roles = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (roles.error) throw new Error("Could not check dashboard access");
  let best: AccessLevel | null = null;
  for (const row of roles.data) {
    if (best === null || RANK[row.role] > RANK[best]) best = row.role;
  }
  return best;
}

export async function requireAccess(supabase: SupabaseClient<Database>, userId: string, needed: AccessLevel) {
  const level = await accessLevel(supabase, userId);
  if (!allows(level, needed)) {
    throw new Error(
      needed === "admin"
        ? "Only the dashboard owner can do this"
        : needed === "editor"
          ? "Your access lets you look, not change things"
          : "You don't have access to this dashboard",
    );
  }
  return level;
}
