// E-63: NOTICES (DAEMONS' FRM/COMPANY.md, section 4) -- what the company has to tell the user. Read off the company log
// (company_log.ts) and never kept beside it, so a notice can't disagree with what it is about:
//   STANDING  a ruling the user owes: it is there for as long as the log says so, and a ruling (POST /api/company/log, the
//             body this hands out) is what takes it away. These are drawn in WAITING ON YOU too.
//   FADING    something told: it goes once read, or after a cycle. Which were read is kept for each account.
// For the user alone: a signed-in admin who is a person (server.ts). Every word DRAFT.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { CompanyLog, Entry } from "./company_log.ts";

export const CYCLE_MS = 14 * 24 * 3600_000;
/** what can be ruled: the body to send, and whether the user's own words go with it (in `why`) */
export type Ruling = { label: string; words: "no" | "may" | "must"; send: Record<string, unknown> };
export type Notice = { id: string; standing: boolean; lane: string; title: string; said: string; at: string; rulings: Ruling[]; link?: string };
export type NoticesView = { standing: Notice[]; fading: Notice[] };

const str = (v: unknown) => (typeof v === "string" ? v : "");
const rungName = (r: string) => r.replace(/-/g, " ");

function standing(e: Entry): Omit<Notice, "id" | "standing" | "at"> | null {
  const lane = str(e.fields.lane), said = e.notes.at(-1)?.text ?? "", last = e.history.at(-1);
  if (e.kind === "RUNG") {
    const rung = str(e.fields.rung), rule = (label: string, to: string, words: Ruling["words"] = "may"): Ruling =>
      ({ label, words, send: { do: "rule-rung", lane, rung, to } });
    if (e.state === "requested") return { lane, said, title: `asks to be trusted to ${rungName(rung)}`, rulings: [rule("GRANT", "granted"), rule("DECLINE", "declined")] };
    // the user's example: kept; taken back; or feedback, which keeps it and leaves the words on its record
    if (e.state === "used") return { lane, said, title: `used ${rungName(rung)} for the first time`,
                                     rulings: [rule("KEEP", "kept", "no"), rule("TAKE BACK", "taken-back"), rule("FEEDBACK", "kept", "must")] };
    // one the user suspended themself owes them nothing
    if (e.state === "suspended" && last && !last.by.startsWith("person:"))
      return { lane, said, title: `had ${rungName(rung)} suspended`, rulings: [rule("GIVE IT BACK", "granted"), rule("TAKE BACK", "taken-back")] };
  }
  if (e.kind === "AWAY" && e.state === "asked") {
    const from = str(e.fields.from), to = str(e.fields.to), rule = (label: string, v: string): Ruling => ({ label, words: "no", send: { do: "rule-time-off", id: e.id, to: v } });
    return { lane, said: str(e.fields.why), title: `asks for time off, ${from === to ? from : `${from} to ${to}`}`, rulings: [rule("APPROVE", "approved"), rule("DECLINE", "declined")] };
  }
  if (e.kind === "FEAT" && e.state === "proposed") {
    const rule = (label: string, v: string): Ruling => ({ label, words: "no", send: { do: "rule-feat", id: e.id, to: v } });
    return { lane, said: str(e.fields.words), title: `proposes a feat: ${e.title}`, rulings: [rule("CONFIRM", "confirmed"), rule("DECLINE", "declined")] };
  }
  if (e.kind === "IDEA" && e.state === "offered") {   // E-100: a PARALLAX's spark
    const rule = (label: string, v: string): Ruling => ({ label, words: "no", send: { do: "rule-idea", id: e.id, to: v } });
    return { lane, said: str(e.fields.words), title: `offers an idea for the next ThinkUp: ${e.title}`, rulings: [rule("TAKE IT", "taken"), rule("NOT NOW", "not-now")] };
  }
  if (e.kind === "CHILD" && e.state === "asked") {   // FAMILIES stage 4: a couple at home asks for a child (decided: the user approves each)
    const rule = (label: string, v: string): Ruling => ({ label, words: "no", send: { do: "rule-child", id: e.id, to: v } });
    return { lane, said: str(e.fields.why), title: `asks with ${str(e.fields.other)} for a child, ${str(e.fields.name)}`,
             rulings: [rule("APPROVE", "approved"), rule("DECLINE", "declined")] };
  }
  if (e.kind === "PARKED" && e.state === "parked") {   // E-94: your talk at a SyncUp, parked for after it
    const rule = (label: string, v: string): Ruling => ({ label, words: "no", send: { do: "rule-parked", id: e.id, to: v } });
    return { lane, said: str(e.fields.words), title: `parked your talk at ${e.title}`, link: str(e.fields.link), rulings: [rule("SETTLED", "settled"), rule("DROP IT", "dropped")] };
  }
  return null;
}

