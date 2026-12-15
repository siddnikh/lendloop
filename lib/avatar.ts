export type AvatarTone = { bg: string; fg: string };

/**
 * Four tones that stay distinct in both themes (checked by design/scripts/check-contrast.ts).
 * Marigold is deliberately absent: it is reserved for "You". In dark mode the on-loan
 * status token is marigold too, so it can't be in the pool either.
 */
export const AVATAR_TONES: readonly AvatarTone[] = [
  { bg: "bg-status-requested", fg: "text-status-requested-foreground" },
  { bg: "bg-status-available", fg: "text-status-available-foreground" },
  { bg: "bg-muted-foreground", fg: "text-background" },
  { bg: "bg-warning", fg: "text-warning-foreground" },
];

export const YOU_TONE: AvatarTone = { bg: "bg-primary", fg: "text-primary-foreground" };

function hash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function avatarTone(name: string): AvatarTone {
  return AVATAR_TONES[hash(name.trim().toLowerCase()) % AVATAR_TONES.length];
}
