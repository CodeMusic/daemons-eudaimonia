// E-166: what a guest may read only once everyone in it agrees: a 1:1, a letter in D-MAIL, a comm in FIELDS
// (docs/superpowers/specs/2026-12-22-guest-safe-design.md). Kept here: who said yes, when, and to exactly which words (as a
// hash, never the words); and an admin's lock over it. Shut is the first state of everything.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";
import type { Check } from "./guest_safe.ts";

type Kept = { opens: Record<string, Record<string, { at: string; of: string }>>; held: Record<string, string>; alone?: { who: string; since: string } };
/** the project lead now; `alone`: no other admin could have spoken as them */
export type Lead = { who: string; alone: boolean };
export const hashOf = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("base64url");

export class Agreed {
  private readonly file: string | null;
  private v: Kept = { opens: {}, held: {} };
  /** marks that can't be read: everything is shut, and nothing is written over them */
  readonly broken: boolean = false;
  constructor(file: string | null) {
    this.file = file;
    if (!file || !existsSync(file)) return;
    try {
      const d = JSON.parse(readFileSync(file, "utf8"));
      if (!d || typeof d.opens !== "object" || !d.opens || typeof d.held !== "object" || !d.held) throw new Error("not marks");
      this.v = d;
    } catch { this.broken = true; }
  }
  private save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file + ".new", JSON.stringify(this.v), { mode: 0o600 }); renameSync(this.file + ".new", this.file);
  }
  private whole() { if (this.broken) throw new Refused("What guests may read of this can't be read here, so it can't be changed.", 503); }

  /** what was said as the project lead with no name kept is this one's only if it was said since they were alone to be them */
  theirs(lead: Lead, at: string): boolean {
    if (this.broken) return false;
    const who = lead.alone ? lead.who : "";
    if (this.v.alone?.who !== who) {
      this.v.alone = { who, since: this.v.alone ? new Date().toISOString() : "" };
      try { this.save(); } catch { /* noticed again next time, and later is stricter */ }
    }
    return lead.alone && (!this.v.alone.since || Date.parse(at) >= Date.parse(this.v.alone.since));
  }

  held(id: string) { return this.broken || Object.hasOwn(this.v.held, id); }
  hold(id: string, on: boolean) {
    this.whole();
    if (on) this.v.held[id] ??= new Date().toISOString(); else delete this.v.held[id];
    this.save();
  }
  yes(id: string, who: string, of: string) {
    this.whole();
    this.v.opens[id] = { ...(this.v.opens[id] ?? {}), [who]: { at: new Date().toISOString(), of } };
    this.save();
  }
  no(id: string, who: string) {
    this.whole();
    if (!this.v.opens[id]) return;
    delete this.v.opens[id][who];
    if (!Object.keys(this.v.opens[id]).length) delete this.v.opens[id];
    this.save();
  }
  /** the words `who` said yes to, as they were kept; null when they did not */
  said(id: string, who: string): string | null {
    return !this.broken && Object.hasOwn(this.v.opens, id) && Object.hasOwn(this.v.opens[id], who) ? this.v.opens[id][who].of : null;
  }
  /** everything of a kind that somebody opened or an admin keeps */
  ids(kind: string): string[] { return this.broken ? [] : [...new Set([...Object.keys(this.v.opens), ...Object.keys(this.v.held)])].filter((k) => k.startsWith(kind)); }
  /** who has still to say yes to these words */
  missing(id: string, whos: readonly string[], of: string): string[] {
    return whos.filter((w) => this.broken || !Object.hasOwn(this.v.opens, id) || !Object.hasOwn(this.v.opens[id], w) || this.v.opens[id][w].of !== of);
  }
}

/** one thing as it stands. `whos`: a channel, or `person:<id>`; null when nobody can open it, and `shut` says why */
export type Asked = { id: string; whos: string[] | null; of: string; shut?: string; words: string[]; /** what an admin's lock hangs from, when not the id: any one of them shuts it */ locks?: string[] };
const kept = (g: Agreed, a: Asked) => (a.locks ?? [a.id]).some((k) => g.held(k));
export type Voice = { who: string; admin: boolean };
/** what a member is told: what a guest reads now, what their next say would be (null: none), who is still to agree, and
 *  the same in words (DRAFT) */
export type AgreedState = { read: "all" | "none"; next: boolean | null; may: boolean; waits: string[]; line: string };

const NOT_YOURS = "Only the channels in it, and a person their own words, open it to guests.";
export const isOpen = (g: Agreed, a: Asked, check: Check) => !!a.whos?.length && !a.shut && !kept(g, a) && !g.missing(a.id, a.whos, a.of).length && !wrong(a.words, check);
export const wrong = (words: readonly string[], check: Check): string | null => { for (const w of [...words, words.join("\n")]) { const no = check(w); if (no) return no; } return null; };

/** `reads`: whether a guest gets it now, which may hang from more than this one thing */
export function stateOf(g: Agreed, a: Asked, v: Voice, check: Check, reads = isOpen(g, a, check)): AgreedState {
  const inIt = !!a.whos?.includes(v.who), left = a.whos ? g.missing(a.id, a.whos, a.of) : [], mine = inIt && !left.includes(v.who);
  const next = kept(g, a) ? (v.admin ? true : null) : mine ? false : inIt && !a.shut ? true : v.admin && !!a.whos && !left.length ? false : null;
  const waits = a.shut ? [] : left.map((w) => (w === v.who ? "you" : w.startsWith("person:") ? "the project lead" : w)), all = !!a.whos && waits.length === a.whos.length;
  const line = reads ? "Guests can read this." : kept(g, a) ? "Members only: an admin keeps it so." : a.shut ? `Members only. ${a.shut}`
    : waits.length ? `Members only${all ? "" : waits[0] === "you" && waits.length === 1 ? ": it waits for you" : `, until ${waits.join(" and ")} agree${waits.length === 1 && waits[0] !== "you" ? "s" : ""}`}.` : "Members only.";
  return { read: reads ? "all" : "none", next, may: next !== null, waits, line };
}

/** a yes or a no. An admin shuts anyone's and lifts only that; a yes is only ever for those in it to give */
export function say(g: Agreed, a: Asked, v: Voice, read: unknown, check: Check) {
  if (typeof read !== "boolean") throw new Refused("read is true or false.");
  const inIt = !!a.whos?.includes(v.who), hold = (on: boolean) => { for (const k of a.locks ?? [a.id]) g.hold(k, on); };
  if (!inIt && !v.admin) throw new Refused(NOT_YOURS, 403);
  if (!read) { if (inIt) g.no(a.id, v.who); else hold(true); return; }
  const was = kept(g, a);
  if (was && !v.admin) throw new Refused("An admin keeps this members only.", 403);
  if (!inIt && !was) throw new Refused(a.shut ? `${a.shut} It stays members only.` : NOT_YOURS, a.shut ? 409 : 403);
  if (inIt) {
    const why = a.shut ?? wrong(a.words, check);
    if (why) throw new Refused(`${why} It stays members only.`, 409);
  }
  if (was) hold(false);
  if (inIt) g.yes(a.id, v.who, a.of);
}
