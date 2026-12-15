"use client";

import { useAuth } from "@clerk/nextjs";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import type { ReactNode } from "react";
import { convexUrl } from "@/lib/env";

const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

// When Clerk's native Convex integration is on, the provider sends the bare session
// token (aud "convex", no email or name). Hiding sessionClaims forces the "convex"
// JWT template, which carries the email, email_verified and given_name that admin
// checks and display names depend on.
function useAuthWithConvexTemplate() {
  return { ...useAuth(), sessionClaims: undefined };
}

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  if (!convex) return children;
  return (
    <ConvexProviderWithClerk client={convex} useAuth={useAuthWithConvexTemplate}>
      {children}
    </ConvexProviderWithClerk>
  );
}
