"use client";

import { Trash2 } from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ActionButton } from "@/components/app/action-button";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { DeleteToolDialog } from "@/components/app/delete-tool-dialog";
import { PageHeader } from "@/components/app/page-header";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { ToolCardPreview } from "@/components/app/tool-card";
import { CategoryArt } from "@/components/brand/category-art";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/components/app/session";
import { api, type Category, type Condition, type Id, type ToolDetail } from "@/lib/convex-api";
import { useAppMutation, useAppQuery } from "@/lib/convex-hooks";
import { errorInfo, isInvalidId, isNotFound } from "@/lib/errors";
import { celebrate } from "@/lib/celebrate";
import { CATEGORIES, CONDITIONS, isCategory } from "@/lib/labels";
import { personName } from "@/lib/people";
import { cn } from "@/lib/utils";

const NAME_MIN = 2;
const NAME_MAX = 60;
const DESCRIPTION_MAX = 500;

type Values = { name: string; category: Category | null; condition: Condition | null; description: string };
type Errors = Partial<Record<"name" | "category" | "condition", string>>;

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
  const [values, setValues] = useState<Values>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const saved = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const mine = useAppQuery(api.tools.listMine, mode === "create" ? {} : "skip");

  const dirty =
    values.name !== initial.name ||
    values.category !== initial.category ||
    values.condition !== initial.condition ||
    values.description !== initial.description;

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
    if (info.code === "INVALID_INPUT" || info.code === "LIMIT") setServerError(info.message);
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
  const pending = create.pending || update.pending;

  const set = <K extends keyof Values>(key: K, value: Values[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key as keyof Errors]) setErrors((e) => ({ ...e, [key]: undefined }));
    setServerError(null);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (found.name) return nameRef.current?.focus();
    if (found.category) return document.getElementById(`category-${CATEGORIES[0].value}`)?.focus();
    if (found.condition) return document.getElementById("tool-condition")?.focus();
    const payload = {
      name: values.name.trim(),
      category: values.category!,
      condition: values.condition!,
      description: values.description.trim(),
    };
    if (mode === "create") {
      const first = mine.status === "success" && mine.data.length === 0;
      const id = await create.run(payload);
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
    const result = await update.run({ toolId: tool.id, ...changes });
    if (result !== undefined) {
      saved.current = true;
      router.push(`/tools/${tool.id}`);
    }
  };

  const cancel = () => {
    if (dirty) setDiscardOpen(true);
    else router.back();
  };

  const title = mode === "create" ? "List a Tool" : `Edit ${initial.name}`;
  const preview = {
    name: values.name.trim() || "Your tool’s name",
    category: values.category,
    condition: values.condition,
    availability: "available" as const,
    owner: {
      firstName: me ? personName(me, "neighbour", { capitalize: true }) : "You",
      trustedLender: me?.trustedLender ?? false,
    },
    isMine: false,
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title={title}
        description={mode === "create" ? "Takes about a minute. No address, phone or photos needed." : undefined}
      />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,42rem)_1fr]">
        <form noValidate onSubmit={submit} className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="tool-name">Name</Label>
            <Input
              ref={nameRef}
              id="tool-name"
              name="name"
              autoComplete="off"
              maxLength={NAME_MAX}
              value={values.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="e.g. Bosch cordless drill…"
              aria-invalid={Boolean(errors.name) || undefined}
              aria-describedby="tool-name-help"
              className="h-11 text-base md:text-sm"
            />
            <p id="tool-name-help" className={cn("text-sm", errors.name ? "text-destructive" : "text-muted-foreground")}>
              {errors.name ?? `${NAME_MIN}–${NAME_MAX} characters.`}
            </p>
          </div>

          <fieldset className="space-y-2" aria-describedby="tool-category-help">
            <legend className="text-sm font-medium">Category</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CATEGORIES.map((c) => {
                const checked = values.category === c.value;
                return (
                  <label
                    key={c.value}
                    className={cn(
                      "flex h-14 cursor-pointer items-center gap-2.5 rounded-2xl p-1.5 pr-3 text-sm leading-tight font-medium transition-[background-color,box-shadow,scale] duration-150 active:scale-[0.96] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                      c.value === "other" && "max-sm:col-span-2",
                      checked ? "bg-primary text-primary-foreground shadow-xs" : "bg-card shadow-xs hover:bg-accent",
                    )}
                  >
                    <input
                      type="radio"
                      id={`category-${c.value}`}
                      name="category"
                      value={c.value}
                      checked={checked}
                      onChange={() => set("category", c.value)}
                      className="sr-only"
                    />
                    <CategoryArt
                      category={c.value}
                      size="thumb"
                      className={cn("size-11 rounded-[10px]", checked && "bg-card dark:bg-card")}
                    />
                    {c.label}
                  </label>
                );
              })}
            </div>
            {errors.category ? (
              <p id="tool-category-help" className="text-sm text-destructive">
                {errors.category}
              </p>
            ) : null}
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor="tool-condition">Condition</Label>
            <Select value={values.condition} onValueChange={(value) => set("condition", value as Condition)}>
              <SelectTrigger
                id="tool-condition"
                aria-invalid={Boolean(errors.condition) || undefined}
                aria-describedby="tool-condition-help"
                size="lg"
                className="w-full text-base sm:w-64 md:text-sm"
              >
                <SelectValue placeholder="Pick a condition">
                  {(value: Condition | null) => CONDITIONS.find((c) => c.value === value)?.label ?? "Pick a condition"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CONDITIONS.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p
              id="tool-condition-help"
              className={cn("text-sm", errors.condition ? "text-destructive" : "text-muted-foreground")}
            >
              {errors.condition ?? "Be honest. It saves awkward returns."}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="tool-description">Description (optional)</Label>
            <Textarea
              id="tool-description"
              name="description"
              autoComplete="off"
              maxLength={DESCRIPTION_MAX}
              value={values.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="What’s included, any quirks, pickup notes…"
              className="min-h-32 text-base md:text-sm"
            />
            <p className="text-right text-xs text-muted-foreground tabular-nums">
              {values.description.length}/{DESCRIPTION_MAX}
            </p>
          </div>

          {serverError ? (
            <p role="alert" className="rounded-md bg-status-overdue px-3 py-2 text-sm text-status-overdue-foreground">
              {serverError}
            </p>
          ) : null}

          <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 -mx-4 flex gap-2 border-t bg-background/90 px-4 py-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
            <ActionButton
              ref={submitRef}
              type="submit"
              size="lg"
              className="flex-1 md:flex-none"
              pending={pending}
              pendingLabel={mode === "create" ? "Listing your tool…" : "Saving…"}
            >
              {mode === "create" ? "List a Tool" : "Save Changes"}
            </ActionButton>
            <ActionButton type="button" variant="ghost" size="lg" onClick={cancel} disabled={pending}>
              Cancel
            </ActionButton>
          </div>

          {mode === "edit" && tool ? (
            <section aria-labelledby="danger-heading" className="space-y-3 rounded-xl bg-card p-5 shadow-sm">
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

        <aside aria-label="Preview" className="hidden lg:block">
          <div className="sticky top-24 space-y-3">
            <p className="text-sm font-medium text-muted-foreground">What Neighbours Will See</p>
            <ToolCardPreview tool={preview} />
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
      <div className="max-w-2xl space-y-6">
        <Skeleton className="h-11 w-full" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Array.from({ length: 7 }, (_, i) => (
            <Skeleton key={i} className={cn("h-14 rounded-2xl", i === 6 && "max-sm:col-span-2")} />
          ))}
        </div>
        <Skeleton className="h-11 w-64" />
        <Skeleton className="h-32 w-full" />
      </div>
    </div>
  );
}
