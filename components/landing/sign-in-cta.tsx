"use client";

import { SignInButton } from "@clerk/nextjs";
import { ActionButton, type ActionButtonProps } from "@/components/app/action-button";
import { isConfigured } from "@/lib/env";

export function SignInCta({
  label = "Sign in to lend or borrow",
  ...props
}: Omit<ActionButtonProps, "children"> & { label?: string }) {
  if (!isConfigured) {
    return (
      <ActionButton {...props} disabled title="Sign-in is unavailable until Clerk keys are configured">
        {label}
      </ActionButton>
    );
  }
  return (
    <SignInButton mode="modal" forceRedirectUrl="/tools" signUpForceRedirectUrl="/tools">
      <ActionButton {...props}>{label}</ActionButton>
    </SignInButton>
  );
}
