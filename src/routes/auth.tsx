import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Bot } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sign in · Bot Dashboard" },
      { name: "description", content: "Sign in to open your Discord bot dashboard." },
      { property: "og:title", content: "Sign in · Bot Dashboard" },
      { property: "og:description", content: "Sign in to open your Discord bot dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/overview" });
  },
  component: AuthPage,
});

function GoogleLogo() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" className="size-[18px]">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

// Google's dark button theme; the Lovable button is sized to match it.
const providerButton =
  "h-11 w-full gap-2.5 border px-3 text-sm font-medium [&_svg]:size-[18px]";

function AuthPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState<"google" | "lovable" | null>(null);

  async function signIn(provider: "google" | "lovable") {
    setBusy(provider);
    const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      setBusy(null);
      toast.error("Sign-in didn't complete. Please try again.");
      return;
    }
    if (result.redirected) return;
    await navigate({ to: "/overview" });
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl"
      />
      <div className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-8 shadow-(--shadow-glow)">
        <span className="grid size-12 place-items-center rounded-xl bg-(image:--gradient-primary) text-primary-foreground">
          <Bot className="size-6" />
        </span>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Bot Dashboard</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Sign in to see your servers, commands, moderation cases and tickets in one place.
        </p>
        <div className="mt-8 space-y-3">
          <Button
            type="button"
            variant="outline"
            disabled={busy !== null}
            onClick={() => void signIn("google")}
            className={`${providerButton} border-[#8E918F] bg-[#131314] text-[#E3E3E3] hover:bg-[#1f1f20] hover:text-[#E3E3E3]`}
          >
            <GoogleLogo />
            Continue with Google
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy !== null}
            onClick={() => void signIn("lovable")}
            className={providerButton}
          >
            <LovableMark />
            Continue with Lovable
          </Button>
        </div>
        <p className="mt-6 text-xs text-muted-foreground">
          The first person to sign in becomes the owner of this dashboard.
        </p>
      </div>
    </main>
  );
}
