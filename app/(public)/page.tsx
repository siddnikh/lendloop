import { ThemeToggle } from "@/components/app/theme-toggle";
import { Illustration } from "@/components/brand/illustration";
import { Logo } from "@/components/brand/logo";
import { LoopRings } from "@/components/brand/loop-rings";
import { PublicToolBoard } from "@/components/landing/public-tool-board";
import { SignInCta } from "@/components/landing/sign-in-cta";
import { StepArt, type StepArtName } from "@/components/landing/step-art";
import { StickyCta } from "@/components/landing/sticky-cta";

const STEPS: { title: string; art: StepArtName; body: string }[] = [
  { title: "List", art: "list", body: "Add a tool you’d lend. Takes a minute." },
  { title: "Request", art: "request", body: "Pick dates. The owner gets a ping and says yes or no." },
  {
    title: "Return",
    art: "return",
    body: "We send a friendly reminder if it’s late. Mark it returned and the loop closes.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-[60] rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo height={28} />
        <SignInCta variant="outline" className="hidden sm:inline-flex" />
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6">
        <section
          id="hero"
          className="grid items-center gap-8 pt-6 pb-12 sm:pt-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12 lg:pt-16 lg:pb-20"
        >
          <div className="space-y-6">
            <p className="rise-in flex items-center gap-2.5 text-xs font-semibold tracking-[0.12em] text-link uppercase">
              <LoopRings state="linked" animate size={34} className="text-foreground" />
              A neighbourhood tool-lending board
            </p>
            <h1 className="rise-in font-display text-[2.25rem] leading-[2.5rem] font-bold tracking-[-0.03em] text-balance [animation-delay:100ms] sm:text-5xl sm:leading-[3.25rem] lg:text-[3.5rem] lg:leading-[3.75rem]">
              Borrow what you need. Lend what you don’t.
            </h1>
            <p className="rise-in max-w-[46ch] text-lg leading-7 text-muted-foreground text-pretty [animation-delay:200ms]">
              Your neighbours already own the ladder, the drill and the tent. Ask to borrow, then bring it back.
            </p>
            <div className="rise-in [animation-delay:300ms]">
              <SignInCta size="lg" />
            </div>
          </div>
          <div className="rise-in flex justify-center [animation-delay:200ms] lg:justify-end">
            <Illustration name="hero-fallback" className="h-[200px] w-auto sm:h-72 lg:h-auto lg:w-full lg:max-w-md" />
          </div>
        </section>

        <PublicToolBoard />

        <section aria-labelledby="how-heading" className="py-16 sm:py-20">
          <h2 id="how-heading" className="text-xl leading-7 font-semibold">
            How It Works
          </h2>
          <ol className="mt-6 grid divide-y border-y md:grid-cols-3 md:divide-x md:divide-y-0">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex items-center gap-4 py-6 md:flex-col md:items-start md:gap-3 md:px-6 md:first:pl-0 md:last:pr-0">
                <StepArt name={step.art} className="shrink-0" />
                <div>
                  <h3 className="flex items-center gap-2 text-base font-semibold">
                    <span
                      aria-hidden="true"
                      className="inline-flex size-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground tabular-nums"
                    >
                      {i + 1}
                    </span>
                    <span className="sr-only">Step {i + 1}: </span>
                    {step.title}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground text-pretty">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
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
