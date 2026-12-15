"use client";

import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Mobile-only action bar that sits above the tab bar. While mounted and visible it sets
 * `data-sticky-bar` on <body> so the shell's <main> adds matching bottom padding.
 */
export function StickyActionBar({
  children,
  visible = true,
  className,
}: {
  children: ReactNode;
  visible?: boolean;
  className?: string;
}) {
  useEffect(() => {
    if (!visible) return;
    document.body.dataset.stickyBar = "";
    return () => {
      delete document.body.dataset.stickyBar;
    };
  }, [visible]);

  return (
    <div
      inert={!visible}
      data-visible={visible}
      className={cn(
        "fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-border/60 bg-background/90 px-4 py-3 shadow-md backdrop-blur-md md:hidden",
        "transition-[opacity,translate] duration-200 ease-out-soft data-[visible=false]:pointer-events-none data-[visible=false]:translate-y-2 data-[visible=false]:opacity-0",
        className,
      )}
    >
      <div className="mx-auto flex max-w-2xl items-center gap-3">{children}</div>
    </div>
  );
}
