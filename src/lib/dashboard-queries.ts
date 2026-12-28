import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";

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
  return useSuspenseQuery(dashboardQuery(server)).data;
}
