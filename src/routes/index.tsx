import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";

import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Bot Dashboard" },
      {
        name: "description",
        content: "Live overview of your Discord bot: servers, commands, moderation, tickets and more.",
      },
      { property: "og:title", content: "Bot Dashboard" },
      {
        property: "og:description",
        content: "Live overview of your Discord bot: servers, commands, moderation, tickets and more.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

// Sends signed-in visitors to the dashboard and everyone else to sign-in. The session
// lives in the browser, so the choice is made after the page loads.
function Index() {
  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      void navigate({ to: data.session ? "/overview" : "/auth", replace: true });
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
      <Loader2 className="size-5 animate-spin" aria-label="Loading" />
    </div>
  );
}
