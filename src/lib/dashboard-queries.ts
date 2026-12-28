import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";

import { allows } from "./access";
import { getAnalytics } from "./analytics.functions";
import { getCardPreview } from "./cards.functions";
import { getBrandImages, getCustomization, getModule, getSearchIndex } from "./customize.functions";
import { getPanels } from "./panels.functions";
import { getTeam } from "./team.functions";
import { getBotActivity, getServerTools } from "./tools.functions";
import { getDashboard } from "./dashboard.functions";

export const dashboardQuery = (server: string | undefined) =>
  queryOptions({
    queryKey: ["dashboard", server ?? null],
    queryFn: () => getDashboard({ data: { server: server ?? null } }),
    refetchInterval: 30_000,
  });

const authedRoute = getRouteApi("/_authenticated");

export function useDashboard() {
  const { server } = authedRoute.useSearch();
  return useSuspenseQuery(dashboardQuery(typeof server === "string" ? server : undefined)).data;
}

export const customizationQuery = queryOptions({
  queryKey: ["customization"],
  queryFn: () => getCustomization(),
  refetchInterval: 15_000,
});

export const brandImagesQuery = queryOptions({
  queryKey: ["brand-images"],
  queryFn: () => getBrandImages(),
  staleTime: 60_000,
});

export const moduleQuery = (module: string) =>
  queryOptions({
    queryKey: ["module", module],
    queryFn: () => getModule({ data: { module } }),
    refetchInterval: 15_000,
  });

/** True while the bot has sent an update in the last few minutes. */
export function useBotConnected(): boolean {
  const { botSeenAt } = useDashboard();
  if (!botSeenAt) return false;
  return Date.now() - Date.parse(botSeenAt) < 3 * 60_000;
}

/** False for viewers: they see everything but change nothing. */
export function useCanEdit(): boolean {
  return allows(useDashboard().access, "editor");
}

export const analyticsQuery = (server: string | null, days: number) =>
  queryOptions({
    queryKey: ["analytics", server, days],
    queryFn: () => getAnalytics({ data: { server, days } }),
    refetchInterval: 60_000,
  });

export const searchIndexQuery = queryOptions({
  queryKey: ["settings-search"],
  queryFn: () => getSearchIndex(),
  staleTime: 5 * 60_000,
});

export const teamQuery = queryOptions({
  queryKey: ["team"],
  queryFn: () => getTeam(),
});

export const panelsQuery = (server: string | null) =>
  queryOptions({
    queryKey: ["panels", server],
    queryFn: () => getPanels({ data: { server } }),
  });

export const serverToolsQuery = (server: string | null) =>
  queryOptions({
    queryKey: ["server-tools", server],
    queryFn: () => getServerTools({ data: { server } }),
  });

export const cardPreviewQuery = (id: string) =>
  queryOptions({
    queryKey: ["card-preview", id],
    queryFn: () => getCardPreview({ data: { id } }),
  });

export const botActivityQuery = queryOptions({
  queryKey: ["bot-activity"],
  queryFn: () => getBotActivity(),
});
