// THE RUNS OF OTHER HARNESSES (E-152): what each run did and what it cost, one line at a time, in a file beside the keys.
// The run (harness_main.ts) writes it and the site reads it; both are this account's, on this machine. A line says when, which
// harness, channel and ticket, the tokens and the dollars, and at the end what came of it: never a word of what was said.
// MOST A DAY is kept from here, so a file that is there and can't be read counts as everything spent. DRAFT words.
import { appendFileSync, closeSync, existsSync, fstatSync, mkdirSync, openSync, readSync } from "node:fs";
import { dirname } from "node:path";

/** `came`: what came of the run, on its last line only */
export type Line = { at: string; run: string; harness: string; lane: string; ticket: string; in: number; out: number; cost: number; came?: string };
export type Today = { spent: number; runs: number; last: { at: string; lane: string; ticket: string; came: string } | null };

const TAIL = 4 << 20;   // far more than a day can write
const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
/** the day a moment is in, by this machine's clock */
const dayOf = (at: Date) => `${at.getFullYear()}-${at.getMonth() + 1}-${at.getDate()}`;

export class Ledger {
  readonly file: string | null;
  private held: Line[] = [];
  constructor(file: string | null = null) { this.file = file; }

  add(l: Omit<Line, "at">, at: Date = new Date()) {
    const line: Line = { at: at.toISOString(), ...l };
    if (!this.file) return void this.held.push(line);
    mkdirSync(dirname(this.file), { recursive: true });
    appendFileSync(this.file, JSON.stringify(line) + "\n", { mode: 0o600 });
  }

  private lines(): Line[] {
    if (!this.file) return this.held;
    if (!existsSync(this.file)) return [];
    const fd = openSync(this.file, "r");
    try {
      const size = fstatSync(fd).size, from = Math.max(0, size - TAIL), b = Buffer.alloc(size - from);
      readSync(fd, b, 0, b.length, from);
      const rows = b.toString("utf8").split("\n").slice(from ? 1 : 0), out: Line[] = [];
      for (const r of rows) { try { const l = JSON.parse(r) as Line; if (typeof l?.harness === "string" && typeof l.at === "string") out.push(l); } catch { /* a line cut short by a crash */ } }
      return out;
    } finally { closeSync(fd); }
  }

  /** what a harness did and spent today; spent is Infinity when it can't be read */
  today(harness: string, now: Date = new Date()): Today {
    let mine: Line[];
    try { mine = this.lines().filter((l) => l.harness === harness); } catch { return { spent: Infinity, runs: 0, last: null }; }
    const day = mine.filter((l) => dayOf(new Date(l.at)) === dayOf(now)), end = mine.findLast((l) => l.came);
    return { spent: day.reduce((n, l) => n + count(l.cost), 0), runs: new Set(day.map((l) => l.run)).size,
             last: end ? { at: end.at, lane: end.lane, ticket: end.ticket, came: end.came! } : null };
  }
}
