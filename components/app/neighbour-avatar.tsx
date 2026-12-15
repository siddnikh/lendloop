import { UserRound } from "lucide-react";
import { avatarTone, YOU_TONE } from "@/lib/avatar";
import { initials } from "@/lib/people";
import { cn } from "@/lib/utils";

const SIZES = {
  xs: "size-5 text-[0.5625rem] [&_svg]:size-3",
  sm: "size-7 text-[0.6875rem] [&_svg]:size-3.5",
  md: "size-10 text-sm [&_svg]:size-5",
  lg: "size-14 text-lg [&_svg]:size-7",
} as const;

export type NeighbourAvatarSize = keyof typeof SIZES;

/** Decorative: the person's name must always be rendered as text next to it. */
export function NeighbourAvatar({
  name,
  you = false,
  imageUrl,
  size = "sm",
  className,
}: {
  name: string;
  you?: boolean;
  imageUrl?: string;
  size?: NeighbourAvatarSize;
  className?: string;
}) {
  const tone = you ? YOU_TONE : avatarTone(name);
  const letters = initials(name);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold tracking-[-0.01em] select-none",
        tone.bg,
        tone.fg,
        you && "ring-2 ring-card",
        SIZES[size],
        className,
      )}
    >
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote avatar from Clerk; tiny and already sized
        <img src={imageUrl} alt="" className="size-full object-cover img-outline rounded-full" />
      ) : letters ? (
        letters
      ) : (
        <UserRound strokeWidth={2.25} />
      )}
    </span>
  );
}
