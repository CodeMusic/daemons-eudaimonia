// E-68: a review that failed, remembered: tried again later and later (15 minutes, 30, an hour ... a day), never every pass
// for ever; a new head starts afresh. Kept in data/sandbox/review_tries.json beside reviews.jsonl; this machine's report
// counts them for THE MACHINES, so reviews that fail are seen on THE DASHBOARD.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const FIRST_MS = 15 * 60_000, MOST_MS = 24 * 3600_000;
export type Try = { sha: string; tries: number; first: string; next: string; why: string };
export type Failing = { count: number; since: string; why: string };

export class Tries {
  private readonly file: string;
  private readonly now: () => number;
  private v: Record<string, Try> = {};
  constructor(file: string, now: () => number = () => Date.now()) {
    this.file = file; this.now = now;
    try { const v = JSON.parse(readFileSync(file, "utf8")); if (v && typeof v === "object" && !Array.isArray(v)) this.v = v; } catch { /* none yet */ }
  }
  /** when it may be tried again, or null: now */
  waits(pr: string, sha: string): Date | null {
    const t = this.v[pr];
    return t?.sha === sha && Date.parse(t.next) > this.now() ? new Date(t.next) : null;
  }
  failed(pr: string, sha: string, why: string) {
    const was = this.v[pr]?.sha === sha ? this.v[pr] : null, tries = (was?.tries ?? 0) + 1, at = new Date(this.now()).toISOString();
    // a minute short of the pass's own quarter hours, so a wait never just misses one
    const wait = Math.min(MOST_MS, FIRST_MS * 2 ** Math.min(tries - 1, 10)) - 60_000;
    this.v[pr] = { sha, tries, first: was?.first ?? at, next: new Date(this.now() + wait).toISOString(), why: why.slice(0, 200) };
    this.keep();
  }
  done(pr: string) { if (this.v[pr]) { delete this.v[pr]; this.keep(); } }
  /** a repository's pull requests no longer open are forgotten */
  open(repo: string, numbers: number[]) {
    const gone = Object.keys(this.v).filter((k) => k.startsWith(repo + "#") && !numbers.includes(Number(k.split("#")[1])));
    for (const k of gone) delete this.v[k];
    if (gone.length) this.keep();
  }
  failing(): Failing | null {
    const all = Object.values(this.v).sort((a, b) => a.first.localeCompare(b.first));
    return all.length ? { count: all.length, since: all[0].first, why: all[all.length - 1].why } : null;
  }
  private keep() {
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file + ".new", JSON.stringify(this.v, null, 1)); renameSync(this.file + ".new", this.file);
  }
}
