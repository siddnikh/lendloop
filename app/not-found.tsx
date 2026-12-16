import { EmptyState, LinkButton } from "@/components/app/states";
import { Logo } from "@/components/brand/logo";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-2xl flex-col items-center justify-center px-4">
      <Logo height={28} className="mb-4" />
      <EmptyState
        illustration="no-results"
        title="We couldn’t find that page"
        body="It may have been removed, or the link might be mistyped."
        action={<LinkButton href="/tools">Browse tools</LinkButton>}
      />
    </main>
  );
}
