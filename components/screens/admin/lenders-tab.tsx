"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { EmptyState, ErrorState } from "@/components/app/states";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { AdminFooterNote, failIfForbidden, RowsSkeleton } from "@/components/screens/admin/common";
import { Switch } from "@/components/ui/switch";
import { api, type Lender } from "@/lib/convex-api";
import { useAppMutation, useAppQuery } from "@/lib/convex-hooks";

type Change = { lender: Lender; trusted: boolean };

function TrustDialog({ change, onClose }: { change: Change | null; onClose: () => void }) {
  const { run, pending } = useAppMutation(api.admin.setTrustedLender, {
    success: () => (change?.trusted ? `${change.lender.firstName} is now a Trusted Lender` : "Trusted Lender badge removed"),
    failure: "Couldn’t update the badge.",
  });
  const name = change?.lender.firstName ?? "";
  return (
    <ConfirmDialog
      open={change !== null}
      onOpenChange={(open) => !open && onClose()}
      title={change?.trusted ? `Mark ${name} as Trusted?` : `Remove ${name}’s Trusted Lender badge?`}
      description={
        change?.trusted
          ? "Borrowers will see a Trusted Lender badge on their listings."
          : "The badge will no longer appear on their listings."
      }
      confirmLabel={change?.trusted ? "Mark as Trusted" : "Remove Trusted Badge"}
      pendingLabel="Saving…"
      pending={pending}
      cancelLabel="Cancel"
      onConfirm={async () => {
        if (!change) return;
        const result = await run({ userId: change.lender.id, trusted: change.trusted });
        if (result === null) onClose();
      }}
    />
  );
}

export function LendersTab() {
  const lenders = useAppQuery(api.admin.listLenders, {});
  const [change, setChange] = useState<Change | null>(null);

  if (lenders.status === "error") {
    failIfForbidden(lenders.error);
    return <ErrorState title="Couldn’t load lenders" />;
  }
  if (lenders.status === "pending") return <RowsSkeleton />;

  return (
    <div>
      {lenders.data.length === 0 ? (
        <EmptyState size="compact" title="Nothing to review" body="No one has listed a tool yet." />
      ) : (
        <ul className="space-y-3">
          {lenders.data.map((lender) => (
            <li key={lender.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-card p-4 shadow-sm">
              <div className="flex min-w-0 flex-1 basis-40 items-center gap-2">
                <NeighbourAvatar name={lender.firstName} size="sm" />
                <span className="truncate text-base font-semibold">{lender.firstName}</span>
                {lender.trustedLender ? <TrustedBadge compact /> : null}
              </div>
              <dl className="flex gap-6 text-sm tabular-nums">
                <div>
                  <dt className="text-xs text-muted-foreground">Tools Listed</dt>
                  <dd>{lender.activeListings}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Completed Loans</dt>
                  <dd>{lender.completedLoans}</dd>
                </div>
              </dl>
              <label className="flex min-h-10 items-center gap-2 text-sm">
                <span>Trusted Lender</span>
                <Switch
                  checked={lender.trustedLender}
                  aria-label={`Trusted Lender: ${lender.firstName}`}
                  onCheckedChange={(checked) => setChange({ lender, trusted: checked })}
                />
              </label>
            </li>
          ))}
        </ul>
      )}
      <TrustDialog change={change} onClose={() => setChange(null)} />
      <AdminFooterNote />
    </div>
  );
}
