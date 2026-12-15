import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthLayout } from "@/components/app/auth-layout";
import { SetupScreen } from "@/components/app/setup-screen";
import { isConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Sign In" };

export default function SignInPage() {
  if (!isConfigured) return <SetupScreen />;
  return (
    <AuthLayout
      title="Welcome Back to the Loop"
      body="Sign in to see what your neighbours are lending and pick up where you left off."
    >
      <Suspense fallback={<div className="h-96 w-full max-w-md animate-pulse rounded-[20px] bg-muted" />}>
        <SignIn path="/sign-in" routing="path" signUpUrl="/sign-up" fallbackRedirectUrl="/tools" />
      </Suspense>
    </AuthLayout>
  );
}
