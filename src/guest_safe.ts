// E-161: GUEST SAFE -- the check anything open to a guest passes, by default or by a flag, each time a guest asks
// (docs/superpowers/specs/2026-12-22-guest-safe-design.md). It says why a thing is kept back, never what was found.
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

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

// ---- names -----------------------------------------------------------------------------------------------------------
/** names that are everyday words: matched only with a capital, or after @ or : */
const EVERYDAY = new Set(("will may mark grace hope faith joy rose lily art bill sue pat drew dawn eve autumn summer august ivy olive violet daisy " +
  "pearl amber star sky grant chase chance hunter page king young long short rich brown white black green gray grey stone woods field fields " +
  "hill rivers lake love price case cash penny guy ray max skip trip wade reed miles major wells banks bush baker cook bell day best").split(" "));

/** words as they read: links decoded, accents, full-width letters and invisible characters folded away; case kept */
export function plain(w: string): string {
  let t = w;
  for (let i = 0; i < 3 && /%[0-9a-f]{2}/i.test(t); i++) t = t.replace(/(?:%[0-9a-f]{2})+/gi, (m) => { try { return decodeURIComponent(m); } catch { return m; } });
  return t.normalize("NFKD").replace(/[\p{M}\p{Cf}]/gu, "");
}
const WORDS = [/\p{L}+/gu, /[\p{L}\p{N}]+/gu];   // twice, so wren2 and pip2 are both found
/** a name as it is matched: small words, one space apart; "" for one too short to tell anybody */
const nameKey = (n: string) => { const k = (plain(n).toLowerCase().match(WORDS[1]) ?? []).join(" "); return k.length < 2 || ANYONE.has(k) ? "" : k; };

/** every run of words in a text that could be a name of one of these lengths */
function* runs(text: string, sizes: Iterable<number>): Generator<string> {
  const long = [...sizes];
  for (const by of WORDS) {
    const at = [...text.matchAll(by)].map((m) => ({ w: m[0].toLowerCase(), said: /^\p{Lu}/u.test(m[0]) || /[@:]/.test(text[m.index - 1] ?? "") }));
    for (let i = 0; i < at.length; i++) for (const n of long) {
      if (i + n > at.length) continue;
      const k = at.slice(i, i + n).map((x) => x.w).join(" ");
      for (const one of k.endsWith("s") ? [k, k.slice(0, -1)] : [k]) if (at[i].said || !EVERYDAY.has(one)) yield one;
    }
  }
}

/** Names once held here: a member's old alias, or someone who left. Only a keyed one-way mark of each is kept, so
 *  whoever asked to be forgotten is not written down. Marks that can't be read lock everything (`broken`). */
export class Held {
  private readonly file: string | null;
  private readonly key: string = randomBytes(32).toString("base64url");
  private readonly marks = new Map<string, number>();   // a mark, and how many words it is
  private readonly known = new Map<string, string>();
  readonly broken: boolean = false;
  constructor(file: string | null) {
    this.file = file;
    if (!file || !existsSync(file)) return;
    try {
      const d = JSON.parse(readFileSync(file, "utf8")) as { key: string; marks: Record<string, number> };
      if (typeof d.key !== "string" || d.key.length < 32 || !d.marks || Object.values(d.marks).some((n) => !Number.isInteger(n) || n < 1)) throw new Error("not marks");
      this.key = d.key; this.marks = new Map(Object.entries(d.marks));
    } catch { this.broken = true; }
  }
  private mark(k: string): string {
    const had = this.known.get(k); if (had) return had;
    if (this.known.size > 100_000) this.known.clear();
    const m = createHmac("sha256", this.key).update(k).digest("base64url").slice(0, 22);
    this.known.set(k, m);
    return m;
  }
  learn(names: Iterable<string>) {
    if (this.broken) return;
    let more = false;
    for (const n of names) { const k = nameKey(n); if (k && !this.marks.has(this.mark(k))) { this.marks.set(this.mark(k), k.split(" ").length); more = true; } }
    if (!more || !this.file) return;
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    writeFileSync(this.file + ".writing", JSON.stringify({ key: this.key, marks: Object.fromEntries(this.marks) }), { mode: 0o600 });
    renameSync(this.file + ".writing", this.file);
  }
  names(text: string): boolean {
    for (const k of runs(text, new Set(this.marks.values()))) if (this.marks.has(this.mark(k))) return true;
    return false;
  }
}

export function tells(o: { names: Iterable<string>; secrets?: readonly RegExp[]; held?: Held }): Check {
  const names = new Set([...o.names].map(nameKey).filter(Boolean)), sizes = new Set([...names].map((n) => n.split(" ").length));
  const known = new Map<string, string | null>();
  const why = (w: string) => {
    if (o.held?.broken) return "What names were held here can't be read.";
    const p = plain(w);
    for (const k of runs(p, sizes)) if (names.has(k)) return "It names a member.";
    if (o.held?.names(p)) return "It names a member.";
    if (EMAIL.test(w) || EMAIL.test(p)) return "It holds an email address.";
    return o.secrets?.some((s) => s.test(w) || s.test(p)) ? "It holds something the game keeps secret." : null;
  };
  return (w) => {
    if (!known.has(w)) { if (known.size > 20_000) known.clear(); known.set(w, why(w)); }
    return known.get(w)!;
  };
}
