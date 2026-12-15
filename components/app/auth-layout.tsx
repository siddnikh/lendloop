import Link from "next/link";
import type { ReactNode } from "react";
import { Illustration } from "@/components/brand/illustration";
import { Logo } from "@/components/brand/logo";

export function AuthLayout({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="flex flex-col gap-6 px-6 pt-6 sm:px-10 lg:justify-between lg:bg-secondary lg:px-12 lg:py-10">
        <Link href="/" aria-label="LendLoop home" className="w-fit rounded-full">
          <Logo height={28} />
        </Link>
        <div className="hidden max-w-md space-y-4 lg:block">
          <Illustration name="hero-fallback" className="w-full max-w-sm" />
          <h1 className="font-display text-[2rem] leading-[2.375rem] font-[650] tracking-[-0.02em] text-balance">
            {title}
          </h1>
          <p className="text-base text-muted-foreground text-pretty">{body}</p>
        </div>
        <p className="hidden text-sm text-muted-foreground lg:block">
          Borrow what you need. Lend what you don’t.
        </p>
      </aside>
      <main id="main" className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10 sm:px-6">
        <div className="w-full max-w-md space-y-2 text-center lg:hidden">
          <h1 className="font-display text-[1.75rem] leading-[2.125rem] font-[650] tracking-[-0.02em] text-balance">
            {title}
          </h1>
          <p className="text-sm text-muted-foreground text-pretty">{body}</p>
        </div>
        {children}
      </main>
    </div>
  );
}
