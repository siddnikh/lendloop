"use client";

import { useMutation } from "convex/react";
import type { OptimisticLocalStore } from "convex/browser";
import {
  Bell,
  BellRing,
  CalendarClock,
  CalendarX2,
  CheckCheck,
  CircleCheck,
  CircleX,
  Clock,
  HandHeart,
  Inbox,
  Loader2,
  PackageCheck,
  RotateCcw,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { Retryable, useRetry } from "@/components/app/retryable";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import type { NotificationView } from "@/convex/lib/views";
import { api } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { errorInfo } from "@/lib/errors";
import { formatRelative, formatTimestamp } from "@/lib/format";
import { cn } from "@/lib/utils";

// The icon carries the kind; the title and body come from the server.
const KIND_ICON: Record<NotificationView["kind"], { Icon: LucideIcon; tone: string }> = {
  welcome: { Icon: HandHeart, tone: "bg-primary text-primary-foreground" },
  tool_available: { Icon: BellRing, tone: "bg-primary text-primary-foreground" },
  loan_requested: { Icon: Inbox, tone: "bg-secondary text-foreground" },
  loan_approved: { Icon: CircleCheck, tone: "bg-success/15 text-success" },
  loan_declined: { Icon: CircleX, tone: "bg-muted text-muted-foreground" },
  loan_cancelled: { Icon: CalendarX2, tone: "bg-muted text-muted-foreground" },
  loan_starts_tomorrow: { Icon: CalendarClock, tone: "bg-secondary text-foreground" },
  loan_due_tomorrow: { Icon: Undo2, tone: "bg-secondary text-foreground" },
  loan_overdue: { Icon: Clock, tone: "bg-secondary text-foreground" },
  loan_returned: { Icon: PackageCheck, tone: "bg-success/15 text-success" },
};

function KindIcon({ kind, person }: { kind: string; person?: NotificationView["person"] }) {
  const { Icon, tone } = KIND_ICON[kind as NotificationView["kind"]] ?? { Icon: Bell, tone: "bg-secondary text-foreground" };
  // With a photo, the face says who and a small badge keeps the kind.
  if (person?.imageUrl) {
    return (
      <span aria-hidden="true" className="relative size-9 shrink-0">
        <NeighbourAvatar name={person.firstName} imageUrl={person.imageUrl} size="md" className="size-9" />
        {/* Some tones are translucent, so the badge sits on a solid popover-coloured disc. */}
        <span className="absolute -right-1 -bottom-1 size-[1.125rem] rounded-full bg-popover ring-2 ring-popover">
          <span className={cn("inline-flex size-full items-center justify-center rounded-full", tone)}>
            <Icon className="size-2.5" strokeWidth={2.5} />
          </span>
        </span>
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-full", tone)}>
      <Icon className="size-4" />
    </span>
  );
}

function badgeText(count: number) {
  return count > 99 ? "99+" : String(count);
}

function markLocally(store: OptimisticLocalStore, ids: Set<string> | "all") {
  const list = store.getQuery(api.notifications.listMine, {});
  const now = Date.now();
  let newlyRead = 0;
  if (list) {
    store.setQuery(
      api.notifications.listMine,
      {},
      list.map((n) => {
        if (n.readAt !== null || (ids !== "all" && !ids.has(n.id))) return n;
        newlyRead += 1;
        return { ...n, readAt: now };
      }),
    );
  }
  const count = store.getQuery(api.notifications.unreadCount, {});
  if (count !== undefined) {
    store.setQuery(api.notifications.unreadCount, {}, ids === "all" ? 0 : Math.max(0, count - (newlyRead || 1)));
  }
}

/** Bell with an unread badge; the popover lists in-app notifications such as "your tool is free". */
export function NotificationsBell({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const unread = useAppQuery(api.notifications.unreadCount, {});
  const count = unread.status === "success" ? unread.data : 0;
  const label = count > 0 ? `Notifications, ${badgeText(count)} unread` : "Notifications";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={label}
        data-tour="bell"
        className={cn(
          "relative inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-[background-color,color,scale] duration-[120ms] ease-[var(--ease-out-soft)] hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.96] aria-expanded:bg-accent aria-expanded:text-foreground",
          className,
        )}
      >
        {count > 0 ? <BellRing aria-hidden="true" className="size-5" /> : <Bell aria-hidden="true" className="size-5" />}
        {count > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] font-semibold text-primary-foreground tabular-nums shadow-xs ring-2 ring-background"
          >
            {badgeText(count)}
          </span>
        ) : null}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[min(24rem,calc(100vw-2rem))] gap-0 p-0">
        <Retryable>
          <NotificationsPanel unreadCount={count} onNavigate={() => setOpen(false)} />
        </Retryable>
      </PopoverContent>
    </Popover>
  );
}

