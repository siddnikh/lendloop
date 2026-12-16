"use client";

import { useState } from "react";
import type { Category } from "@/lib/convex-api";
import { stockPhotoFor, stockPhotoForName } from "@/lib/stock-photos";
import { cn } from "@/lib/utils";

/**
 * A tool's photo: the owner's upload when there is one, otherwise a stock photo picked from
 * the tool's name (then its category). Defaults to a 4:3 rounded frame; pass `className`
 * to change the aspect ratio, size or radius.
 */
export function ToolPhoto({
  photoUrl,
  category,
  name,
  className,
  sizes,
  priority = false,
  labelStock = false,
}: {
  photoUrl: string | null;
  category: Category;
  name: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
  /** Shows a small "Example photo" tag when the stock fallback is used. */
  labelStock?: boolean;
}) {
  // Storage URLs can expire or fail; remember the one that failed so a new upload is retried.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const usesUpload = Boolean(photoUrl) && photoUrl !== failedUrl;
  const src = usesUpload ? photoUrl! : (stockPhotoForName(name) ?? stockPhotoFor(category));

  return (
    <span className={cn("relative block aspect-[4/3] w-full shrink-0 overflow-hidden rounded-xl bg-muted", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage URLs and small local stock photos; no optimiser needed */}
      <img
        src={src}
        alt={usesUpload ? `Photo of ${name}` : `Example photo for ${name}`}
        sizes={sizes}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : undefined}
        onError={usesUpload ? () => setFailedUrl(photoUrl) : undefined}
        className="img-outline size-full rounded-[inherit] object-cover"
      />
      {labelStock && !usesUpload ? (
        <span className="absolute bottom-2 left-2 inline-flex h-6 items-center rounded-full bg-background/85 px-2.5 text-xs font-medium text-foreground shadow-xs backdrop-blur-sm">
          Example photo
        </span>
      ) : null}
    </span>
  );
}
