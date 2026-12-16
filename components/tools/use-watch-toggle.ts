"use client";

import { useClerk } from "@clerk/nextjs";
import { useMutation } from "convex/react";
import type { OptimisticLocalStore } from "convex/browser";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { api, type Id } from "@/lib/convex-api";
import { errorInfo } from "@/lib/errors";

function setWatching(store: OptimisticLocalStore, toolId: Id<"tools">, watching: boolean) {
  for (const { args, value } of store.getAllQueries(api.tools.list)) {
    if (!value) continue;
    store.setQuery(
      api.tools.list,
      args,
      value.map((tool) => (tool.id === toolId ? { ...tool, watching } : tool)),
    );
  }
  const detail = store.getQuery(api.tools.get, { toolId });
  if (detail) store.setQuery(api.tools.get, { toolId }, { ...detail, watching });
}

/**
 * "Notify me" for a tool that's out. The flip shows at once through Convex's optimistic
 * update, which Convex rolls back by itself if the mutation fails.
 */
export function useWatchToggle(tool: { id: Id<"tools">; name: string; watching: boolean }) {
  const clerk = useClerk();
  const watch = useMutation(api.watches.watch).withOptimisticUpdate((store, { toolId }) =>
    setWatching(store, toolId, true),
  );
  const unwatch = useMutation(api.watches.unwatch).withOptimisticUpdate((store, { toolId }) =>
    setWatching(store, toolId, false),
  );
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);

  const toggle = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    const turningOn = !tool.watching;
    try {
      await (turningOn ? watch : unwatch)({ toolId: tool.id });
      toast.success(
        turningOn
          ? `We’ll let you know here and on Discord when the ${tool.name} is free.`
          : `Okay, no alert for the ${tool.name}.`,
      );
    } catch (error) {
      const fallback = turningOn
        ? "Couldn’t turn on the alert. Check your connection and try again."
        : "Couldn’t turn off the alert. Check your connection and try again.";
      const info = errorInfo(error, fallback);
      if (info.code === "UNAUTHENTICATED") {
        toast.error("Your session ended. Sign in again to pick up where you left off.", {
          action: { label: "Sign in", onClick: () => clerk.openSignIn({ forceRedirectUrl: window.location.href }) },
        });
      } else {
        if (info.code === "UNKNOWN") console.error(error);
        toast.error(info.message, {
          action: info.code === "UNKNOWN" ? { label: "Try again", onClick: () => void toggle() } : undefined,
        });
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  return { toggle, pending };
}
