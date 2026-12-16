"use client";

import { NotificationsBell } from "@/components/app/notifications-bell";
import { useClerk, useUser } from "@clerk/nextjs";
import { ArrowLeftRight, Compass, Inbox, LayoutGrid, Loader2, LogOut, Monitor, Moon, Package, Plus, ShieldCheck, Sun, UserRoundCog } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { createContext, Suspense, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { SessionGate, useMe } from "@/components/app/session";
import { Logo } from "@/components/brand/logo";
import { TourProvider, useTour } from "@/components/onboarding/tour";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { cn } from "@/lib/utils";

type NavKey = "browse" | "listings" | "requests" | "incoming" | "admin" | "new";

const DESKTOP_NAV: { key: NavKey; href: string; label: string }[] = [
  { key: "browse", href: "/tools", label: "Browse" },
  { key: "listings", href: "/listings", label: "My tools" },
  { key: "requests", href: "/requests", label: "Borrowing" },
  { key: "incoming", href: "/incoming", label: "Lending" },
];

function activeKey(pathname: string | null): NavKey | null {
  if (!pathname) return null;
  if (pathname === "/tools/new") return "new";
  if (pathname.startsWith("/tools")) return "browse";
  if (pathname.startsWith("/listings")) return "listings";
  if (pathname.startsWith("/requests")) return "requests";
  if (pathname.startsWith("/incoming")) return "incoming";
  if (pathname.startsWith("/admin")) return "admin";
  return null;
}

const SignOutContext = createContext<() => void>(() => {});

// Clerk drops the token before it navigates, so every mounted Convex query would re-run unauthenticated and
// flash its error state (or strand the user there on a slow network). Unmount the authenticated tree first.
function SigningOut({ onFailed }: { onFailed: () => void }) {
  const clerk = useClerk();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    clerk.signOut({ redirectUrl: "/sign-in" }).catch((error: unknown) => {
      console.error(error);
      toast.error("Couldn’t sign you out. Check your connection and try again.");
      onFailed();
    });
  }, [clerk, onFailed]);
  return (
    <ShellFrame live={false}>
      <div role="status" className="flex flex-col items-center gap-3 py-24 text-center text-sm text-muted-foreground">
        <Loader2 aria-hidden="true" className="size-6 animate-spin text-foreground" />
        Signing you out…
      </div>
    </ShellFrame>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [signingOut, setSigningOut] = useState(false);
  const [requestSignOut] = useState(() => () => setSigningOut(true));
  const [cancelSignOut] = useState(() => () => setSigningOut(false));
  if (signingOut) return <SigningOut onFailed={cancelSignOut} />;
  return (
    <SignOutContext.Provider value={requestSignOut}>
      <SessionGate
        fallback={
          <ShellFrame live={false}>
            <div className="space-y-6" aria-busy="true" aria-label="Loading">
              <Skeleton className="h-9 w-56" />
              <Skeleton className="h-4 w-40" />
              <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 sm:gap-6 lg:grid-cols-3">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-36 rounded-2xl" />
                ))}
              </div>
            </div>
          </ShellFrame>
        }
      >
        <TourProvider>
          <ShellFrame live>{children}</ShellFrame>
        </TourProvider>
      </SessionGate>
    </SignOutContext.Provider>
  );
}

function ShellFrame({ live, children }: { live: boolean; children: ReactNode }) {
  return (
    <div className="group/shell flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-[60] rounded-full bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 group-has-[[data-wide-page]]/shell:max-w-7xl sm:px-6 md:h-16">
          <Link href="/tools" className="inline-flex rounded-lg" aria-label="LendLoop, go to Browse">
            <Logo height={26} className="md:hidden" />
            <Logo height={28} className="hidden md:inline-flex" />
          </Link>
          <span className="flex-1 md:hidden" />
          <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
            {live ? (
              <Suspense fallback={<DesktopNav pathname={null} />}>
                <ActiveDesktopNav />
              </Suspense>
            ) : (
              <DesktopNav pathname={null} counts={false} />
            )}
          </nav>
          <Suspense fallback={<ListToolButton current={false} />}>
            <ActiveListToolButton />
          </Suspense>
          {live ? <NotificationsBell /> : <Skeleton className="size-10 rounded-full" />}
          <div className="flex size-10 items-center justify-center">
            {live ? <AccountMenu /> : <Skeleton className="size-9 rounded-full" />}
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 group-has-[[data-wide-page]]/shell:max-w-7xl px-4 pt-6 pb-tabbar outline-none sm:px-6 md:pt-10 md:pb-16">
        {children}
      </main>
      <Suspense fallback={<MobileTabBar pathname={null} live={false} />}>
        <ActiveMobileTabBar live={live} />
      </Suspense>
    </div>
  );
}

