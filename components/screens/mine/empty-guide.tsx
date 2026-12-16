import {
  ArrowLeftRight,
  CalendarCheck,
  Camera,
  ClipboardCheck,
  type LucideIcon,
  PackagePlus,
  Search,
  Send,
  ShieldCheck,
  Tag,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { Icon: LucideIcon; title: string; body: string };

export type GuideKind = "get-requests" | "how-borrowing-works" | "great-listing";

const GUIDES: Record<GuideKind, { heading: string; numbered: boolean; items: Item[]; footer?: string }> = {
  "get-requests": {
    heading: "How to get more requests",
    numbered: false,
    items: [
      { Icon: Camera, title: "Add a clear photo", body: "Neighbours ask for tools they can see. A quick daylight photo is enough." },
      { Icon: Tag, title: "Name it plainly", body: "“Cordless drill” is easier to find than a model number." },
      {
        Icon: ClipboardCheck,
        title: "Describe its condition honestly",
        body: "Mention quirks and missing bits. Neighbours ask when they know what to expect.",
      },
      { Icon: PackagePlus, title: "List a few more tools", body: "Every extra tool is another reason for a neighbour to ask." },
      {
        Icon: CalendarCheck,
        title: "Keep your tools up to date",
        body: "Update details when things change, and delete tools you no longer lend.",
      },
    ],
  },
  "how-borrowing-works": {
    heading: "How borrowing works",
    numbered: true,
    items: [
      { Icon: Search, title: "Find a tool", body: "Browse what neighbours have listed and pick dates, up to 14 days." },
      { Icon: Send, title: "Ask to borrow", body: "The lender gets a ping and says yes or no. You’ll see the answer here." },
      {
        Icon: ArrowLeftRight,
        title: "Pick it up, bring it back",
        body: "Pick it up on your first day and bring it back by the last. We’ll send a friendly reminder if it runs late.",
      },
    ],
  },
  "great-listing": {
    heading: "What makes a great listing",
    numbered: false,
    items: [
      { Icon: Camera, title: "A real photo", body: "Your own photo of the actual tool builds trust in a way an example photo can’t." },
      { Icon: Tag, title: "A name anyone would search for", body: "“Aluminium step ladder” beats “Ladder 2”." },
      { Icon: ClipboardCheck, title: "Honest condition", body: "Say if it’s well used or has a quirk. It saves awkward hand-overs." },
      { Icon: Wrench, title: "What comes with it", body: "Bits, a charger, a case: note the extras in the description." },
    ],
    footer: "Nothing leaves your shed without your OK. You approve or decline every request.",
  },
};

export function EmptyGuide({ kind, className }: { kind: GuideKind; className?: string }) {
  const guide = GUIDES[kind];
  const headingId = `guide-${kind}`;
  const List = guide.numbered ? "ol" : "ul";
  return (
    <section
      aria-labelledby={headingId}
      className={cn("mx-auto w-full max-w-xl rounded-2xl bg-card p-5 shadow-sm sm:p-6", className)}
    >
      <h3 id={headingId} className="text-base leading-6 font-semibold">
        {guide.heading}
      </h3>
      <List className="mt-4 space-y-4">
        {guide.items.map(({ Icon, title, body }, index) => (
          <li key={title} className="flex gap-3">
            <span
              aria-hidden="true"
              className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-foreground"
            >
              <Icon className="size-4" />
              {guide.numbered ? (
                <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-primary text-[0.625rem] font-semibold text-primary-foreground tabular-nums ring-2 ring-card">
                  {index + 1}
                </span>
              ) : null}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className="text-sm font-medium">{title}</p>
              <p className="text-sm text-muted-foreground text-pretty">{body}</p>
            </div>
          </li>
        ))}
      </List>
      {guide.footer ? (
        <p className="mt-5 flex items-start gap-2 border-t pt-4 text-sm text-muted-foreground text-pretty">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-foreground" />
          {guide.footer}
        </p>
      ) : null}
    </section>
  );
}
