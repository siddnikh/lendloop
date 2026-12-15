import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const APP_PREFIXES = ["/tools", "/listings", "/requests", "/incoming", "/loans", "/admin"];

function isAppRoute(pathname: string) {
  return APP_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function sameOriginRedirect(target: string | null, base: string): URL {
  const fallback = new URL("/tools", base);
  if (!target) return fallback;
  try {
    const url = new URL(target, base);
    return url.origin === fallback.origin ? url : fallback;
  } catch {
    return fallback;
  }
}

const AUTH_PAGES = ["/sign-in", "/sign-up"];

const withClerk = clerkMiddleware(
  async (auth, req) => {
    const { pathname } = req.nextUrl;
    if (isAppRoute(pathname)) {
      await auth.protect();
      return;
    }
    // Only the bare page: Clerk's own multi-step routes under /sign-in/* must keep working mid-flow.
    if (pathname === "/" || AUTH_PAGES.includes(pathname)) {
      const { userId } = await auth();
      if (userId) {
        return NextResponse.redirect(sameOriginRedirect(req.nextUrl.searchParams.get("redirect_url"), req.url));
      }
    }
  },
  { signInUrl: "/sign-in", signUpUrl: "/sign-up" },
);

// Without Clerk keys clerkMiddleware throws on every request, so the app falls back to its setup screen instead.
export default process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
  ? withClerk
  : () => NextResponse.next();

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};
