// Read as literal property accesses so Next inlines the NEXT_PUBLIC_ values into client bundles.
export const clerkPublishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
export const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL ?? "";

export const missingEnv = [
  !clerkPublishableKey && "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  !convexUrl && "NEXT_PUBLIC_CONVEX_URL",
].filter((name): name is string => Boolean(name));

export const isConfigured = missingEnv.length === 0;
