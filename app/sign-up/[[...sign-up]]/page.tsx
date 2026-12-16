import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthLayout } from "@/components/app/auth-layout";
import { SetupScreen } from "@/components/app/setup-screen";
import { isConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Join LendLoop" };

export default function SignUpPage() {
  if (!isConfigured) return <SetupScreen />;
  return (
    <AuthLayout
      title="Join your neighbourhood loop"
      body="Lend the tools sitting in your shed and borrow the ones you don’t own. It takes a minute."
    >
      <Suspense fallback={<div className="h-96 w-full max-w-md animate-pulse rounded-[20px] bg-muted" />}>
        <SignUp path="/sign-up" routing="path" signInUrl="/sign-in" fallbackRedirectUrl="/tools" />
      </Suspense>
    </AuthLayout>
  );
}
