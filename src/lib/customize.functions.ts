import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database, Json } from "@/integrations/supabase/types";
import { requireAccess } from "./access";
import {
  EMPTY_BRANDING,
  IMAGE_KINDS,
  brandingSchema,
  commandNameSchema,
  imageDataUrlSchema,
  moduleDocumentSchema,
  moduleNameSchema,
  nicknameSchema,
  toggleCommand,
  type ApplyReport,
  type Branding,
  type JsonObject,
} from "./settings-schema";
import {
  getAt,
  moduleEnabled,
  moduleSwitchPath,
  searchEntries,
  setAt,
  settingsFileSchema,
  type SearchEntry,
  type SettingsFile,
} from "./settings-tools";
import { commandSchema, readStored, type CommandInfo } from "./sync-schema";

const toJson = (value: unknown) => JSON.parse(JSON.stringify(value)) as NonNullable<Json>;

/** Viewers may read, editors and the owner may change; the database enforces it again. */
const assertViewer = (supabase: SupabaseClient<Database>, userId: string) => requireAccess(supabase, userId, "viewer");
const assertEditor = (supabase: SupabaseClient<Database>, userId: string) => requireAccess(supabase, userId, "editor");

export interface ModuleSummary {
  module: string;
  label: string;
  customizedAt: string | null;
  report: ApplyReport | null;
  /** The module's main switch; null when it has none. */
  enabled: boolean | null;
}

export interface Customization {
  branding: Branding;
  nickname: string | null;
  disabledCommands: string[];
  brandingChangedAt: string | null;
  reports: { branding: ApplyReport | null; commands: ApplyReport | null };
  commands: CommandInfo[];
  modules: ModuleSummary[];
  hasAvatar: boolean;
  hasBanner: boolean;
}

function reportsByKey(rows: { key: string; ok: boolean; issues: Json; reported_at: string }[]) {
  const map = new Map<string, ApplyReport>();
  for (const row of rows) {
    map.set(row.key, {
      ok: row.ok,
      issues: readStored(z.array(z.string()), row.issues, []),
      reportedAt: row.reported_at,
    });
  }
  return map;
}

export const getCustomization = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Customization> => {
    const { supabase, userId } = context;
    await assertViewer(supabase, userId);

    const [settings, saved, defaults, catalog, reports, images] = await Promise.all([
      supabase.from("bot_settings").select("*").eq("id", 1).single(),
      supabase.from("module_settings").select("module, updated_at, document"),
      supabase.from("module_defaults").select("module, label, document").order("label"),
      supabase.from("command_catalog").select("*").order("name"),
      supabase.from("apply_reports").select("*"),
      supabase.from("brand_images").select("kind"),
    ]);
    if (settings.error || saved.error || defaults.error || catalog.error || reports.error || images.error) {
      throw new Error("Could not load the bot's settings");
    }

    const byKey = reportsByKey(reports.data);
    const branding = readStored(brandingSchema, settings.data.branding, EMPTY_BRANDING);
    const untouched =
      settings.data.revision === 0 ||
      (JSON.stringify(branding) === JSON.stringify(EMPTY_BRANDING) &&
        !settings.data.nickname &&
        settings.data.disabled_commands.length === 0);

    return {
      branding,
      nickname: settings.data.nickname,
      disabledCommands: settings.data.disabled_commands,
      brandingChangedAt: untouched ? null : settings.data.updated_at,
      reports: { branding: byKey.get("branding") ?? null, commands: byKey.get("commands") ?? null },
      commands: catalog.data.map((row) => ({
        name: row.name,
        description: row.description,
        subcommands: readStored(commandSchema.shape.subcommands, row.subcommands, []),
        locked: row.locked,
      })),
      modules: defaults.data.map((row) => {
        const custom = saved.data.find((s) => s.module === row.module);
        const document = readStored(moduleDocumentSchema, custom?.document ?? row.document, {});
        return {
          module: row.module,
          label: row.label || row.module,
          customizedAt: custom?.updated_at ?? null,
          report: byKey.get(`module:${row.module}`) ?? null,
          enabled: moduleEnabled(row.module, document),
        };
      }),
      hasAvatar: images.data.some((row) => row.kind === "avatar"),
      hasBanner: images.data.some((row) => row.kind === "banner"),
    };
  });

