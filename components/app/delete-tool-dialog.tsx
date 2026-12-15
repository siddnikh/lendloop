"use client";

import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { api, type Id } from "@/lib/convex-api";
import { useAppMutation } from "@/lib/convex-hooks";

export function DeleteToolDialog({
  tool,
  open,
  onOpenChange,
  onDeleted,
}: {
  tool: { id: Id<"tools">; name: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
}) {
  const { run, pending } = useAppMutation(api.tools.remove, {
    success: `${tool.name} deleted`,
    failure: `Couldn’t delete ${tool.name}.`,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Delete ${tool.name}?`}
      description="Pending requests for it will be cancelled automatically and borrowers notified. Tools that are on loan or have an approved booking can’t be deleted until that loan is over."
      confirmLabel="Delete Tool"
      pendingLabel="Deleting…"
      destructive
      pending={pending}
      onConfirm={async () => {
        const result = await run({ toolId: tool.id });
        if (result !== undefined) {
          onOpenChange(false);
          onDeleted?.();
        }
      }}
    />
  );
}
