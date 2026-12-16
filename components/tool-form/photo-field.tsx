"use client";

import { AlertCircle, CircleCheck, ImagePlus, Loader2, RefreshCw, Trash2, Undo2 } from "lucide-react";
import { useRef, useState } from "react";
import { ActionButton } from "@/components/app/action-button";
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress";
import type { Id } from "@/lib/convex-api";
import { cn } from "@/lib/utils";
import { FormPhotoPreview } from "./form-photo-preview";

export type PhotoState =
  | { kind: "none" }
  | { kind: "existing"; url: string }
  | { kind: "new"; blob: Blob; previewUrl: string; storageId?: Id<"_storage"> };

export type PhotoStatus =
  | { stage: "idle" }
  | { stage: "preparing" }
  | { stage: "uploading"; progress: number }
  | { stage: "uploaded" }
  | { stage: "error"; message: string; canRetry: boolean };

export function PhotoField({
  photo,
  status,
  mode,
  hadPhoto,
  busy,
  onPick,
  onRemove,
  onRestore,
  onRetry,
}: {
  photo: PhotoState;
  status: PhotoStatus;
  mode: "create" | "edit";
  hadPhoto: boolean;
  busy: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
  onRestore: () => void;
  onRetry: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const choose = () => inputRef.current?.click();
  const preparing = status.stage === "preparing";
  const uploading = status.stage === "uploading";
  const locked = busy || preparing;
  const src = photo.kind === "new" ? photo.previewUrl : photo.kind === "existing" ? photo.url : null;

  const drop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file && !locked) onPick(file);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <p id="tool-photo-label" className="text-sm font-medium">
          Photo <span className="font-normal text-muted-foreground">(optional)</span>
        </p>
        <p className="text-xs text-muted-foreground">Listings with a real photo get asked for first.</p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPick(file);
        }}
      />

      {src ? (
        <div className="grid gap-4 rounded-2xl bg-card p-2 shadow-xs sm:grid-cols-[14rem_1fr] sm:items-center">
          <div className="relative">
            <FormPhotoPreview src={src} alt="Your tool photo" sizes="(min-width: 640px) 224px, 100vw" className="aspect-[16/10] w-full rounded-xl sm:aspect-[4/3]" />
            {uploading || preparing ? (
              <div className="absolute inset-0 grid place-items-center rounded-xl bg-background/55">
                <Loader2 aria-hidden="true" className="size-6 animate-spin" />
              </div>
            ) : null}
          </div>
          <div className="space-y-3 px-2 pb-2 sm:px-0 sm:pr-2 sm:pb-0">
            <PhotoStatusLine status={status} photo={photo} mode={mode} onRetry={onRetry} busy={busy} />
            <div className="flex flex-wrap gap-2">
              <ActionButton type="button" variant="outline" size="sm" onClick={choose} disabled={locked}>
                <RefreshCw aria-hidden="true" />
                Replace Photo
              </ActionButton>
              <ActionButton type="button" variant="ghost" size="sm" onClick={onRemove} disabled={locked}>
                <Trash2 aria-hidden="true" />
                Remove
              </ActionButton>
            </div>
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            aria-labelledby="tool-photo-label tool-photo-cta"
            aria-describedby="tool-photo-rules"
            onClick={choose}
            disabled={locked}
            onDragOver={(event) => {
              event.preventDefault();
              if (!locked) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={drop}
            className={cn(
              "flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-input bg-card px-4 py-7 text-center",
              "transition-[background-color,border-color,scale] duration-150 ease-[var(--ease-out-soft)] hover:border-primary hover:bg-accent/60 active:scale-[0.99]",
              "outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-wait",
              dragging && "border-primary bg-accent",
            )}
          >
            <span className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-xs">
              {preparing ? (
                <Loader2 aria-hidden="true" className="size-5 animate-spin" />
              ) : (
                <ImagePlus aria-hidden="true" className="size-5" />
              )}
            </span>
            <span id="tool-photo-cta" className="text-base font-semibold">
              {preparing ? "Getting your photo ready…" : dragging ? "Drop it here" : "Add a photo of your tool"}
            </span>
            <span className="text-sm text-muted-foreground">
              <span className="pointer-fine:hidden">Tap to take one or choose from your photos.</span>
              <span className="hidden pointer-fine:inline">Drag a photo here, or click to choose one.</span>
            </span>
            <span id="tool-photo-rules" className="text-xs text-muted-foreground">
              JPEG, PNG, WebP, GIF or AVIF, up to 5 MB. Big photos are shrunk for you.
            </span>
          </button>
          {mode === "edit" && hadPhoto ? (
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              Your current photo will be removed when you save.
              <button
                type="button"
                onClick={onRestore}
                className="inline-flex h-8 items-center gap-1 rounded-full font-medium text-link underline-offset-4 hover:underline"
              >
                <Undo2 aria-hidden="true" className="size-3.5" />
                Keep it
              </button>
            </p>
          ) : null}
          {status.stage === "error" ? <PhotoError message={status.message} /> : null}
        </>
      )}
    </div>
  );
}

function PhotoError({ message, action }: { message: string; action?: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-status-overdue px-3 py-2.5 text-sm text-status-overdue-foreground"
    >
      <span className="flex min-w-0 flex-1 items-start gap-2">
        <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>{message}</span>
      </span>
      {action}
    </div>
  );
}

function PhotoStatusLine({
  status,
  photo,
  mode,
  busy,
  onRetry,
}: {
  status: PhotoStatus;
  photo: PhotoState;
  mode: "create" | "edit";
  busy: boolean;
  onRetry: () => void;
}) {
  if (status.stage === "preparing") {
    return <p className="text-sm text-muted-foreground">Getting your photo ready…</p>;
  }
  if (status.stage === "uploading") {
    const percent = Math.round(status.progress * 100);
    return (
      <Progress value={percent} aria-label="Uploading photo" className="gap-2" aria-live="polite">
        <ProgressLabel>Uploading photo…</ProgressLabel>
        <ProgressValue>{() => `${percent}%`}</ProgressValue>
      </Progress>
    );
  }
  if (status.stage === "error") {
    return (
      <PhotoError
        message={status.message}
        action={
          status.canRetry ? (
            <ActionButton type="button" size="sm" variant="outline" onClick={onRetry} disabled={busy} className="bg-card">
              Try Again
            </ActionButton>
          ) : null
        }
      />
    );
  }
  if (status.stage === "uploaded" || (photo.kind === "new" && photo.storageId)) {
    return (
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <CircleCheck aria-hidden="true" className="size-4 text-status-available-foreground" />
        Photo uploaded.
      </p>
    );
  }
  if (photo.kind === "existing") {
    return <p className="text-sm text-muted-foreground">This is the photo neighbours see now.</p>;
  }
  return (
    <p className="flex items-start gap-1.5 text-sm">
      <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-status-available-foreground" />
      <span>
        Looks good. It uploads when you {mode === "create" ? "list the tool" : "save your changes"}.
      </span>
    </p>
  );
}
