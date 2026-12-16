"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionButton } from "@/components/app/action-button";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { MemberSince } from "@/components/app/member-since";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { EmptyState, ErrorState } from "@/components/app/states";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { AvailabilityBadge } from "@/components/app/tool-card";
import { ToolPhoto } from "@/components/brand/tool-photo";
import { AdminFooterNote, failIfForbidden, RowsSkeleton } from "@/components/screens/admin/common";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, type ToolCard } from "@/lib/convex-api";
import { useAppMutation, useAppQuery } from "@/lib/convex-hooks";
import { categoryLabel } from "@/lib/labels";

const REASONS = [
  { value: "Unsafe", label: "Unsafe" },
  { value: "Not a tool", label: "Not a tool" },
  { value: "Spam", label: "Spam" },
  { value: "Other", label: "Other" },
];

function RemoveDialog({ tool, onClose }: { tool: ToolCard | null; onClose: () => void }) {
  const [reason, setReason] = useState<string | null>(null);
  const { run, pending } = useAppMutation(api.admin.removeTool, {
    success: "Listing removed and logged",
    failure: "Couldn’t remove the listing.",
  });

  const close = () => {
    setReason(null);
    onClose();
  };

  return (
    <ConfirmDialog
      open={tool !== null}
      onOpenChange={(open) => !open && close()}
      title={tool ? `Remove ${tool.name} by ${tool.owner.firstName}?` : "Remove listing?"}
      description="Pending requests and bookings that haven’t started are cancelled and their borrowers notified. A loan already under way stays open until it’s returned."
      confirmLabel="Remove listing"
      pendingLabel="Removing…"
      pending={pending}
      destructive
      confirmDisabled={reason === null}
      onConfirm={async () => {
        if (!tool || !reason) return;
        const result = await run({ toolId: tool.id, note: `Reason: ${reason}` });
        if (result === null) close();
      }}
    >
      <div className="space-y-2">
        <label id="remove-reason-label" className="text-sm font-medium">
          Reason
        </label>
        <Select items={REASONS} value={reason} onValueChange={setReason}>
          <SelectTrigger size="default" aria-labelledby="remove-reason-label" className="w-full">
            <SelectValue placeholder="Choose a reason" />
          </SelectTrigger>
          <SelectContent>
            {REASONS.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </ConfirmDialog>
  );
}

export function ListingsTab() {
  const tools = useAppQuery(api.tools.list, {});
  const [target, setTarget] = useState<ToolCard | null>(null);

  if (tools.status === "error") {
    failIfForbidden(tools.error);
    return <ErrorState title="Couldn’t load listings" />;
  }
  if (tools.status === "pending") return <RowsSkeleton />;

  return (
    <div>
      {tools.data.length === 0 ? (
        <EmptyState size="compact" title="Nothing to review" body="There are no active listings." />
      ) : (
        <ul className="space-y-3">
          {tools.data.map((tool) => (
            <li key={tool.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-card p-4 shadow-sm">
              <ToolPhoto photoUrl={tool.photoUrl} category={tool.category} name={tool.name} className="size-12 rounded-[14px]" />
              <div className="min-w-0 flex-1 basis-48">
                <Link href={`/tools/${tool.id}`} className="block truncate text-base font-semibold hover:underline">
                  {tool.name}
                </Link>
                <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
                  <NeighbourAvatar name={tool.owner.firstName} imageUrl={tool.owner.imageUrl} size="xs" />
                  <span className="truncate">
                    {tool.owner.firstName} · {categoryLabel(tool.category)}
                  </span>
                  {tool.owner.trustedLender ? <TrustedBadge compact /> : null}
                  <MemberSince ms={tool.owner.memberSince} compact />
                </p>
              </div>
              <AvailabilityBadge availability={tool.availability} />
              <ActionButton
                variant="outline"
                className="text-destructive hover:text-destructive"
                onClick={() => setTarget(tool)}
              >
                Remove listing
              </ActionButton>
            </li>
          ))}
        </ul>
      )}
      <RemoveDialog key={target?.id ?? "none"} tool={target} onClose={() => setTarget(null)} />
      <AdminFooterNote />
    </div>
  );
}
