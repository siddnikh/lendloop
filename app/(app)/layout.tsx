import type { Metadata } from "next";
import { AppShell } from "@/components/app/app-shell";
import { SetupScreen } from "@/components/app/setup-screen";
import { isConfigured } from "@/lib/env";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  if (!isConfigured) return <SetupScreen />;
  return <AppShell>{children}</AppShell>;
}
