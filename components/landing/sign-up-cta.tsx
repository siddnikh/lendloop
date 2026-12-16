"use client";

import { SignUpButton } from "@clerk/nextjs";
import { ActionButton, type ActionButtonProps } from "@/components/app/action-button";
import styles from "@/components/landing/landing.module.css";
import { isConfigured } from "@/lib/env";
import { cn } from "@/lib/utils";

export function SignUpCta({ className, ...props }: Omit<ActionButtonProps, "children" | "variant">) {
  const button = (disabled: boolean) => (
    <ActionButton
      {...props}
      disabled={disabled}
      title={disabled ? "Sign-up is unavailable until Clerk keys are configured" : undefined}
      className={cn(styles.diecutButton, "font-semibold hover:bg-primary", className)}
    >
      Join LendLoop
    </ActionButton>
  );
  if (!isConfigured) return button(true);
  return (
    <SignUpButton mode="modal" forceRedirectUrl="/tools" signInForceRedirectUrl="/tools">
      {button(false)}
    </SignUpButton>
  );
}
