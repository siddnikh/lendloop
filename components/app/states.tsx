"use client";

import { RotateCcw } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ActionButton } from "@/components/app/action-button";
import { useRetry } from "@/components/app/retryable";
import { Illustration, type IllustrationName } from "@/components/brand/illustration";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function EmptyState({
  illustration,
  title,
  body,
  action,
  className,
}: {
  illustration?: IllustrationName;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-4 py-12 text-center", className)}>
      {illustration ? <Illustration name={illustration} className="mb-6 w-44 sm:w-48" /> : null}
      <h2 className="text-xl leading-7 font-semibold text-balance">{title}</h2>
      {body ? <p className="mt-2 max-w-[42ch] text-sm text-muted-foreground text-pretty">{body}</p> : null}
      {action ? <div className="mt-6 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title,
  body = "This is usually a brief connection issue.",
  onRetry,
  className,
}: {
  title: string;
  body?: ReactNode;
  onRetry?: () => void;
  className?: string;
}) {
  const contextRetry = useRetry();
  const retry = onRetry ?? contextRetry;
  return (
    <div role="alert" className={cn("flex flex-col items-center px-4 py-12 text-center", className)}>
      <Illustration name="error" className="mb-6 w-40" />
      <h2 className="text-xl leading-7 font-semibold text-balance">{title}</h2>
      <p className="mt-2 max-w-[42ch] text-sm text-muted-foreground text-pretty">{body}</p>
      {retry ? (
        <ActionButton variant="outline" className="mt-6" onClick={retry}>
          <RotateCcw aria-hidden="true" />
          Try Again
        </ActionButton>
      ) : null}
    </div>
  );
}

export function LinkButton({
  href,
  variant = "default",
  size = "default",
  className,
  children,
}: {
  href: string;
  variant?: "default" | "outline" | "ghost" | "secondary";
  size?: "sm" | "default" | "lg";
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        buttonVariants({ variant }),
        size === "sm" ? "h-9 px-3" : size === "lg" ? "h-11 px-5 text-base" : "h-10 px-4",
        "rounded-md transition-[background-color,color,box-shadow,scale] duration-[120ms] active:scale-[0.96] active:translate-y-0",
        variant === "outline" && "shadow-xs",
        className,
      )}
    >
      {children}
    </Link>
  );
}