function fading(e: Entry): Omit<Notice, "id" | "standing" | "at"> | null {
  const lane = str(e.fields.lane), words = str(e.fields.words);
  if (e.kind === "PAY") return { lane, title: `was paid ${Number(e.fields.staters)} staters`, said: "", rulings: [] };
  if (e.kind === "SELFREVIEW") return { lane, title: "wrote its self-review", said: words, rulings: [] };
  if (e.kind === "IDEA" && e.state === "filed") return { lane, title: `filed its idea in the Backlog as ${str(e.fields.ticket)}: ${e.title}`, said: "", rulings: [] };
  // HR's time off design: a Conductor's ruling, and a sick day (never its cause)
  if (e.kind === "AWAY" && (e.state === "approved" || e.state === "declined") && e.history.at(-1)?.by.startsWith("lane:"))
    return { lane, title: `had its time off ${e.state} by ${e.history.at(-1)!.by.slice(5)}, ${str(e.fields.from)} to ${str(e.fields.to)}`, said: "", rulings: [] };
  if (e.kind === "SICK") return { lane, title: `called in sick, ${str(e.fields.day)}`, said: "", rulings: [] };
  if (e.kind === "ONEONE") return { lane, title: `held a 1:1 with ${str(e.fields.with) === "user" ? "you" : str(e.fields.with)}`, said: words, rulings: [] };
  return null;
}

export class Notices {
  private readonly log: CompanyLog;
  private readonly file: string | null;
  private readonly now: () => number;
  private read: Record<string, string[]> = {};
  constructor(o: { log: CompanyLog; file?: string | null; now?: () => number }) {
    this.log = o.log; this.file = o.file ?? null; this.now = o.now ?? (() => Date.now());
    if (this.file) try { const v = JSON.parse(readFileSync(this.file, "utf8")); if (v && typeof v === "object" && !Array.isArray(v)) this.read = v; } catch { /* none read yet */ }
  }

  private all(): NoticesView {
    const out: NoticesView = { standing: [], fading: [] };
    for (const e of this.log.view("user").entries) {
      const s = /^daemon:/.test(str(e.fields.lane)) ? null : standing(e);   // E-124: nothing to rule on for a daemon with no lane now
      if (s && e.kind === "RUNG") {   // GRANT only when the log would take it now (E-64)
        const can = this.log.switches(s.lane).flat().find((r) => r.rung === e.fields.rung)?.can ?? [];
        s.rulings = s.rulings.filter((r) => r.send.to !== "granted" || can.includes(String(r.send.to)));
      }
      // asked again after it was declined is a new notice: its id counts the steps it has been through
      if (s) out.standing.push({ ...s, id: `${e.id}:${e.history.length}`, standing: true, at: e.history.at(-1)?.at ?? e.at });
      const f = fading(e);
      if (f && this.now() - Date.parse(e.at) < CYCLE_MS) out.fading.push({ ...f, id: e.id, standing: false, at: e.at });
    }
    for (const l of [out.standing, out.fading]) l.sort((a, b) => b.at.localeCompare(a.at));
    return out;
  }

  view(account: string): NoticesView {
    const v = this.all(), read = new Set(this.read[account]);
    return { ...v, fading: v.fading.filter((n) => !read.has(n.id)) };
  }

  /** fading ones read; a standing one stays, whatever is sent */
  markRead(account: string, ids: unknown) {
    const live = new Set(this.all().fading.map((n) => n.id)), had = this.read[account] ?? [];
    const more = Array.isArray(ids) ? ids.filter((i): i is string => typeof i === "string") : [];
    // only those still within their cycle are worth remembering
    this.read[account] = [...new Set([...had, ...more])].filter((i) => live.has(i));
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file + ".new", JSON.stringify(this.read)); renameSync(this.file + ".new", this.file);
  }
}