function NotificationsPanel({ unreadCount, onNavigate }: { unreadCount: number; onNavigate: () => void }) {
  const router = useRouter();
  const retry = useRetry();
  const list = useAppQuery(api.notifications.listMine, {});
  const markRead = useMutation(api.notifications.markRead).withOptimisticUpdate((store, { notificationId }) =>
    markLocally(store, new Set([notificationId])),
  );
  const markAllRead = useMutation(api.notifications.markAllRead).withOptimisticUpdate((store) => markLocally(store, "all"));
  const [markingAll, setMarkingAll] = useState(false);
  const inFlight = useRef(false);

  const open = (n: NotificationView) => {
    onNavigate();
    router.push(n.link);
    if (n.readAt !== null) return;
    markRead({ notificationId: n.id }).catch((error: unknown) => {
      console.error(error);
      toast.error(errorInfo(error, "Couldn’t mark that notification as read. It will stay unread for now.").message);
    });
  };

  const readAll = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setMarkingAll(true);
    try {
      // Each call marks a batch; keep going until the server says nothing is left.
      for (let i = 0; i < 10; i++) {
        const { remaining } = await markAllRead({});
        if (!remaining) break;
      }
    } catch (error) {
      console.error(error);
      toast.error("Couldn’t mark everything as read. Check your connection and try again.", {
        action: { label: "Try again", onClick: () => void readAll() },
      });
    } finally {
      inFlight.current = false;
      setMarkingAll(false);
    }
  };

  return (
    <div className="flex max-h-[min(32rem,70dvh)] flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-border/70 py-2 pr-2 pl-4">
        <h2 className="text-sm font-semibold">Notifications</h2>
        <button
          type="button"
          onClick={() => void readAll()}
          disabled={unreadCount === 0 || markingAll}
          className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-link transition-[background-color,opacity,scale] duration-[120ms] hover:bg-accent active:scale-[0.96] disabled:pointer-events-none disabled:opacity-45"
        >
          {markingAll ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <CheckCheck aria-hidden="true" className="size-4" />}
          {markingAll ? "Marking…" : "Mark all as read"}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {list.status === "pending" ? (
          <ul aria-busy="true" aria-label="Loading notifications" className="space-y-1 p-2">
            {Array.from({ length: 3 }, (_, i) => (
              <li key={i} className="space-y-1.5 rounded-xl px-3 py-2.5">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3.5 w-full" />
              </li>
            ))}
          </ul>
        ) : list.status === "error" ? (
          <div role="alert" className="space-y-3 px-4 py-6 text-center">
            <p className="font-medium">Couldn’t load your notifications</p>
            <p className="text-sm text-muted-foreground">This is usually a brief connection issue.</p>
            <button
              type="button"
              onClick={() => retry?.()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium shadow-xs ring-1 ring-border hover:bg-accent"
            >
              <RotateCcw aria-hidden="true" className="size-4" />
              Try again
            </button>
          </div>
        ) : list.data.length === 0 ? (
          <div className="space-y-2 px-5 py-8 text-center">
            <span className="mx-auto inline-flex size-11 items-center justify-center rounded-full bg-secondary">
              <Bell aria-hidden="true" className="size-5" />
            </span>
            <p className="font-medium">Nothing here yet</p>
            <p className="text-sm text-pretty text-muted-foreground">
              Requests, answers and reminders about your loans show up here. Tap Notify me on a tool that’s out and we’ll tell you when it’s free.
            </p>
          </div>
        ) : (
          <ul className="space-y-0.5 p-1.5">
            {list.data.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => open(n)}
                  className="flex w-full gap-3 rounded-xl px-3 py-2.5 text-left transition-[background-color] duration-150 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                >
                  <KindIcon kind={n.kind} person={n.person} />
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className={cn("block text-sm text-pretty", n.readAt === null ? "font-semibold" : "font-medium")}>
                      {n.title}
                      {n.readAt === null ? <span className="sr-only"> (unread)</span> : null}
                    </span>
                    <span className="block text-sm text-pretty text-muted-foreground">{n.body}</span>
                    <time
                      dateTime={new Date(n.createdAt).toISOString()}
                      title={formatTimestamp(n.createdAt)}
                      className="block text-xs text-muted-foreground tabular-nums"
                    >
                      {formatRelative(n.createdAt)}
                    </time>
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.readAt === null ? "bg-primary ring-2 ring-primary/30" : "bg-transparent")}
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
