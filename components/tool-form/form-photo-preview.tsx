"use client";

import { Camera, ImageOff } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Stock photos are local files that next/image can optimise. Owner photos are either a local
 * blob: preview or a Convex storage URL, which go straight to an <img>.
 */
export function FormPhotoPreview({
  src,
  alt,
  sizes,
  className,
}: {
  src: string | null;
  alt: string;
  sizes: string;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (src && src === failedSrc) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-1.5 bg-muted px-4 text-center text-sm text-muted-foreground",
          className,
        )}
      >
        <ImageOff aria-hidden="true" className="size-6" />
        <span>Couldn’t load this photo.</span>
      </div>
    );
  }
  if (!src) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-1.5 bg-muted text-sm text-muted-foreground",
          className,
        )}
      >
        <Camera aria-hidden="true" className="size-6" />
        <span>Photo goes here</span>
      </div>
    );
  }
  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      {src.startsWith("/") ? (
        <Image unoptimized src={src} alt={alt} fill sizes={sizes} className="img-outline rounded-[inherit] object-cover" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- blob: previews and Convex storage URLs can't go through the image optimiser
        <img src={src} alt={alt} onError={() => setFailedSrc(src)} className="img-outline absolute inset-0 size-full rounded-[inherit] object-cover" />
      )}
    </div>
  );
}
