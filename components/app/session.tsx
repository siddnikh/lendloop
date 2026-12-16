"use client";

import { RedirectToSignIn, useAuth, useUser } from "@clerk/nextjs";
import { useConvexAuth, useMutation } from "convex/react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ErrorState } from "@/components/app/states";
import { api, type Me } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { errorInfo } from "@/lib/errors";

const MeContext = createContext<Me | null>(null);

export function useMe(): Me | null {
  return useContext(MeContext);
}

/** Your own uploaded photo: what neighbours see, or Clerk's copy until the server has it. */
export function useMyImageUrl(): string | null {
  const me = useMe();
  const { user } = useUser();
  return me?.imageUrl ?? (user?.hasImage ? user.imageUrl : null);
}

type BootState = { status: "pending" } | { status: "ready" } | { status: "error"; message: string };

// Queries can't create rows, so the users row is upserted once per session before any page queries run.
export function SessionGate({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const { isLoaded: clerkLoaded, isSignedIn } = useAuth();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const ensureCurrent = useMutation(api.users.ensureCurrent);
  const [boot, setBoot] = useState<BootState>({ status: "pending" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    ensureCurrent({})
      .then(() => !cancelled && setBoot({ status: "ready" }))
      .catch((error: unknown) => {
        console.error(error);
        if (!cancelled) {
          setBoot({
            status: "error",
            message: errorInfo(error, "We couldn’t finish signing you in. Check your connection and try again.")
              .message,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, ensureCurrent, attempt]);

  if (clerkLoaded && !isSignedIn) return <RedirectToSignIn />;

  if (clerkLoaded && isSignedIn && !isLoading && !isAuthenticated) {
    return (
      <ErrorState
        title="We couldn’t load your account"
        body="You’re signed in, but we couldn’t load your LendLoop account. Try again in a moment."
        onRetry={() => window.location.reload()}
      />
    );
  }

  if (boot.status === "error") {
    return (
      <ErrorState
        title="Couldn’t finish signing you in"
        body={boot.message}
        onRetry={() => {
          setBoot({ status: "pending" });
          setAttempt((n) => n + 1);
        }}
      />
    );
  }

  if (boot.status !== "ready") return fallback;

  return <MeProvider>{children}</MeProvider>;
}

function MeProvider({ children }: { children: ReactNode }) {
  const me = useAppQuery(api.users.me, {});
  return <MeContext.Provider value={me.status === "success" ? me.data : null}>{children}</MeContext.Provider>;
}
