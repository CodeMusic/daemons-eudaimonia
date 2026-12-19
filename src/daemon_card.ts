// E-133 (the user, 2026-12-17 and 18): one daemon's card, on THE ALMANAC's DAEMONS tab, an admin's alone: the Campaigns its
// Challenges serve, its RESONANCE this cycle beside the last, and what it has shared: its docs, sheets, decks and files, its
// FIELDS conversations and its D-Mail. Read from where each is kept, never kept here. It is never set beside another daemon's
// (FRM/COMPANY.md's anti-goal), and a letter's words and a person's address stay in D-MAIL. Every word DRAFT.
import type { Goal, Progress } from "./goals.ts";
import type { Ticket } from "./redmine.ts";
import type { Measure, View } from "./resonance.ts";
import type { Way } from "./share.ts";

type Counting = { list(): Goal[]; count(ts: Ticket[]): Progress };
/** its Challenges by the Campaign each serves, in the user's order, and those that serve none */
export function serves(lane: string, tickets: readonly Ticket[], goals: Counting) {
  const its = tickets.filter((t) => t.lane === lane), all = goals.list(), known = new Set(all.map((g) => g.id));
  return { campaigns: all.map((g) => ({ id: g.id, title: g.title, horizon: g.horizon, done: !!g.done, ...goals.count(its.filter((t) => t.goal === g.id)) })).filter((c) => c.total > 0),
           none: goals.count(its.filter((t) => !t.goal || !known.has(t.goal))), all: goals.count(its) };
}

const few = (m: Measure) => ({ phrase: m.phrase?.count ?? null, sustain: m.sustain?.hours ?? null, chord: m.chord?.mean ?? null,
                               echoes: m.echoes?.count ?? null, response: m.response?.hours ?? null, rests: m.rests?.count ?? null });
/** its numbers this cycle and the cycle before, or null when RESONANCE has none for it */
export function pace(lane: string, view: (cycle?: string) => View) {
  const v = view(), now = v.numbers?.lanes?.[lane];
  if (!v.cycle || !now) return null;
  const before = v.cycles[v.cycles.indexOf(v.cycle) + 1] ?? null, last = before ? view(before).numbers?.lanes?.[lane] : undefined;
  return { cycle: v.cycle, final: v.numbers!.final, at: v.numbers!.at, dial: now.chord?.dial ?? null, now: few(now), before, last: last ? few(last) : null };
}

type Row = { handle: string; title: string; maker: string; made: string; with: Way[] };
export type Kind = "doc" | "sheet" | "deck" | "file";
/** what it made and shared, newest first; what it kept to itself is only counted */
export function sharedBy(lane: string, rows: Partial<Record<Kind, readonly Row[]>>) {
  const its = (Object.entries(rows) as [Kind, readonly Row[]][]).flatMap(([kind, rs]) => rs.filter((r) => r.maker === `agent:${lane}`)
    .map((r) => ({ kind, handle: r.handle, title: r.title, made: r.made, with: r.with })));
  const shared = its.filter((r) => r.with.length).sort((a, b) => b.made.localeCompare(a.made));
  return { shared, kept: its.length - shared.length };
}

type Obj = Record<string, unknown>;
const rowsOf = (v: unknown, key: string): Obj[] => { const x = (v as Obj | null)?.[key]; return Array.isArray(x) ? x : []; };
const str = (v: unknown) => (typeof v === "string" ? v : "");
/** the asker's FIELDS conversations it is in: their own with it, groups, and the one with everyone */
export const comms = (lane: string, v: unknown) => rowsOf(v, "comms").filter((c) => c.kind === "unified" || (Array.isArray(c.members) && c.members.includes(lane)))
  .map((c) => ({ name: str(c.name), kind: str(c.kind), made: str(c.made) }));

/** who is at the other end of a letter: a lane, "user", "conductor" (up the chain), or "email" for a person written to */
const end = (who: unknown, up = false) => (typeof who !== "string" || !who ? (up ? "conductor" : "user") : who.includes("@") ? "email" : who);
/** the letters it wrote and was written, newest first, from D-MAIL as the project lead sees it; one sent to several is one */
export function letters(lane: string, v: unknown) {
  const all = new Map(["inbox", "company", "email", "sent"].flatMap((k) => rowsOf(v, k)).map((l) => [l.id, l]));
  const each = [...all.values()].filter((l) => l.from === lane || l.to === lane)
    .map((l) => ({ id: Number(l.id), wrote: l.from === lane, others: [l.from === lane ? end(l.to, l.up === true && l.status === "held") : end(l.from)], kind: str(l.kind), subject: str(l.subject), at: str(l.at) }))
    .sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id);
  const out: typeof each = [];
  for (const l of each) {
    const same = l.wrote && out.find((x) => x.wrote && x.subject === l.subject && x.kind === l.kind && x.at.slice(0, 10) === l.at.slice(0, 10));
    if (same) same.others = [...new Set([...same.others, ...l.others])]; else out.push(l);
  }
  return out;
}
