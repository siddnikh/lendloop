"use client";

import { SignInButton } from "@clerk/nextjs";
import { ActionButton, type ActionButtonProps } from "@/components/app/action-button";
import { isConfigured } from "@/lib/env";

export function SignInCta(props: Omit<ActionButtonProps, "children">) {
  if (!isConfigured) {
    return (
      <ActionButton {...props} disabled title="Sign-in is unavailable until Clerk keys are configured">
        Sign in to lend or borrow
      </ActionButton>
    );
  }
  return (
    <SignInButton mode="modal" forceRedirectUrl="/tools" signUpForceRedirectUrl="/tools">
      <ActionButton {...props}>Sign in to lend or borrow</ActionButton>
    </SignInButton>
  );
}
