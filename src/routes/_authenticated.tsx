import {
  Link,
  Outlet,
  createFileRoute,
  redirect,
  useRouter,
  useRouterState,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import {
  Activity,
  BarChart3,
  Bot,
  ChevronRight,
  Gavel,
  Gift,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Palette,
  PlugZap,
  ShieldOff,
  SlidersHorizontal,
  TerminalSquare,
  Ticket,
  Trophy,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { useEffect } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { supabase } from "@/integrations/supabase/client";
import { ACCESS_LABELS } from "@/lib/access";
import { customizationQuery, dashboardQuery, useDashboard } from "@/lib/dashboard-queries";

type NavPath =
  | "/overview"
  | "/commands"
  | "/leaderboard"
  | "/activity"
  | "/analytics"
  | "/team"
  | "/cases"
  | "/tickets"
  | "/giveaways"
  | "/suggestions"
  | "/branding"
  | "/settings"
  | "/connect";

const navGroups: {
  label: string | null;
  items: { to: NavPath; title: string; icon: LucideIcon; ownerOnly?: boolean }[];
}[] = [
  {
    label: null,
    items: [
      { to: "/overview", title: "Overview", icon: LayoutDashboard },
      { to: "/commands", title: "Commands", icon: TerminalSquare },
      { to: "/leaderboard", title: "Leaderboard", icon: Trophy },
      { to: "/activity", title: "Activity", icon: Activity },
      { to: "/analytics", title: "Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Customize",
    items: [
      { to: "/branding", title: "Branding", icon: Palette },
      { to: "/settings", title: "Module Settings", icon: SlidersHorizontal },
    ],
  },
  { label: "Moderation", items: [{ to: "/cases", title: "Moderation Cases", icon: Gavel }] },
  { label: "Support", items: [{ to: "/tickets", title: "Tickets", icon: Ticket }] },
  {
    label: "Community",
    items: [
      { to: "/giveaways", title: "Giveaways", icon: Gift },
      { to: "/suggestions", title: "Suggestions", icon: Lightbulb },
    ],
  },
  {
    label: "Setup",
    items: [
      { to: "/team", title: "Team access", icon: UsersRound, ownerOnly: true },
      { to: "/connect", title: "Connect bot", icon: PlugZap, ownerOnly: true },
    ],
  },
];

export const Route = createFileRoute("/_authenticated")({
  // The session lives in the browser, so these pages render there.
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { server?: string } => {
    const server = search["server"];
    return typeof server === "string" && /^\d{1,32}$/.test(server) ? { server } : {};
  },
  loaderDeps: ({ search }) => ({ server: search.server }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/auth" });
  },
  loader: async ({ context, deps }) => {
    const dashboard = await context.queryClient.ensureQueryData(dashboardQuery(deps.server));
    // People without access get the "No access" screen and never load the bot's settings.
    if (dashboard.access) await context.queryClient.ensureQueryData(customizationQuery);
    return dashboard;
  },
  component: DashboardLayout,
  errorComponent: LayoutError,
  notFoundComponent: () => (
    <div className="p-10 text-center text-sm text-muted-foreground">This page doesn't exist.</div>
  ),
});

function LayoutError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  console.error(error);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-center">
      <div>
        <h1 className="text-lg font-semibold">The dashboard didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">Please try again in a moment.</p>
        <Button
          className="mt-5"
          onClick={() => {
            void router.invalidate();
            reset();
          }}
        >
          Try again
        </Button>
      </div>
    </div>
  );
}

async function signOut() {
  await supabase.auth.signOut();
}

function NavLinks() {
  const { server } = Route.useSearch();
  const { setOpenMobile } = useSidebar();
  const { isOwner } = useDashboard();
  const search = server ? { server } : {};
  const groups = navGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => isOwner || !item.ownerOnly) }))
    .filter((group) => group.items.length > 0);
  return (
    <>
      {groups.map((group) => (
        <SidebarGroup key={group.label ?? "main"}>
          {group.label ? (
            <SidebarGroupLabel className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {group.label}
            </SidebarGroupLabel>
          ) : null}
          <SidebarGroupContent>
            <SidebarMenu>
              {group.items.map((item) => (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton asChild className="h-10 rounded-md px-3 text-[13px] data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground data-[active=true]:font-semibold">
                    <Link
                      to={item.to}
                      search={search}
                      onClick={() => setOpenMobile(false)}
                      activeProps={{ "data-active": "true" }}
                    >
                      <item.icon />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </>
  );
}

function DashboardLayout() {
  const dashboard = useDashboard();
  const router = useRouter();
  const navigate = Route.useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const currentPage = navGroups.flatMap((group) => group.items).find((item) =>
    pathname === item.to || pathname.startsWith(`${item.to}/`),
  )?.title ?? "Dashboard";

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") void router.navigate({ to: "/auth" });
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  if (!dashboard.access) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-sm text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-xl bg-destructive/15 text-destructive">
            <ShieldOff className="size-6" />
          </span>
          <h1 className="mt-5 text-xl font-semibold">No access</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {dashboard.email ? `${dashboard.email} hasn't` : "This account hasn't"} been given access
            to this dashboard. Ask its owner to invite this email address, or sign in with another
            account.
          </p>
          <Button variant="outline" className="mt-6" onClick={() => void signOut()}>
            <LogOut />
            Sign out
          </Button>
        </div>
      </main>
    );
  }

  const bot = dashboard.snapshot?.bot ?? null;
  const botName = bot?.username || "Bot Dashboard";
  const activeServer = dashboard.snapshot?.guildId;

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="gap-4 border-b border-sidebar-border px-5 py-5">
          <div className="flex items-center gap-3">
            <Avatar className="size-9 shrink-0 rounded-lg">
              {bot?.avatarUrl ? <AvatarImage src={bot.avatarUrl} alt="" /> : null}
              <AvatarFallback className="rounded-lg bg-(image:--gradient-primary) text-primary-foreground">
                <Bot className="size-5" />
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">{botName}</p>
              <p className="truncate text-xs text-muted-foreground">
                {bot ? "Dashboard" : "Not connected"}
              </p>
            </div>
          </div>
          {dashboard.servers.length > 1 && activeServer ? (
            <Select
              value={activeServer}
              onValueChange={(server) => void navigate({ to: ".", search: { server } })}
            >
              <SelectTrigger aria-label="Server" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {dashboard.servers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </SidebarHeader>
        <SidebarContent className="gap-1 px-2 py-3">
          <NavLinks />
        </SidebarContent>
        <SidebarFooter className="border-t border-sidebar-border p-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">
                {dashboard.email ?? "Signed in"}
              </p>
              <p className="text-xs text-muted-foreground">{ACCESS_LABELS[dashboard.access]}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Sign out"
              className="shrink-0"
              onClick={() => void signOut()}
            >
              <LogOut />
            </Button>
          </div>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur md:px-8">
          <div className="flex min-w-0 items-center gap-3">
          <SidebarTrigger aria-label="Open menu" />
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span className="hidden text-muted-foreground sm:inline">Dashboard</span>
            <ChevronRight className="hidden size-3.5 text-muted-foreground sm:block" />
            <span className="truncate font-medium">{currentPage}</span>
          </div>
          </div>
          <span className="flex shrink-0 items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs text-muted-foreground">
            <span className={`size-1.5 rounded-full ${bot ? "bg-success" : "bg-muted-foreground"}`} />
            {bot ? "Connected" : "Not connected"}
          </span>
        </header>
        <div className="mx-auto w-full max-w-7xl px-4 py-6 pb-12 md:px-8 md:py-8 lg:px-10">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
