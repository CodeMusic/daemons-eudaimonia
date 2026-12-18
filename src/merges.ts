// E-58, T-896: READY TO MERGE -- every pull request in Code Review, how far it is, and what waits for the user to merge. Judged by
// DAEMONS' tools/reviews.py, with no model, and put here each half hour by the ops lane; kept as it last said. Every word DRAFT.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";
import { OWNER, type Changes } from "./changes.ts";
import { LANES, TICKET_ID } from "./redmine.ts";

const STATES = ["reviewing", "changes", "signing", "ready"] as const, CHECKS = ["passed", "running", "failed", "none"] as const;
const ROWS_MOST = 200, LINK = new RegExp(`^https://github\\.com/${OWNER}/([\\w.-]+)/pull/(\\d+)$`);
export type Verdict = { lane: string; verdict: string | null };
export type Pr = { name: string; number: number; subject: string; url: string; head: string; checks: (typeof CHECKS)[number]; mergeable: string };
export type Row = { ticket: string; title: string; lane: string; state: (typeof STATES)[number]; waits: string[];
  /** why only the user merges it: what a channel or the user wrote on the ticket, and what the script found itself */ flag: string[]; rules: string[];
  /** what keeps AUTO MERGE from it; none: it is taken at the next run while that is on */ auto: string[];
  reviews: Verdict[]; sign: Verdict | null; prs: Pr[] };

const words = (v: unknown, most = 300): string => { if (typeof v !== "string" || v.length > most) throw new Refused("Those are not rows."); return v; };
const list = <T>(v: unknown, f: (x: any) => T, most = 20): T[] => { if (!Array.isArray(v) || v.length > most) throw new Refused("Those are not rows."); return v.map(f); };
const one = <T extends string>(v: unknown, of: readonly T[]): T => { if (!of.includes(v as T)) throw new Refused("Those are not rows."); return v as T; };
const who = (v: unknown) => one(v, [...LANES, "user"]);
const said = (v: any): Verdict => ({ lane: who(v?.lane), verdict: v.verdict == null ? null : words(v.verdict, 30) });

function rowOf(r: any): Row {
  if (!r || typeof r !== "object" || !TICKET_ID.test(String(r.ticket))) throw new Refused("Those are not rows.");
  return { ticket: r.ticket, title: words(r.title), lane: who(r.lane), state: one(r.state, STATES), waits: list(r.waits, (x) => words(x)), flag: list(r.flag, (x) => words(x, 400)),
    rules: list(r.rules, (x) => words(x, 800)), auto: list(r.auto, (x) => words(x)), reviews: list(r.reviews, said), sign: r.sign == null ? null : said(r.sign),
    prs: list(r.prs, (p): Pr => {
      const at = LINK.exec(words(p?.url));
      if (!at || !/^[0-9a-f]{40}$/.test(String(p.head))) throw new Refused("Those are not rows.");
      return { name: at[1], number: Number(at[2]), subject: words(p.subject), url: p.url, head: p.head, checks: one(p.checks, CHECKS), mergeable: words(p.mergeable, 20) };
    }) };
}

export class Ready {
  private readonly file: string;
  private readonly now: () => number;
  constructor(file: string, now: () => number = Date.now) { this.file = file; this.now = now; }

  /** what the script last said, and when; nothing before it has, or when that can't be read */
  view(): { at: string | null; rows: Row[] } {
    if (existsSync(this.file)) try { const v = JSON.parse(readFileSync(this.file, "utf8")); if (Array.isArray(v?.rows)) return { at: v.at ?? null, rows: v.rows }; } catch { /* as if it said nothing */ }
    return { at: null, rows: [] };
  }
  private keep(v: { at: string | null; rows: Row[] }) {
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file + ".new", JSON.stringify(v), { mode: 0o600 });
    renameSync(this.file + ".new", this.file);
  }
  put(rows: unknown) { this.keep({ at: new Date(this.now()).toISOString(), rows: list(rows, rowOf, ROWS_MOST) }); }
  /** the user's own mark shows at once; the script reads it from the ticket at its next run */
  flagged(ticket: string, flag: string[]) {
    const v = this.view(), r = v.rows.find((x) => x.ticket === ticket);
    if (r) { r.flag = flag; this.keep(v); }
  }
}

/** the rows as GitHub has them since: without the pull requests merged or closed, and one pushed to goes back to its review */
export function since(v: { at: string | null; rows: Row[] }, changes: Pick<Changes, "now"> | null): Row[] {
  if (!v.at || !changes) return v.rows;
  return v.rows.flatMap((r) => {
    const prs = r.prs.filter((p) => changes.now(p.name, p.number, v.at!) !== "gone");
    const moved = prs.some((p) => { const head = changes.now(p.name, p.number, v.at!); return head !== null && head !== p.head; });
    return prs.length ? [{ ...r, prs, ...(moved ? { state: "reviewing" as const, waits: ["a review of what it is now"] } : {}) }] : [];
  });
}

/** WAITING ON YOU's: each pull request of what is ready */
export const toMerge = (rows: Row[]) => rows.filter((r) => r.state === "ready").flatMap((r) =>
  r.prs.map((p) => ({ ...p, ticket: r.ticket, lane: r.lane, verdicts: r.reviews, sign: r.sign, only: [...r.flag, ...r.rules] })));
