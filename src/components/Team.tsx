"use client";

export type Role = "EMMA" | "BOB" | "ALEX" | "MIKE";

export const ROLES: Record<Role, { name: string; title: string; emoji: string; color: string }> = {
  EMMA: { name: "Emma", title: "产品经理", emoji: "👩‍💼", color: "text-pink-400" },
  BOB: { name: "Bob", title: "架构师", emoji: "👨‍🔬", color: "text-purple-400" },
  ALEX: { name: "Alex", title: "工程师", emoji: "👨‍💻", color: "text-emerald-400" },
  MIKE: { name: "Mike", title: "团队负责人", emoji: "🧑‍💼", color: "text-amber-400" },
};

export const ROLE_ORDER: Role[] = ["EMMA", "BOB", "ALEX", "MIKE"];

// Parse a streamed assistant text chunk into role-tagged segments.
// Recognizes [EMMA]/[BOB]/[ALEX]/[MIKE] markers; text before any marker is
// attributed to the last seen role (or null if none yet).
export function parseRoles(text: string): { role: Role | null; text: string }[] {
  const segments: { role: Role | null; text: string }[] = [];
  const re = /\[(EMMA|BOB|ALEX|MIKE)\]/g;
  let last: Role | null = null;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const before = text.slice(lastIndex, m.index);
    if (before.trim()) segments.push({ role: last, text: before });
    last = m[1] as Role;
    lastIndex = re.lastIndex;
  }
  const tail = text.slice(lastIndex);
  if (tail.trim()) segments.push({ role: last, text: tail });
  return segments;
}

// Determine which role is currently "active" (last marker seen) for the team panel.
export function activeRole(text: string): Role | null {
  const re = /\[(EMMA|BOB|ALEX|MIKE)\]/g;
  let last: Role | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) last = m[1] as Role;
  return last;
}

// Strip role markers from text for display (so [EMMA] etc. don't show literally).
export function stripMarkers(text: string): string {
  return text.replace(/\[(EMMA|BOB|ALEX|MIKE)\]/g, "").trim();
}