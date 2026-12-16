import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Signed-out visitors are sent through sign-in by the proxy and land on /tools afterwards. */
export function BrowseToolsLink({ className, label = "Browse tools" }: { className?: string; label?: string }) {
  return (
    <Link
      href="/tools"
      className={cn(
        buttonVariants({ variant: "outline", size: "lg" }),
        "h-11 border-2 border-foreground bg-transparent px-5 font-semibold shadow-none dark:border-foreground dark:bg-transparent",
        className,
      )}
    >
      {label}
    </Link>
  );
}
