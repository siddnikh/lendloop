import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="group -ml-2 inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <ArrowLeft
        aria-hidden="true"
        className="size-4 transition-transform duration-150 ease-out group-hover:-translate-x-0.5"
      />
      {label}
    </Link>
  );
}