function ActiveListToolButton() {
  return <ListToolButton current={activeKey(usePathname()) === "new"} />;
}

function ListToolButton({ current }: { current: boolean }) {
  return (
    <span className="hidden md:contents">
      <Link
        href="/tools/new"
        data-tour="nav-new"
        aria-current={current ? "page" : undefined}
        className={cn(
          "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-[background-color,color,box-shadow,scale] duration-[120ms] ease-[var(--ease-out-soft)] active:scale-[0.96] [&_svg]:size-4",
          current
            ? "bg-background text-foreground shadow-xs ring-1 ring-ring/60"
            : "bg-primary text-primary-foreground hover:bg-primary/85",
        )}
      >
        <Plus aria-hidden="true" />
        List a tool
      </Link>
    </span>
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
              data-tour={`nav-${item.key}`}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm transition-colors duration-150",
                isActive ? "font-medium text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {item.label}
              {item.key === "incoming" && pending > 0 ? <CountBadge count={pending} /> : null}
              {isActive ? (
                <span aria-hidden="true" className="absolute inset-x-3.5 -bottom-[13px] h-0.5 rounded-full bg-ring" />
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
        "inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[0.6875rem] font-semibold text-primary-foreground tabular-nums shadow-xs ring-2 ring-background",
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
  { key: "requests", href: "/requests", label: "Borrowing", Icon: ArrowLeftRight },
  { key: "new", href: "/tools/new", label: "List", Icon: Plus },
  { key: "incoming", href: "/incoming", label: "Lending", Icon: Inbox },
  { key: "listings", href: "/listings", label: "My tools", Icon: Package },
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
                  data-tour={`nav-${key}`}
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
                data-tour={`nav-${key}`}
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

const THEMES = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
] as const;

function AccountMenu() {
  const me = useMe();
  const { user } = useUser();
  const clerk = useClerk();
  const signOut = useContext(SignOutContext);
  const tour = useTour();
  const { theme = "system", setTheme } = useTheme();
  const name = user?.fullName || user?.firstName || me?.firstName || "Your account";
  const email = user?.primaryEmailAddress?.emailAddress ?? user?.username ?? null;
  const imageUrl = user?.hasImage ? user.imageUrl : undefined;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="inline-flex size-10 items-center justify-center rounded-full transition-[scale] duration-[120ms] active:scale-[0.96]"
      >
        <NeighbourAvatar name={name} you imageUrl={imageUrl} size="sm" className="size-9 text-xs" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-64">
        <div className="flex items-center gap-3 px-2.5 pt-2 pb-3">
          <NeighbourAvatar name={name} you imageUrl={imageUrl} size="md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{name}</p>
            {email ? <p className="truncate text-xs text-muted-foreground">{email}</p> : null}
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => clerk.openUserProfile()}>
            <UserRoundCog aria-hidden="true" />
            Manage account
          </DropdownMenuItem>
          <DropdownMenuItem onClick={tour.start} disabled={tour.active}>
            <Compass aria-hidden="true" />
            Take the tour
          </DropdownMenuItem>
          {me?.role === "admin" ? (
            <DropdownMenuItem render={<Link href="/admin" />}>
              <ShieldCheck aria-hidden="true" />
              Admin
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme} onValueChange={(value) => setTheme(String(value))}>
            {THEMES.map(({ value, label, Icon }) => (
              <DropdownMenuRadioItem key={value} value={value} closeOnClick={false}>
                <Icon aria-hidden="true" />
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut}>
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
