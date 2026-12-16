"use client";

import { Trash2 } from "lucide-react";
import { useMutation } from "convex/react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ActionButton } from "@/components/app/action-button";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { DeleteToolDialog } from "@/components/app/delete-tool-dialog";
import { PageHeader } from "@/components/app/page-header";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/components/app/session";
import { CategoryPicker, categoryRadioId } from "@/components/tool-form/category-picker";
import { ConditionPicker, conditionRadioId } from "@/components/tool-form/condition-picker";
import { DescriptionField } from "@/components/tool-form/description-field";
import { NAME_MIN, NameField, type Suggestion } from "@/components/tool-form/name-field";
import { preparePhoto, UploadError, uploadPhoto } from "@/components/tool-form/photo";
import { PhotoField, type PhotoState, type PhotoStatus } from "@/components/tool-form/photo-field";
import { PreviewAside, PreviewCollapsible, type PreviewData } from "@/components/tool-form/preview-panel";
import { CATEGORY_STOCK, matchToolName } from "@/lib/stock-photos";
import { api, type Category, type Condition, type Id, type ToolDetail } from "@/lib/convex-api";
import { useAppMutation, useAppQuery } from "@/lib/convex-hooks";
import { errorInfo, isInvalidId, isNotFound } from "@/lib/errors";
import { celebrate } from "@/lib/celebrate";
import { CATEGORIES, CONDITIONS, isCategory } from "@/lib/labels";
import { personName } from "@/lib/people";
import { cn } from "@/lib/utils";

type Values = { name: string; category: Category | null; condition: Condition | null; description: string };
type Errors = Partial<Record<"name" | "category" | "condition", string>>;
// "auto" means the category was picked from the tool's name and may still follow it.
type CategorySource = "user" | "auto" | null;

function validate(values: Values): Errors {
  const errors: Errors = {};
  const name = values.name.trim();
  if (!name) errors.name = "Add a name so neighbours know what it is.";
  else if (name.length < NAME_MIN) errors.name = `Use at least ${NAME_MIN} characters.`;
  if (!values.category) errors.category = "Pick the category that fits best.";
  if (!values.condition) errors.condition = "Pick a condition so borrowers know what to expect.";
  return errors;
}

export function NewToolView() {
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get("category");
  return (
    <ToolForm
      mode="create"
      initial={{
        name: "",
        category: isCategory(initialCategory) ? initialCategory : null,
        condition: null,
        description: "",
      }}
    />
  );
}

export function EditToolView() {
  const { id } = useParams<{ id: string }>();
  return (
    <Retryable>
      <EditToolLoader toolId={id as Id<"tools">} />
    </Retryable>
  );
}

function EditToolLoader({ toolId }: { toolId: Id<"tools"> }) {
  const tool = useAppQuery(api.tools.get, { toolId });
  if (tool.status === "pending") return <ToolFormSkeleton />;
  if (tool.status === "error") {
    if (isNotFound(tool.error) || isInvalidId(tool.error)) return <NotYours />;
    return <ErrorState title="Couldn’t load this listing" />;
  }
  if (!tool.data.isMine || tool.data.removed) return <NotYours />;
  return (
    <ToolForm
      mode="edit"
      tool={tool.data}
      initial={{
        name: tool.data.name,
        category: tool.data.category,
        condition: tool.data.condition,
        description: tool.data.description,
      }}
    />
  );
}

function NotYours() {
  return (
    <EmptyState
      illustration="no-results"
      title="You can only edit your own listings"
      body="This listing doesn’t exist, or it belongs to someone else."
      action={<LinkButton href="/listings">View My Listings</LinkButton>}
    />
  );
}

