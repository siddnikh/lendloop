import { cn } from "@/lib/utils";

const VARIANTS = {
  primary: { light: "/brand/logo.svg", dark: "/brand/logo-on-dark.svg", ratio: 618 / 154 },
  wordmark: { light: "/brand/wordmark.svg", dark: "/brand/wordmark-on-dark.svg", ratio: 446 / 154 },
};

export function Logo({
  variant = "primary",
  height = 28,
  className,
}: {
  variant?: keyof typeof VARIANTS;
  height?: number;
  className?: string;
}) {
  const { light, dark, ratio } = VARIANTS[variant];
  const width = Math.round(height * ratio);
  return (
    <span translate="no" className={cn("inline-flex shrink-0", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static SVG lockups; next/image adds nothing here */}
      <img src={light} alt="LendLoop" width={width} height={height} className="dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={dark} alt="LendLoop" width={width} height={height} className="hidden dark:block" />
    </span>
  );
}

export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/logo-mark.svg" alt="LendLoop" width={size} height={size} className={cn("shrink-0", className)} />
  );
}
