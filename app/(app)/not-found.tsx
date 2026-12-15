import { EmptyState, LinkButton } from "@/components/app/states";

export default function NotFound() {
  return (
    <EmptyState
      illustration="no-results"
      title="We Couldn’t Find That Page"
      body="It may have been removed, or the link might be mistyped."
      action={<LinkButton href="/tools">Browse Tools</LinkButton>}
    />
  );
}
