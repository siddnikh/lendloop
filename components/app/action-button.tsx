import { Loader2 } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: "h-9 px-3 text-sm",
  default: "h-10 px-4 text-sm",
  lg: "h-11 px-5 text-base",
  icon: "size-10",
};

export type ActionButtonProps = Omit<ComponentProps<typeof Button>, "size"> & {
  size?: keyof typeof SIZES;
  pending?: boolean;
  pendingLabel?: ReactNode;
};

export function ActionButton({
  size = "default",
  pending = false,
  pendingLabel,
  disabled,
  className,
  children,
  ...props
}: ActionButtonProps) {
  return (
    <Button
      {...props}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={cn(
        SIZES[size],
        "rounded-md transition-[background-color,color,box-shadow,scale] duration-[120ms] ease-[var(--ease-out-soft)] active:scale-[0.96] active:not-aria-[haspopup]:translate-y-0",
        props.variant === "outline" && "shadow-xs",
        className,
      )}
    >
      {pending ? (
        <>
          <Loader2 aria-hidden="true" className="animate-spin" />
          {pendingLabel ?? children}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
