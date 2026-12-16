import { Logo } from "@/components/brand/logo";
import { missingEnv } from "@/lib/env";

export function SetupScreen() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-8 px-4 py-16 sm:px-6">
      <Logo height={32} />
      <div className="space-y-3">
        <h1 className="font-display text-3xl font-[650] tracking-[-0.02em] text-balance">
          Finish setting up LendLoop
        </h1>
        <p className="text-muted-foreground text-pretty">
          The app needs its Clerk and Convex keys before anyone can sign in. Add the missing values to{" "}
          <code className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-sm">.env.local</code> (or the Vercel
          project settings), then restart the dev server.
        </p>
      </div>
      <div className="rounded-2xl bg-card p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Missing environment variables</h2>
        <ul className="mt-3 space-y-2">
          {missingEnv.map((name) => (
            <li key={name}>
              <code translate="no" className="font-mono text-sm">
                {name}
              </code>
            </li>
          ))}
          {missingEnv.includes("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY") ? (
            <li>
              <code translate="no" className="font-mono text-sm">
                CLERK_SECRET_KEY
              </code>{" "}
              <span className="text-sm text-muted-foreground">(server only, used by the proxy)</span>
            </li>
          ) : null}
        </ul>
      </div>
      <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground marker:text-foreground">
        <li>In the Clerk dashboard, create an application and activate the Convex integration.</li>
        <li>Copy the publishable and secret keys into the variables above.</li>
        <li>
          Run <code className="font-mono">bunx convex dev</code> to get <code className="font-mono">NEXT_PUBLIC_CONVEX_URL</code>, and
          set <code className="font-mono">CLERK_JWT_ISSUER_DOMAIN</code> on the Convex deployment.
        </li>
      </ol>
    </main>
  );
}
