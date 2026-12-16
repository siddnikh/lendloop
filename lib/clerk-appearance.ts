import type { ClerkProvider } from "@clerk/nextjs";
import type { ComponentProps } from "react";

export type Appearance = NonNullable<ComponentProps<typeof ClerkProvider>["appearance"]>;

// Clerk paints links with colorPrimary, and marigold text on white is about 1.5:1, so every
// link-like element is pinned to the ochre --link token instead.
const LINK = {
  color: "var(--link)",
  fontWeight: 500,
  textUnderlineOffset: "4px",
  "&:hover": { color: "var(--link)", textDecoration: "underline" },
} as const;

const PILL_BUTTON = {
  borderRadius: "9999px",
  boxShadow: "none",
  minHeight: "2.75rem",
  transitionProperty: "background-color, color, box-shadow, scale",
  transitionDuration: "120ms",
  "&:active": { scale: "0.96" },
} as const;

export const clerkAppearance: Appearance = {
  options: {
    logoImageUrl: "/brand/logo-mark.svg",
    logoLinkUrl: "/",
    socialButtonsVariant: "blockButton",
    shimmer: false,
  },
  variables: {
    colorPrimary: "var(--primary)",
    colorPrimaryForeground: "var(--primary-foreground)",
    colorForeground: "var(--foreground)",
    colorMutedForeground: "var(--muted-foreground)",
    colorMuted: "var(--muted)",
    colorBackground: "var(--popover)",
    colorInput: "var(--background)",
    colorInputForeground: "var(--foreground)",
    colorNeutral: "var(--foreground)",
    colorBorder: "var(--border)",
    colorRing: "var(--ring)",
    colorDanger: "var(--destructive)",
    colorSuccess: "var(--success)",
    colorWarning: "var(--warning)",
    colorShadow: "oklch(0.25 0.02 80 / 0.16)",
    colorModalBackdrop: "oklch(0.215 0.01 88 / 0.45)",
    fontFamily: "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif",
    fontFamilyButtons: "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif",
    borderRadius: "0.875rem",
  },
  elements: {
    modalBackdrop: { backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" },
    // The frame lives on cardBox so the form and Clerk's footer read as one surface; card and
    // footer stay flat inside it, split only by a hairline.
    cardBox: {
      borderRadius: "28px",
      backgroundColor: "var(--popover)",
      boxShadow: "0 0 0 1px var(--border), var(--elevation-4)",
      overflow: "hidden",
    },
    card: { borderRadius: 0, boxShadow: "none", backgroundColor: "transparent", border: "none" },
    headerTitle: {
      fontFamily: "var(--font-bricolage), var(--font-geist-sans), sans-serif",
      fontWeight: 650,
      letterSpacing: "-0.02em",
    },
    logoBox: { height: "2.5rem" },
    formButtonPrimary: {
      ...PILL_BUTTON,
      backgroundColor: "var(--primary)",
      backgroundImage: "none",
      color: "var(--primary-foreground)",
      fontWeight: 600,
      "&::after": { display: "none" },
      "&:hover, &:focus": { backgroundColor: "var(--primary)", filter: "brightness(0.96)" },
    },
    buttonArrowIcon: { display: "none" },
    socialButtonsBlockButton: { ...PILL_BUTTON, boxShadow: "var(--elevation-1)" },
    formFieldInput: {
      borderRadius: "14px",
      minHeight: "2.75rem",
      fontSize: "1rem",
      boxShadow: "0 0 0 1px var(--input)",
      "&:focus": { boxShadow: "0 0 0 1px var(--ring), 0 0 0 4px color-mix(in oklch, var(--ring) 35%, transparent)" },
    },
    otpCodeFieldInput: { borderRadius: "14px" },
    footer: { background: "transparent", marginTop: 0, borderTop: "1px solid var(--border)" },
    footerActionLink: LINK,
    formFieldAction: LINK,
    formResendCodeLink: LINK,
    identityPreviewEditButton: LINK,
    identityPreviewEditButtonIcon: { color: "var(--link)" },
    alternativeMethodsBlockButton: { ...PILL_BUTTON, boxShadow: "var(--elevation-1)" },
    backLink: LINK,
  },
};
