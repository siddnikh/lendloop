import type { SvgAsset } from "@/components/brand/svg-assets";

export function InlineSvg({
  asset,
  className,
  strokeIcon = false,
}: {
  asset: SvgAsset;
  className?: string;
  strokeIcon?: boolean;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={asset.viewBox}
      aria-hidden="true"
      focusable="false"
      className={className}
      {...(strokeIcon && {
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round" as const,
        strokeLinejoin: "round" as const,
      })}
      dangerouslySetInnerHTML={{ __html: asset.markup }}
    />
  );
}
