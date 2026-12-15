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
  secondaryAction,
  size = "page",
  headingLevel = 2,
  className,
}: {
  illustration?: IllustrationName;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  secondaryAction?: ReactNode;
  size?: "page" | "compact";
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const compact = size === "compact";
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return (
    <div className={cn("flex flex-col items-center px-4 text-center", compact ? "py-8" : "py-12", className)}>
      {illustration ? (
        <Illustration name={illustration} className={compact ? "mb-4 w-24" : "mb-6 w-44 sm:w-48"} />
      ) : null}
      <Heading className={cn("font-semibold text-balance", compact ? "text-base leading-6" : "text-xl leading-7")}>
        {title}
      </Heading>
      {body ? <p className="mt-2 max-w-[42ch] text-sm text-muted-foreground text-pretty">{body}</p> : null}
      {action || secondaryAction ? (
        <div className={cn("flex flex-wrap justify-center gap-2", compact ? "mt-5" : "mt-6")}>
          {action}
          {secondaryAction}
        </div>
      ) : null}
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
        "rounded-full transition-[background-color,color,box-shadow,scale] duration-[120ms] ease-[var(--ease-out-soft)] active:scale-[0.96]",
        variant === "outline" && "shadow-xs",
        className,
      )}
    >
      {children}
    </Link>
  );
}