function ToolForm({ mode, initial, tool }: { mode: "create" | "edit"; initial: Values; tool?: ToolDetail }) {
  const router = useRouter();
  const me = useMe();
  const initialPhoto: PhotoState = tool?.photoUrl ? { kind: "existing", url: tool.photoUrl } : { kind: "none" };
  const [values, setValues] = useState<Values>(initial);
  const [categorySource, setCategorySource] = useState<CategorySource>(initial.category ? "user" : null);
  const [photo, setPhoto] = useState<PhotoState>(initialPhoto);
  const [photoStatus, setPhotoStatus] = useState<PhotoStatus>({ stage: "idle" });
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const saved = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const pickToken = useRef(0);
  const objectUrls = useRef(new Set<string>());
  const mine = useAppQuery(api.tools.listMine, mode === "create" ? {} : "skip");
  const generateUploadUrl = useMutation(api.tools.generatePhotoUploadUrl);

  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const photoChanged = photo.kind === "new" || (photo.kind === "none" && initialPhoto.kind === "existing");
  const dirty =
    values.name !== initial.name ||
    values.category !== initial.category ||
    values.condition !== initial.condition ||
    values.description !== initial.description ||
    photoChanged;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (saved.current) return;
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const onError = (error: unknown) => {
    const info = errorInfo(error, "");
    if (info.code === "UNKNOWN" || info.code === "UNAUTHENTICATED") return;
    if (/photo/i.test(info.message)) {
      // The server refused the uploaded file, so a retry has to upload it again.
      setPhoto((p) => (p.kind === "new" ? { ...p, storageId: undefined } : p));
      setPhotoStatus({ stage: "error", message: info.message, canRetry: true });
      return;
    }
    setServerError(info.message);
  };
  const create = useAppMutation(api.tools.create, {
    success: null,
    failure: "Couldn’t list your tool.",
    inlineErrors: true,
    onError,
  });
  const update = useAppMutation(api.tools.update, {
    success: "Changes saved",
    failure: "Couldn’t save your changes.",
    inlineErrors: true,
    onError,
  });
  const preparingPhoto = photoStatus.stage === "preparing";
  const pending = uploading || preparingPhoto || create.pending || update.pending;

  const clearError = (key: keyof Errors) => {
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
    setServerError(null);
  };

  const set = <K extends keyof Values>(key: K, value: Values[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (key !== "description") clearError(key as keyof Errors);
  };

  const setName = (name: string) => {
    const match = matchToolName(name);
    setValues((v) => {
      if (categorySource === "user") return { ...v, name };
      if (match) return { ...v, name, category: match.category };
      return { ...v, name, category: categorySource === "auto" ? null : v.category };
    });
    if (categorySource !== "user") {
      if (match) {
        setCategorySource("auto");
        clearError("category");
      } else if (categorySource === "auto") setCategorySource(null);
    }
    clearError("name");
  };

  const chooseCategory = (category: Category) => {
    setCategorySource("user");
    set("category", category);
  };

  const forget = (url: string) => {
    URL.revokeObjectURL(url);
    objectUrls.current.delete(url);
  };

  const pickPhoto = async (file: File) => {
    const token = ++pickToken.current;
    setPhotoStatus({ stage: "preparing" });
    const result = await preparePhoto(file);
    if (token !== pickToken.current) return;
    if (!result.ok) {
      setPhotoStatus({ stage: "error", message: result.message, canRetry: false });
      return;
    }
    const previewUrl = URL.createObjectURL(result.blob);
    objectUrls.current.add(previewUrl);
    if (photo.kind === "new") forget(photo.previewUrl);
    setPhoto({ kind: "new", blob: result.blob, previewUrl });
    setPhotoStatus({ stage: "idle" });
  };

  const removePhoto = () => {
    pickToken.current++;
    if (photo.kind === "new") forget(photo.previewUrl);
    setPhoto({ kind: "none" });
    setPhotoStatus({ stage: "idle" });
  };

  const restorePhoto = () => {
    setPhoto(initialPhoto);
    setPhotoStatus({ stage: "idle" });
  };

  const uploadNewPhoto = async (current: Extract<PhotoState, { kind: "new" }>) => {
    if (current.storageId) return current.storageId;
    setUploading(true);
    setPhotoStatus({ stage: "uploading", progress: 0 });
    try {
      const url = await generateUploadUrl({});
      const storageId = await uploadPhoto(url, current.blob, (progress) =>
        setPhotoStatus({ stage: "uploading", progress }),
      );
      setPhoto((p) => (p.kind === "new" && p.previewUrl === current.previewUrl ? { ...p, storageId } : p));
      setPhotoStatus({ stage: "uploaded" });
      return storageId;
    } catch (error) {
      let message: string;
      if (error instanceof UploadError) message = error.message;
      else {
        const info = errorInfo(error, "Couldn’t start your photo upload. Check your connection and try again.");
        if (info.code === "UNKNOWN") console.error(error);
        message = info.message;
      }
      setPhotoStatus({
        stage: "error",
        message: `${message} Everything else you typed is still here.`,
        canRetry: true,
      });
      return null;
    } finally {
      setUploading(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const found = validate(values);
    setErrors(found);
    if (found.name) return nameRef.current?.focus();
    if (found.category) return document.getElementById(categoryRadioId(CATEGORIES[0].value))?.focus();
    if (found.condition) return document.getElementById(conditionRadioId(CONDITIONS[0].value))?.focus();
    setServerError(null);

    // undefined keeps the current photo, null removes it.
    let photoStorageId: Id<"_storage"> | null | undefined;
    if (photo.kind === "new") {
      const uploaded = await uploadNewPhoto(photo);
      if (!uploaded) return;
      photoStorageId = uploaded;
    } else if (photo.kind === "none" && initialPhoto.kind === "existing") {
      photoStorageId = null;
    }

    const payload = {
      name: values.name.trim(),
      category: values.category!,
      condition: values.condition!,
      description: values.description.trim(),
    };
    if (mode === "create") {
      const first = mine.status === "success" && mine.data.length === 0;
      const id = await create.run(photoStorageId ? { ...payload, photoStorageId } : payload);
      if (id) {
        saved.current = true;
        if (first) {
          celebrate("first-listing", { origin: submitRef.current });
          toast.success(`Your first tool is in the loop. Neighbours can request your ${payload.name} now.`);
        } else {
          toast.success(`Listed. Neighbours can now request your ${payload.name}.`);
        }
        router.push(`/tools/${id}`);
      }
      return;
    }
    if (!tool) return;
    const changes = Object.fromEntries(
      Object.entries(payload).filter(([key, value]) => value !== initial[key as keyof Values]),
    );
    const result = await update.run({
      toolId: tool.id,
      ...changes,
      ...(photoStorageId === undefined ? {} : { photoStorageId }),
    });
    if (result !== undefined) {
      saved.current = true;
      router.push(`/tools/${tool.id}`);
    }
  };

  const cancel = () => {
    if (dirty) setDiscardOpen(true);
    else router.back();
  };

  const match = matchToolName(values.name);
  const suggestion: Suggestion = !match
    ? { kind: "none" }
    : values.category === match.category
      ? categorySource === "auto"
        ? { kind: "applied", category: match.category }
        : { kind: "none" }
      : match.category === "other"
        ? { kind: "none" }
        : { kind: "offer", category: match.category };

  const stockPhoto = match?.photo ?? (values.category ? CATEGORY_STOCK[values.category] : null);
  const preview: PreviewData = {
    name: values.name.trim(),
    category: values.category,
    condition: values.condition,
    photo:
      photo.kind === "new"
        ? { src: photo.previewUrl, source: "yours" }
        : photo.kind === "existing"
          ? { src: photo.url, source: "yours" }
          : { src: stockPhoto, source: stockPhoto ? "stock" : "none" },
    owner: {
      firstName: me ? personName(me, "neighbour", { capitalize: true }) : "You",
      trustedLender: me?.trustedLender ?? false,
    },
  };

  const title = mode === "create" ? "List a Tool" : `Edit ${initial.name}`;
  const pendingLabel = preparingPhoto
    ? "Getting your photo ready…"
    : uploading
      ? "Uploading photo…"
      : mode === "create" ? "Listing your tool…" : "Saving…";

  return (
    <div className="space-y-8">
      <PageHeader
        title={title}
        description={
          mode === "create" ? "Takes about a minute. No address or phone number needed." : undefined
        }
      />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,40rem)_minmax(18rem,1fr)] xl:gap-16">
        <form ref={formRef} noValidate onSubmit={submit} className="min-w-0 space-y-8">
          <NameField
            inputRef={nameRef}
            value={values.name}
            error={errors.name}
            suggestion={suggestion}
            showQuickPicks={mode === "create" && !values.name.trim()}
            onChange={setName}
            onAcceptSuggestion={chooseCategory}
          />

          <CategoryPicker
            value={values.category}
            suggested={suggestion.kind === "offer" ? suggestion.category : null}
            error={errors.category}
            onChange={chooseCategory}
          />

          <ConditionPicker
            value={values.condition}
            error={errors.condition}
            onChange={(condition) => set("condition", condition)}
          />

          <PhotoField
            photo={photo}
            status={photoStatus}
            mode={mode}
            hadPhoto={initialPhoto.kind === "existing"}
            busy={pending}
            onPick={(file) => void pickPhoto(file)}
            onRemove={removePhoto}
            onRestore={restorePhoto}
            onRetry={() => formRef.current?.requestSubmit()}
          />

          <DescriptionField value={values.description} onChange={(description) => set("description", description)} />

          {serverError ? (
            <p role="alert" className="rounded-2xl bg-status-overdue px-3 py-2.5 text-sm text-status-overdue-foreground">
              {serverError}
            </p>
          ) : null}

          <div className="lg:hidden">
            <PreviewCollapsible data={preview} showHowItWorks={mode === "create"} />
          </div>

          <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 -mx-4 flex gap-2 border-t bg-background/90 px-4 py-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
            <ActionButton
              ref={submitRef}
              type="submit"
              size="lg"
              className="flex-1 md:flex-none"
              pending={pending}
              pendingLabel={pendingLabel}
            >
              {mode === "create" ? "List a Tool" : "Save Changes"}
            </ActionButton>
            <ActionButton type="button" variant="ghost" size="lg" onClick={cancel} disabled={pending}>
              Cancel
            </ActionButton>
          </div>

          {mode === "edit" && tool ? (
            <section aria-labelledby="danger-heading" className="space-y-3 rounded-2xl bg-card p-5 shadow-sm">
              <h2 id="danger-heading" className="text-base font-semibold">
                Danger Zone
              </h2>
              <p className="text-sm text-muted-foreground">
                {tool.availability === "available"
                  ? "Deleting removes the listing for everyone. Pending requests are cancelled and borrowers notified."
                  : "This tool is on loan or booked. You can delete it once the loan is over or the borrower cancels."}
              </p>
              <ActionButton
                type="button"
                variant="destructive"
                disabled={tool.availability !== "available"}
                onClick={() => setDeleting(true)}
              >
                <Trash2 aria-hidden="true" />
                Delete Tool
              </ActionButton>
              <DeleteToolDialog
                tool={tool}
                open={deleting}
                onOpenChange={setDeleting}
                onDeleted={() => {
                  saved.current = true;
                  router.push("/listings");
                }}
              />
            </section>
          ) : null}
        </form>

        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <PreviewAside data={preview} showHowItWorks={mode === "create"} />
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title={mode === "create" ? "Discard this listing?" : `Discard changes to ${initial.name}?`}
        description="What you’ve typed so far won’t be saved."
        confirmLabel="Discard"
        pendingLabel="Discarding…"
        cancelLabel="Keep Editing"
        destructive
        pending={false}
        onConfirm={() => {
          saved.current = true;
          setDiscardOpen(false);
          router.back();
        }}
      />
    </div>
  );
}

export function ToolFormSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading form">
      <Skeleton className="h-9 w-48" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,40rem)_minmax(18rem,1fr)] xl:gap-16">
        <div className="space-y-8">
          <Skeleton className="h-11 w-full rounded-[14px]" />
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {Array.from({ length: 7 }, (_, i) => (
              <Skeleton key={i} className={cn("h-[7.5rem] rounded-2xl sm:h-[8.5rem]", i === 6 && "max-sm:col-span-2")} />
            ))}
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-[4.75rem] rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-[14px]" />
        </div>
        <Skeleton className="hidden h-96 rounded-[28px] lg:block" />
      </div>
    </div>
  );
}
