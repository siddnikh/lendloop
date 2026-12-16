import { EmptyState, LinkButton } from "@/components/app/states";

export default function NotFound() {
  return (
    <EmptyState
      illustration="no-results"
      title="We couldn’t find that page"
      body="It may have been removed, or the link might be mistyped."
      action={<LinkButton href="/tools">Browse tools</LinkButton>}
    />
  );
}
