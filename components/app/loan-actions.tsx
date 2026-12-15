"use client";

import { useRef, useState } from "react";
import { ActionButton, type ActionButtonProps } from "@/components/app/action-button";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, type LoanView } from "@/lib/convex-api";
import { celebrate } from "@/lib/celebrate";
import { useAppMutation } from "@/lib/convex-hooks";

type LoanRef = Pick<LoanView, "id" | "counterpart" | "tool">;
type ButtonProps = Omit<ActionButtonProps, "onClick" | "children" | "pending">;

const DECLINE_REASON_MAX = 200;

export function ApproveButton({ loan, ...props }: { loan: LoanRef & Pick<LoanView, "conflict"> } & ButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { run, pending } = useAppMutation(api.loans.approve, {
    success: `Approved. ${loan.counterpart.firstName} has been notified.`,
    failure: "Couldn’t approve the request.",
  });
  return (
    <ActionButton
      {...props}
      pending={pending}
      pendingLabel="Approving…"
      disabled={props.disabled || loan.conflict}
      title={loan.conflict ? "This clashes with another booking or an overdue loan on this tool." : undefined}
      ref={buttonRef}
      onClick={async () => {
        // Measure before the await: the row may leave this tab as soon as the server confirms.
        const origin = buttonRef.current;
        const rect = origin?.getBoundingClientRect();
        const result = await run({ loanId: loan.id });
        if (result !== undefined) celebrate("approved", { origin: origin?.isConnected ? origin : null, rect });
      }}
    >
      Approve
    </ActionButton>
  );
}

export function DeclineButton({ loan, ...props }: { loan: LoanRef } & ButtonProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { run, pending } = useAppMutation(api.loans.decline, {
    success: `Declined. ${loan.counterpart.firstName} has been notified.`,
    failure: "Couldn’t decline the request.",
  });
  const name = loan.counterpart.firstName;
  return (
    <>
      <ActionButton variant="outline" {...props} onClick={() => setOpen(true)}>
        Decline
      </ActionButton>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Decline ${name}’s request?`}
        description={`${name} asked to borrow ${loan.tool.name}. They’ll be notified that you can’t lend it this time.`}
        confirmLabel="Decline"
        pendingLabel="Declining…"
        cancelLabel="Keep Request"
        destructive
        pending={pending}
        onConfirm={async () => {
          const trimmed = reason.trim();
          const result = await run({ loanId: loan.id, ...(trimmed ? { reason: trimmed } : {}) });
          if (result !== undefined) {
            setOpen(false);
            setReason("");
          }
        }}
      >
        <div className="space-y-2">
          <Label htmlFor={`decline-reason-${loan.id}`}>Reason (optional)</Label>
          <Textarea
            id={`decline-reason-${loan.id}`}
            name="reason"
            autoComplete="off"
            maxLength={DECLINE_REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. I need it myself that weekend…"
            className="min-h-20 text-base sm:text-sm"
          />
          <p className="flex justify-between text-xs text-muted-foreground">
            <span>{name} will see this.</span>
            <span className="tabular-nums">
              {reason.length}/{DECLINE_REASON_MAX}
            </span>
          </p>
        </div>
      </ConfirmDialog>
    </>
  );
}

export function CancelRequestButton({ loan, ...props }: { loan: LoanRef } & ButtonProps) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useAppMutation(api.loans.cancel, {
    success: "Request cancelled",
    failure: "Couldn’t cancel the request.",
  });
  return (
    <>
      <ActionButton variant="outline" size="sm" {...props} onClick={() => setOpen(true)}>
        Cancel Request
      </ActionButton>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Cancel your request for ${loan.tool.name}?`}
        description={`${loan.counterpart.firstName} will be told you no longer need it.`}
        confirmLabel="Cancel Request"
        pendingLabel="Cancelling…"
        cancelLabel="Keep Request"
        destructive
        pending={pending}
        onConfirm={async () => {
          const result = await run({ loanId: loan.id });
          if (result !== undefined) setOpen(false);
        }}
      />
    </>
  );
}

export function CancelBookingButton({ loan, ...props }: { loan: LoanRef } & ButtonProps) {
  const [open, setOpen] = useState(false);
  const name = loan.counterpart.firstName;
  const { run, pending } = useAppMutation(api.loans.cancel, {
    success: `Booking cancelled. ${name} has been notified.`,
    failure: "Couldn’t cancel the booking.",
  });
  return (
    <>
      <ActionButton variant="ghost" {...props} onClick={() => setOpen(true)}>
        Cancel Booking
      </ActionButton>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Cancel ${name}’s booking?`}
        description={`${name} will be told you can’t lend ${loan.tool.name} for these dates after all. It can’t be undone.`}
        confirmLabel="Cancel Booking"
        pendingLabel="Cancelling…"
        cancelLabel="Keep Booking"
        destructive
        pending={pending}
        onConfirm={async () => {
          const result = await run({ loanId: loan.id });
          if (result !== undefined) setOpen(false);
        }}
      />
    </>
  );
}

export function MarkReturnedButton({ loan, ...props }: { loan: LoanRef } & ButtonProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { run, pending } = useAppMutation(api.loans.markReturned, {
    success: `Loop closed. Thanks for lending your ${loan.tool.name}.`,
    failure: "Couldn’t mark it returned.",
  });
  return (
    <>
      <ActionButton {...props} ref={triggerRef} onClick={() => setOpen(true)}>
        Mark Returned
      </ActionButton>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Is ${loan.tool.name} back with you?`}
        description={`This closes the loan and sends ${loan.counterpart.firstName} a receipt. It can’t be undone.`}
        confirmLabel="Mark Returned"
        pendingLabel="Saving…"
        cancelLabel="Not Yet"
        pending={pending}
        onConfirm={async () => {
          const rect = triggerRef.current?.getBoundingClientRect();
          const result = await run({ loanId: loan.id });
          if (result === undefined) return;
          setOpen(false);
          celebrate("loop-closed", { origin: triggerRef.current, rect });
        }}
      />
    </>
  );
}