export const getBrandImages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ avatar: string | null; banner: string | null }> => {
    const { supabase, userId } = context;
    await assertViewer(supabase, userId);
    const images = await supabase.from("brand_images").select("kind, data_url");
    if (images.error) throw new Error("Could not load the pictures");
    const find = (kind: string) => images.data.find((row) => row.kind === kind)?.data_url ?? null;
    return { avatar: find("avatar"), banner: find("banner") };
  });

export const saveBranding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ branding: brandingSchema, nickname: nicknameSchema }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { supabase, userId } = context;
    await assertEditor(supabase, userId);
    const saved = await supabase
      .from("bot_settings")
      .update({ branding: toJson(data.branding), nickname: data.nickname })
      .eq("id", 1);
    if (saved.error) throw new Error("Could not save the branding");
    return { ok: true };
  });

export const saveBrandImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ kind: z.enum(IMAGE_KINDS), dataUrl: imageDataUrlSchema.nullable() }).parse(d),
  )
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { supabase, userId } = context;
    await assertEditor(supabase, userId);
    const result = data.dataUrl
      ? await supabase
          .from("brand_images")
          .upsert({ kind: data.kind, data_url: data.dataUrl, updated_at: new Date().toISOString() })
      : await supabase.from("brand_images").delete().eq("kind", data.kind);
    if (result.error) throw new Error("Could not save the picture");
    return { ok: true };
  });

export const setCommandEnabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ name: commandNameSchema, enabled: z.boolean() }).parse(d))
  .handler(async ({ data, context }): Promise<{ disabledCommands: string[] }> => {
    const { supabase, userId } = context;
    await assertEditor(supabase, userId);
    const command = await supabase.from("command_catalog").select("locked").eq("name", data.name).maybeSingle();
    if (command.error) throw new Error("Could not change the command");
    if (command.data?.locked && !data.enabled) throw new Error("This command can't be switched off");
    const current = await supabase.from("bot_settings").select("disabled_commands").eq("id", 1).single();
    if (current.error) throw new Error("Could not change the command");
    const disabledCommands = toggleCommand(current.data.disabled_commands, data.name, data.enabled);
    const saved = await supabase.from("bot_settings").update({ disabled_commands: disabledCommands }).eq("id", 1);
    if (saved.error) throw new Error("Could not change the command");
    return { disabledCommands };
  });

export interface ModuleDetail {
  module: string;
  label: string;
  defaults: JsonObject;
  saved: JsonObject | null;
  customizedAt: string | null;
  report: ApplyReport | null;
}

export const getModule = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ module: z.string().max(60) }).parse(d))
  .handler(async ({ data, context }): Promise<ModuleDetail | null> => {
    const { supabase, userId } = context;
    await assertViewer(supabase, userId);
    // An unknown name is a missing page, not an error.
    if (!moduleNameSchema.safeParse(data.module).success) return null;

    const [defaults, saved, report] = await Promise.all([
      supabase.from("module_defaults").select("label, document").eq("module", data.module).maybeSingle(),
      supabase.from("module_settings").select("document, updated_at").eq("module", data.module).maybeSingle(),
      supabase.from("apply_reports").select("*").eq("key", `module:${data.module}`).maybeSingle(),
    ]);
    if (defaults.error || saved.error || report.error) throw new Error("Could not load the settings");
    if (!defaults.data) return null;

    return {
      module: data.module,
      label: defaults.data.label || data.module,
      defaults: readStored(moduleDocumentSchema, defaults.data.document, {}),
      saved: saved.data ? readStored(moduleDocumentSchema.nullable(), saved.data.document, null) : null,
      customizedAt: saved.data?.updated_at ?? null,
      report: report.data ? (reportsByKey([report.data]).get(report.data.key) ?? null) : null,
    };
  });

