"use client";

import { Bell, BellRing } from "lucide-react";
import { ActionButton, type ActionButtonProps } from "@/components/app/action-button";
import { useWatchToggle } from "@/components/tools/use-watch-toggle";
import type { Id } from "@/lib/convex-api";
import { cn } from "@/lib/utils";

/** Toggles a "tell me when it's free" alert. Never render it on the viewer's own tool. */
export function NotifyButton({
  tool,
  size = "default",
  long = false,
  className,
}: {
  tool: { id: Id<"tools">; name: string; watching: boolean };
  size?: ActionButtonProps["size"];
  /** "Notify me when it’s free" instead of "Notify me". */
  long?: boolean;
  className?: string;
}) {
  const { toggle, pending } = useWatchToggle(tool);
  const on = tool.watching;
  return (
    <ActionButton
      type="button"
      size={size}
      variant={on ? "secondary" : "default"}
      // The optimistic flip already shows the result, so the label never switches to a spinner.
      aria-busy={pending || undefined}
      onClick={() => void toggle()}
      title={on ? "We’ll let you know when it’s free. Tap to turn this off." : undefined}
      className={cn(on && "text-foreground", className)}
    >
      {on ? <BellRing aria-hidden="true" /> : <Bell aria-hidden="true" />}
      {on ? "You’ll be notified" : long ? "Notify me when it’s free" : "Notify me"}
    </ActionButton>
  );
}
