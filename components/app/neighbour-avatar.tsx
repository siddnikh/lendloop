"use client";

import { UserRound } from "lucide-react";
import { useState } from "react";
import { avatarTone, YOU_TONE } from "@/lib/avatar";
import { initials } from "@/lib/people";
import { cn } from "@/lib/utils";

const SIZES = {
  xs: { className: "size-5 text-[0.5625rem] [&_svg]:size-3", px: 20 },
  sm: { className: "size-7 text-[0.6875rem] [&_svg]:size-3.5", px: 28 },
  md: { className: "size-10 text-sm [&_svg]:size-5", px: 40 },
  lg: { className: "size-14 text-lg [&_svg]:size-7", px: 56 },
} as const;

export type NeighbourAvatarSize = keyof typeof SIZES;

/**
 * Decorative: the person's name must always be rendered as text next to it. Shows their
 * uploaded photo when there is one and falls back to initials if it is missing or fails.
 */
export function NeighbourAvatar({
  name,
  you = false,
  imageUrl,
  size = "sm",
  className,
}: {
  name: string;
  you?: boolean;
  imageUrl?: string | null;
  size?: NeighbourAvatarSize;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const tone = you ? YOU_TONE : avatarTone(name);
  const letters = initials(name);
  const photo = imageUrl && imageUrl !== failedUrl ? imageUrl : null;
  const { className: sizeClass, px } = SIZES[size];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold tracking-[-0.01em] select-none",
        photo ? "bg-muted" : [tone.bg, tone.fg],
        you && "ring-2 ring-card",
        sizeClass,
        className,
      )}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote avatar from Clerk; tiny and already sized
        <img
          src={photo}
          alt={name}
          width={px}
          height={px}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(photo)}
          className="img-outline size-full rounded-full object-cover"
        />
      ) : letters ? (
        letters
      ) : (
        <UserRound strokeWidth={2.25} />
      )}
    </span>
  );
}