export const saveModule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ module: moduleNameSchema, document: moduleDocumentSchema }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { supabase, userId } = context;
    await assertEditor(supabase, userId);
    const known = await supabase.from("module_defaults").select("module").eq("module", data.module).maybeSingle();
    if (known.error || !known.data) throw new Error("Unknown module");
    const saved = await supabase.from("module_settings").upsert({
      module: data.module,
      document: toJson(data.document),
      updated_at: new Date().toISOString(),
    });
    if (saved.error) throw new Error("Could not save the settings");
    return { ok: true };
  });

export const resetModule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ module: moduleNameSchema }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { supabase, userId } = context;
    await assertEditor(supabase, userId);
    const removed = await supabase.from("module_settings").delete().eq("module", data.module);
    if (removed.error) throw new Error("Could not reset the settings");
    return { ok: true };
  });

/** Flips a module's main switch, starting from its saved or standard settings. */
export const setModuleEnabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ module: moduleNameSchema, enabled: z.boolean() }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { supabase, userId } = context;
    await assertEditor(supabase, userId);
    const [defaults, saved] = await Promise.all([
      supabase.from("module_defaults").select("document").eq("module", data.module).maybeSingle(),
      supabase.from("module_settings").select("document").eq("module", data.module).maybeSingle(),
    ]);
    if (defaults.error || saved.error || !defaults.data) throw new Error("Unknown module");
    const document = readStored(moduleDocumentSchema, saved.data?.document ?? defaults.data.document, {});
    const path = moduleSwitchPath(data.module, document);
    if (!path || typeof getAt(document, path) !== "boolean") throw new Error("This module has no single switch");
    const result = await supabase.from("module_settings").upsert({
      module: data.module,
      document: toJson(setAt(document, path, data.enabled)),
      updated_at: new Date().toISOString(),
    });
    if (result.error) throw new Error("Could not change the module");
    return { ok: true };
  });

/** Every setting name of every module, for the search box. */
export const getSearchIndex = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SearchEntry[]> => {
    const { supabase, userId } = context;
    await assertViewer(supabase, userId);
    const defaults = await supabase.from("module_defaults").select("module, label, document").order("label");
    if (defaults.error) throw new Error("Could not load the settings");
    return defaults.data.flatMap((row) =>
      searchEntries(row.module, row.label || row.module, readStored(moduleDocumentSchema, row.document, {})),
    );
  });

/** Everything customized so far, as one file. */
export const exportSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SettingsFile> => {
    const { supabase, userId } = context;
    await assertViewer(supabase, userId);
    const saved = await supabase.from("module_settings").select("module, document").order("module");
    if (saved.error) throw new Error("Could not export the settings");
    const modules: SettingsFile["modules"] = {};
    for (const row of saved.data) {
      const document = readStored(moduleDocumentSchema.nullable(), row.document, null);
      if (document) modules[row.module] = document;
    }
    return { kind: "bot-dashboard-settings", version: 1, exportedAt: new Date().toISOString(), modules };
  });

/** Replaces the saved settings of every module in the file. Modules the bot doesn't have are skipped. */
export const importSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => settingsFileSchema.parse(d))
  .handler(async ({ data, context }): Promise<{ imported: string[]; skipped: string[] }> => {
    const { supabase, userId } = context;
    await assertEditor(supabase, userId);
    const known = await supabase.from("module_defaults").select("module");
    if (known.error) throw new Error("Could not import the settings");
    const names = new Set(known.data.map((row) => row.module));
    const imported = Object.keys(data.modules).filter((name) => names.has(name));
    const skipped = Object.keys(data.modules).filter((name) => !names.has(name));
    if (imported.length > 0) {
      const now = new Date().toISOString();
      const result = await supabase.from("module_settings").upsert(
        imported.map((name) => ({ module: name, document: toJson(data.modules[name]), updated_at: now })),
      );
      if (result.error) throw new Error("Could not import the settings");
    }
    return { imported, skipped };
  });
