import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

import { requireAccess } from "./access";
import {
  ACTION_KINDS,
  ACTION_TIMEOUT_MS,
  honeyPotInfo,
  isPostableChannel,
  ticketPanelNames,
  ticketPanelPreview,
  ticketTypes,
  ticketsEnabled,
  verificationChannels,
  verificationEnabled,
  verificationPreview,
  type ActionKind,
} from "./panels";
import { moduleDocumentSchema, type JsonObject } from "./settings-schema";
import { channelSchema, readStored } from "./sync-schema";

export interface PanelAction {
  id: string;
  kind: ActionKind;
  panel: string | null;
  channelId: string | null;
  status: string;
  message: string;
  createdAt: string;
}

export interface PanelsData {
  tickets: {
    enabled: boolean;
    panels: { name: string; preview: JsonObject; types: string[] }[];
  };
  verification: { enabled: boolean; preview: JsonObject; channelIds: string[] };
  honeyPot: { enabled: boolean; channelIds: string[]; preview: JsonObject | null };
  actions: PanelAction[];
}

const MODULES = ["tickets", "verification", "moderation"] as const;
const isKind = (value: string): value is ActionKind => (ACTION_KINDS as readonly string[]).includes(value);

/** What the bot currently uses: the dashboard's saved settings, else the bot's own. */
async function currentDocuments(supabase: SupabaseClient<Database>) {
  const [defaults, saved] = await Promise.all([
    supabase.from("module_defaults").select("module, document").in("module", [...MODULES]),
    supabase.from("module_settings").select("module, document").in("module", [...MODULES]),
  ]);
  if (defaults.error || saved.error) throw new Error("Could not load the settings");
  const read = (name: string): JsonObject => {
    const row = saved.data.find((item) => item.module === name) ?? defaults.data.find((item) => item.module === name);
    return row ? readStored(moduleDocumentSchema, row.document, {}) : {};
  };
  return { tickets: read("tickets"), verification: read("verification"), moderation: read("moderation") };
}

export const getPanels = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ server: z.string().max(32).nullable() }).parse(d))
  .handler(async ({ data, context }): Promise<PanelsData> => {
    const { supabase, userId } = context;
    await requireAccess(supabase, userId, "viewer");
    const documents = await currentDocuments(supabase);

    let actions: PanelAction[] = [];
    if (data.server && /^\d{1,32}$/.test(data.server)) {
      const rows = await supabase
        .from("bot_actions")
        .select("id, kind, panel, channel_id, status, message, created_at")
        .eq("guild_id", data.server)
        .order("created_at", { ascending: false })
        .limit(20);
      if (rows.error) throw new Error("Could not load the panels");
      actions = rows.data.flatMap((row) =>
        isKind(row.kind)
          ? [{ id: row.id, kind: row.kind, panel: row.panel, channelId: row.channel_id, status: row.status, message: row.message, createdAt: row.created_at }]
          : [],
      );
    }

    const types = ticketTypes(documents.tickets);
    return {
      tickets: {
        enabled: ticketsEnabled(documents.tickets),
        panels: ticketPanelNames(documents.tickets).map((name) => ({
          name,
          preview: ticketPanelPreview(documents.tickets, name),
          types: types.filter((type) => type.panel === name).map((type) => type.name),
        })),
      },
      verification: {
        enabled: verificationEnabled(documents.verification),
        preview: verificationPreview(documents.verification),
        channelIds: verificationChannels(documents.verification),
      },
      honeyPot: honeyPotInfo(documents.moderation),
      actions,
    };
  });

const postSchema = z.object({
  server: z.string().regex(/^\d{1,32}$/),
  kind: z.enum(ACTION_KINDS),
  panel: z.string().max(64).nullable(),
  channelId: z.string().regex(/^\d{1,32}$/).nullable(),
});

export const postPanel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => postSchema.parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean; message: string }> => {
    const { supabase, userId } = context;
    await requireAccess(supabase, userId, "editor");
    const refuse = (message: string) => ({ ok: false, message });

    const snapshot = await supabase.from("server_snapshots").select("channels").eq("guild_id", data.server).maybeSingle();
    if (snapshot.error) throw new Error("Could not check the server");
    if (!snapshot.data) return refuse("Your bot isn't in that server.");
    const documents = await currentDocuments(supabase);

    let panel: string | null = null;
    let channelId: string | null = null;
    if (data.kind === "honeypot_warning") {
      const rule = honeyPotInfo(documents.moderation);
      if (!rule.enabled) return refuse("Honey Pot is switched off. Turn it on in Moderation first.");
      if (rule.channelIds.length === 0) return refuse("Choose at least one Honey Pot channel in Moderation first.");
    } else {
      const channels = readStored(z.array(channelSchema), snapshot.data.channels, []);
      const channel = channels.find((item) => item.id === data.channelId);
      if (!channel || !isPostableChannel(channel.kind)) return refuse("Choose a text channel in this server.");
      channelId = channel.id;
      if (data.kind === "ticket_panel") {
        if (!ticketsEnabled(documents.tickets)) return refuse("Tickets are switched off. Turn the module on first.");
        if (!data.panel || !ticketPanelNames(documents.tickets).includes(data.panel)) return refuse("That panel no longer exists.");
        if (!ticketTypes(documents.tickets).some((type) => type.panel === data.panel)) {
          return refuse("No ticket type is linked to this panel yet. Link one in the ticket settings first.");
        }
        panel = data.panel;
      } else if (!verificationEnabled(documents.verification)) {
        return refuse("Verification is switched off. Turn it on before posting its panel.");
      }
    }

    // One request at a time per message, so a double click never posts twice.
    const since = new Date(Date.now() - ACTION_TIMEOUT_MS).toISOString();
    let waiting = supabase
      .from("bot_actions")
      .select("id", { count: "exact", head: true })
      .eq("guild_id", data.server)
      .eq("kind", data.kind)
      .in("status", ["pending", "sent"])
      .gt("created_at", since);
    if (panel) waiting = waiting.eq("panel", panel);
    const busy = await waiting;
    if (busy.error) throw new Error("Could not check earlier requests");
    if ((busy.count ?? 0) > 0) return refuse("This is already on its way to your bot.");

    const added = await supabase
      .from("bot_actions")
      .insert({ kind: data.kind, guild_id: data.server, channel_id: channelId, panel, requested_by: userId });
    if (added.error) throw new Error("Could not send that to the bot");
    return { ok: true, message: "" };
  });
