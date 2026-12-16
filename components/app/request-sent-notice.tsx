import { CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import { requestSentCopy } from "@/components/screens/mine/loan-copy";
import { cn } from "@/lib/utils";

/** The "your request is out" moment: green, a tick and the lender's name, entering once without bounce. */
export function RequestSentNotice({
  counterpart,
  children,
  className,
}: {
  counterpart: { firstName: string };
  children?: ReactNode;
  className?: string;
}) {
  const copy = requestSentCopy(counterpart);
  return (
    <section
      role="status"
      className={cn(
        "flex animate-in items-start gap-3 rounded-2xl bg-status-available p-4 text-status-available-foreground shadow-xs duration-300 fade-in slide-in-from-bottom-2 sm:p-5",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 animate-in items-center justify-center rounded-full bg-status-available-foreground text-status-available duration-300 zoom-in-50"
      >
        <CircleCheck className="size-5" strokeWidth={2.25} />
      </span>
      <div className="min-w-0 space-y-0.5 pt-0.5">
        <p className="text-base leading-6 font-semibold text-balance">{copy.title}</p>
        <p className="text-sm text-pretty">{copy.body}</p>
        {children}
      </div>
    </section>
  );
}
