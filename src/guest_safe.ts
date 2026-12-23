// E-161: GUEST SAFE -- the check anything open to a guest passes, by default or by a flag, each time a guest asks
// (docs/superpowers/specs/2026-12-22-guest-safe-design.md). It says why a thing is kept back, never what was found.
import { existsSync, readFileSync } from "node:fs";

/** why a guest may not read some words, or null when they may */
export type Check = (words: string) => string | null;

const EMAIL = /[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]{2,}/;
/** no one's in particular */
const ANYONE = new Set(["admin", "guest"]);

/** DAEMONS' private patterns (docs/private/secrets_patterns.txt): one a line, # a note. A bad one is named by its line only. */
export function secretsIn(text: string): RegExp[] {
  return text.split("\n").flatMap((raw, i) => {
    const l = raw.trim();
    if (!l || l.startsWith("#")) return [];
    try { return [new RegExp(l.replace(/^\(\?i\)/, ""), l.startsWith("(?i)") ? "i" : "")]; }
    catch { throw new Error(`a secret's pattern can't be read: line ${i + 1}`); }
  });
}
export const secretsAt = (file: string): RegExp[] => (existsSync(file) ? secretsIn(readFileSync(file, "utf8")) : []);

export function tells(o: { names: Iterable<string>; secrets?: readonly RegExp[] }): Check {
  const names = [...new Set([...o.names].map((n) => n.trim().toLowerCase()))].filter((n) => n && !ANYONE.has(n));
  const named = names.length ? new RegExp(`(?<![\\p{L}\\p{N}_])(?:${names.map((n) => n.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&")).join("|")})(?![\\p{L}\\p{N}_])`, "iu") : null;
  return (w) => (named?.test(w) ? "It names a member." : EMAIL.test(w) ? "It holds an email address."
    : o.secrets?.some((s) => s.test(w)) ? "It holds something the game keeps secret." : null);
}
