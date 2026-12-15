import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import { CelebrationLayer } from "@/components/app/celebration-layer";
import { ConvexClientProvider } from "@/components/providers/convex-client-provider";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { clerkAppearance } from "@/lib/clerk-appearance";
import { isConfigured } from "@/lib/env";
import { cn } from "@/lib/utils";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  axes: ["opsz"],
});

const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "LendLoop · Borrow what you need. Lend what you don’t.", template: "%s · LendLoop" },
  description:
    "A neighbourhood tool-lending board. List the drill in your shed, borrow a neighbour’s ladder, and get a friendly reminder when it’s due back.",
  applicationName: "LendLoop",
  appleWebApp: { title: "LendLoop", statusBarStyle: "default" },
  openGraph: { type: "website", siteName: "LendLoop" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FDFDFA" },
    { media: "(prefers-color-scheme: dark)", color: "#12100D" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const content = (
    <TooltipProvider delay={300}>
      {children}
      <CelebrationLayer />
      <Toaster
        position="bottom-right"
        mobileOffset={{ bottom: "calc(4.5rem + env(safe-area-inset-bottom))" }}
        closeButton
      />
    </TooltipProvider>
  );

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(geistSans.variable, geistMono.variable, bricolage.variable, "antialiased")}
    >
      <body className="min-h-dvh">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {isConfigured ? (
            <ClerkProvider
              appearance={clerkAppearance}
              signInUrl="/sign-in"
              signUpUrl="/sign-up"
              signInFallbackRedirectUrl="/tools"
              signUpFallbackRedirectUrl="/tools"
              afterSignOutUrl="/"
            >
              <ConvexClientProvider>{content}</ConvexClientProvider>
            </ClerkProvider>
          ) : (
            content
          )}
        </ThemeProvider>
      </body>
    </html>
  );
}
