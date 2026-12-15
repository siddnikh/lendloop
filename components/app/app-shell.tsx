"use client";

import { UserButton } from "@clerk/nextjs";
import { ArrowLeftRight, Inbox, LayoutGrid, Package, Plus, ShieldCheck, SunMoon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Suspense, type ReactNode } from "react";
import { LinkButton } from "@/components/app/states";
import { SessionGate, useMe } from "@/components/app/session";
import { Logo, LogoMark } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { cn } from "@/lib/utils";

type NavKey = "browse" | "listings" | "requests" | "incoming" | "admin" | "new";

const DESKTOP_NAV: { key: NavKey; href: string; label: string }[] = [
  { key: "browse", href: "/tools", label: "Browse" },
  { key: "listings", href: "/listings", label: "My Listings" },
  { key: "requests", href: "/requests", label: "My Requests" },
  { key: "incoming", href: "/incoming", label: "Incoming Requests" },
];

const PAGE_TITLES: Record<NavKey, string> = {
  browse: "Browse",
  listings: "My Listings",
  requests: "My Requests",
  incoming: "Incoming",
  admin: "Admin",
  new: "List a Tool",
};

function activeKey(pathname: string | null): NavKey | null {
  if (!pathname) return null;
  if (pathname === "/tools/new") return "new";
  if (pathname.startsWith("/tools")) return "browse";
  if (pathname.startsWith("/listings")) return "listings";
  if (pathname.startsWith("/requests") || pathname.startsWith("/loans")) return "requests";
  if (pathname.startsWith("/incoming")) return "incoming";
  if (pathname.startsWith("/admin")) return "admin";
  return null;
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <SessionGate
      fallback={
        <ShellFrame live={false}>
          <div className="space-y-6" aria-busy="true" aria-label="Loading">
            <Skeleton className="h-9 w-56" />
            <Skeleton className="h-4 w-40" />
            <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-36 rounded-xl" />
              ))}
            </div>
          </div>
        </ShellFrame>
      }
    >
      <ShellFrame live>{children}</ShellFrame>
    </SessionGate>
  );
}

function ShellFrame({ live, children }: { live: boolean; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-[60] rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6 md:h-16">
          <Link href="/tools" className="rounded-md md:hidden" aria-label="LendLoop, go to Browse">
            <LogoMark size={32} />
          </Link>
          <Link href="/tools" className="hidden rounded-md md:inline-flex" aria-label="LendLoop, go to Browse">
            <Logo height={28} />
          </Link>
          <Suspense fallback={<span className="flex-1 md:hidden" />}>
            <MobileTitle />
          </Suspense>
          <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
            {live ? (
              <Suspense fallback={<DesktopNav pathname={null} />}>
                <ActiveDesktopNav />
              </Suspense>
            ) : (
              <DesktopNav pathname={null} counts={false} />
            )}
          </nav>
          <LinkButton href="/tools/new" className="hidden md:inline-flex">
            <Plus aria-hidden="true" />
            List a Tool
          </LinkButton>
          <div className="flex size-10 items-center justify-center">{live ? <AccountMenu /> : <Skeleton className="size-8 rounded-full" />}</div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-tabbar outline-none sm:px-6 md:pt-10 md:pb-16">
        {children}
      </main>
      <Suspense fallback={<MobileTabBar pathname={null} live={false} />}>
        <ActiveMobileTabBar live={live} />
      </Suspense>
    </div>
  );
}

function MobileTitle() {
  const key = activeKey(usePathname());
  return (
    <p className="min-w-0 flex-1 truncate font-display text-lg font-semibold md:hidden">
      {key ? PAGE_TITLES[key] : ""}
    </p>
  );
}

function usePendingIncomingCount(enabled: boolean) {
  const incoming = useAppQuery(api.loans.listIncoming, enabled ? { status: "requested" } : "skip");
  return incoming.status === "success" ? incoming.data.length : 0;
}

function ActiveDesktopNav() {
  return <DesktopNav pathname={usePathname()} />;
}

