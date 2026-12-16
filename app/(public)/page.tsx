import { ThemeToggle } from "@/components/app/theme-toggle";
import { Logo } from "@/components/brand/logo";
import { BrowseToolsLink } from "@/components/landing/browse-tools-link";
import { HeroLoop } from "@/components/landing/hero-loop";
import { HowItWorks } from "@/components/landing/how-it-works";
import styles from "@/components/landing/landing.module.css";
import { PublicToolBoard } from "@/components/landing/public-tool-board";
import { SignInCta } from "@/components/landing/sign-in-cta";
import { SignUpCta } from "@/components/landing/sign-up-cta";
import { StickyCta } from "@/components/landing/sticky-cta";
import { cn } from "@/lib/utils";

export default function LandingPage() {
  return (
    <div className={cn(styles.page, "flex min-h-dvh flex-col")}>
      <a
        href="#main"
        className="sr-only z-[60] rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:h-20 sm:px-6">
        <Logo height={28} />
        <nav aria-label="Landing" className="flex items-center gap-1 sm:gap-2">
          <a
            href="#how-it-works"
            className="hidden h-10 items-center rounded-full px-4 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:text-foreground md:inline-flex"
          >
            How it works
          </a>
          <SignInCta label="Sign in" variant="ghost" className="font-semibold" />
        </nav>
      </header>

      <main id="main" className="flex-1">
        <section
          id="hero"
          className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pt-6 pb-14 sm:px-6 sm:pt-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12 lg:pt-12 lg:pb-24"
        >
          <div className="min-w-0">
            <h1 className="rise-in font-display text-[2.5rem] leading-[2.625rem] font-bold tracking-[-0.03em] break-words text-balance sm:text-[3.5rem] sm:leading-[3.625rem] lg:text-[4.25rem] lg:leading-[4.25rem]">
              Borrow what you need. Lend what you don’t.
            </h1>
            <p className="rise-in mt-5 max-w-[40ch] text-lg leading-7 text-muted-foreground text-pretty [animation-delay:100ms] sm:mt-6 sm:text-xl sm:leading-8">
              Your neighbours already own the ladder, the drill and the tent. Ask to borrow it, bring it back when you’re done.
            </p>
            <div className="rise-in mt-8 flex flex-wrap items-center gap-x-5 gap-y-4 [animation-delay:200ms]">
              <SignUpCta size="lg" className="px-7" />
              <BrowseToolsLink />
            </div>
          </div>
          <div className="rise-in min-w-0 px-2 [animation-delay:200ms] sm:px-6 lg:px-0">
            <HeroLoop />
          </div>
        </section>

        <PublicToolBoard />

        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <HowItWorks />
        </div>

        <section aria-labelledby="close-heading" className="px-4 pb-16 sm:px-6 sm:pb-24">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-[28px] bg-foreground px-6 py-10 text-background sm:flex-row sm:items-center sm:justify-between sm:px-10 sm:py-12 dark:bg-secondary dark:text-foreground">
            <div className="min-w-0">
              <h2
                id="close-heading"
                className="font-display text-[1.75rem] leading-[2.125rem] font-bold tracking-[-0.02em] text-balance sm:text-[2.5rem] sm:leading-[2.75rem]"
              >
                Got a ladder doing nothing?
              </h2>
              <p className="mt-2 text-base opacity-80 sm:text-lg">List it in a minute and lend it up the road.</p>
            </div>
            <SignUpCta size="lg" className="shrink-0 px-7 max-sm:w-full" />
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 pb-28 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:pb-10">
          <div className="space-y-2">
            <Logo variant="wordmark" height={24} />
            <p className="text-sm">Borrow what you need. Lend what you don’t.</p>
            <p className="text-xs text-muted-foreground">A demo project. No real tools were harmed.</p>
          </div>
          <ThemeToggle className="self-start sm:self-auto" />
        </div>
      </footer>

      <StickyCta watchId="hero" />
    </div>
  );
}
