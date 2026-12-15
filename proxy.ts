import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const APP_PREFIXES = ["/tools", "/listings", "/requests", "/incoming", "/loans", "/admin"];

function isAppRoute(pathname: string) {
  return APP_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

const withClerk = clerkMiddleware(async (auth, req) => {
  const { pathname } = req.nextUrl;
  if (isAppRoute(pathname)) {
    await auth.protect();
    return;
  }
  if (pathname === "/") {
    const { userId } = await auth();
    if (userId) return NextResponse.redirect(new URL("/tools", req.url));
  }
});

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