function DesktopNav({ pathname, counts = true }: { pathname: string | null; counts?: boolean }) {
  const active = activeKey(pathname);
  const me = useMe();
  const pending = usePendingIncomingCount(counts);
  const items = me?.role === "admin" ? [...DESKTOP_NAV, { key: "admin" as const, href: "/admin", label: "Admin" }] : DESKTOP_NAV;
  return (
    <ul className="flex items-center gap-1">
      {items.map((item) => {
        const isActive = active === item.key;
        return (
          <li key={item.key}>
            <Link
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative inline-flex h-10 items-center gap-2 rounded-md px-3 text-sm transition-colors duration-150",
                isActive ? "font-medium text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {item.label}
              {item.key === "incoming" && pending > 0 ? <CountBadge count={pending} /> : null}
              {isActive ? (
                <span aria-hidden="true" className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-ring" />
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function CountBadge({ count, className }: { count: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[0.6875rem] font-semibold text-primary-foreground tabular-nums",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
      <span className="sr-only">{count === 1 ? " request waiting" : " requests waiting"}</span>
    </span>
  );
}

function ActiveMobileTabBar({ live }: { live: boolean }) {
  return <MobileTabBar pathname={usePathname()} live={live} />;
}

const TABS: { key: NavKey; href: string; label: string; Icon: typeof LayoutGrid }[] = [
  { key: "browse", href: "/tools", label: "Browse", Icon: LayoutGrid },
  { key: "requests", href: "/requests", label: "Requests", Icon: ArrowLeftRight },
  { key: "new", href: "/tools/new", label: "List", Icon: Plus },
  { key: "incoming", href: "/incoming", label: "Incoming", Icon: Inbox },
  { key: "listings", href: "/listings", label: "Listings", Icon: Package },
];

function MobileTabBar({ pathname, live }: { pathname: string | null; live: boolean }) {
  const active = activeKey(pathname);
  const pending = usePendingIncomingCount(live);
  return (
    <nav
      aria-label="Tabs"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 pb-safe backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden"
    >
      <ul className="grid h-16 grid-cols-5">
        {TABS.map(({ key, href, label, Icon }) => {
          const isActive = active === key;
          if (key === "new") {
            return (
              <li key={key} className="flex items-center justify-center">
                <Link
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  className="flex flex-col items-center gap-0.5 text-[0.6875rem] font-medium"
                >
                  <span className="flex size-12 -translate-y-2 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform duration-[120ms] active:scale-[0.96]">
                    <Icon aria-hidden="true" className="size-6" />
                  </span>
                  <span className="-mt-2">{label}</span>
                </Link>
              </li>
            );
          }
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium transition-colors duration-150",
                  isActive ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <span className="relative">
                  <Icon aria-hidden="true" className={cn("size-5", isActive && "text-link")} />
                  {key === "incoming" && pending > 0 ? (
                    <CountBadge count={pending} className="absolute -top-2 -right-3 h-4 min-w-4 px-1 text-[0.625rem]" />
                  ) : null}
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const THEME_LABELS: Record<string, string> = { light: "Light", dark: "Dark", system: "System" };
const NEXT_THEME: Record<string, string> = { system: "light", light: "dark", dark: "system" };

function AccountMenu() {
  const me = useMe();
  const { theme = "system", setTheme } = useTheme();
  const themeAction = (
    <UserButton.Action
      label={`Theme: ${THEME_LABELS[theme] ?? "System"}`}
      labelIcon={<SunMoon className="size-4" />}
      onClick={() => setTheme(NEXT_THEME[theme] ?? "system")}
    />
  );
  return (
    <UserButton>
      {me?.role === "admin" ? (
        <UserButton.MenuItems>
          <UserButton.Link label="Admin" labelIcon={<ShieldCheck className="size-4" />} href="/admin" />
          {themeAction}
        </UserButton.MenuItems>
      ) : (
        <UserButton.MenuItems>{themeAction}</UserButton.MenuItems>
      )}
    </UserButton>
  );
}
