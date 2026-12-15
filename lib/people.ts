/** Must match the fallback first name written by `convex/users.ts` when Clerk has no given name. */
export const FALLBACK_FIRST_NAME = "Neighbour";

export type PersonRole = "lender" | "borrower" | "neighbour";

const ROLE_PHRASE: Record<PersonRole, string> = {
  lender: "the lender",
  borrower: "the borrower",
  neighbour: "your neighbour",
};

export function hasRealName(person: { firstName: string }): boolean {
  const name = person.firstName.trim();
  return name.length > 0 && name !== FALLBACK_FIRST_NAME;
}

export function personName(
  person: { firstName: string },
  role: PersonRole,
  opts?: { capitalize?: boolean },
): string {
  if (hasRealName(person)) return person.firstName.trim();
  const phrase = ROLE_PHRASE[role];
  return opts?.capitalize ? phrase.charAt(0).toUpperCase() + phrase.slice(1) : phrase;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0 || name.trim() === FALLBACK_FIRST_NAME) return "";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return (first + last).toUpperCase();
}
