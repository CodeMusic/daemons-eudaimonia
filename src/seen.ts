// E-90 (CEREMONIES, docs/superpowers/specs/2026-12-13-ceremonies-design.md): what each account has opened in CEREMONIES,
// so a row it has not is marked NEW for it alone. Kept on the site, by account id; nobody else's marks are ever sent.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";

const ID = /^[a-z0-9-]{1,24}:[A-Za-z0-9-]{1,64}$/, MOST = 2000, AT_ONCE = 100;

export class Seen {
  private readonly file: string | null;
  private v: Record<string, string[]> = {};
  constructor(file: string | null) {
    this.file = file;
    if (file) try {
      const r = JSON.parse(readFileSync(file, "utf8"));
      if (r && typeof r === "object") for (const [k, l] of Object.entries(r)) if (Array.isArray(l)) this.v[k] = l.filter((x) => typeof x === "string");
    } catch { /* nothing seen yet: everything is NEW once */ }
  }
  /** the ids this account has opened */
  of(account: string): Set<string> { return new Set(this.v[account] ?? []); }
  /** marks them opened; the oldest marks go first past MOST, and an id that is not a row's shape is refused */
  mark(account: string, ids: unknown): number {
    if (!Array.isArray(ids) || !ids.length || ids.length > AT_ONCE || !ids.every((i) => typeof i === "string" && ID.test(i)))
      throw new Refused("Send {ids: [kind:id, ...]}.");
    const had = this.v[account] ?? [], add = (ids as string[]).filter((i) => !had.includes(i));
    if (!add.length) return 0;
    this.v[account] = [...had, ...add].slice(-MOST);
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file + ".new", JSON.stringify(this.v), { mode: 0o600 }); renameSync(this.file + ".new", this.file);
    }
    return add.length;
  }
}
