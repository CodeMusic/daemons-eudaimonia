// E-66, T-785: a ROOM -- one retro or one GamePlan, and its rules (docs/superpowers/specs/2026-12-06-play-design.md).
// No network, no clock and no file here: play_server.ts has those. A person is given only their own VIEW, and what is
// hidden from them (a card, an entry, a heart not yet shown) is never in it. Nothing is counted by a person's name.
import { randomInt, randomUUID } from "node:crypto";
import { Refused } from "./accounts.ts";
import type { Team, Ticket } from "./linear.ts";
import { type Theme, theme } from "./play_theme.ts";

export const KINDS = ["gameplan", "levelup", "finetuning", "both"] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (v: unknown): v is Kind => (KINDS as readonly unknown[]).includes(v);
export const NAMES: Record<Kind, string> = { gameplan: "⛳️ GamePlan", levelup: "🕹️ LevelUp++", finetuning: "🪉 Fine-Tuning",
                                             both: "🕹️🪉 LevelUp++ and Fine-Tuning" };
export const MOST = { people: 40, entries: 200, items: 200, text: 500, name: 40, loves: 3, deck: 20, card: 8 } as const;
export const BREAK_MS = 5 * 60_000;

const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";   // none that look alike
export const CODE = new RegExp(`^[${LETTERS}]{6}$`);
export const newCode = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join("");

// ---- GamePlan's cards and hands -----------------------------------------------------------------------------------------
export const DECKS: Record<string, readonly string[]> = {
  "Extended Fibonacci": ["0", "½", "1", "2", "3", "5", "8", "13", "20", "40", "100"],
  "Fibonacci": ["1", "2", "3", "5", "8", "13", "21"],
  "Powers of two": ["1", "2", "4", "8", "16", "32"],
  "1 to 10": ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
  "Shirt sizes": ["XS", "S", "M", "L", "XL", "XXL"],
};
export const UNSURE = "?", COFFEE = "☕";

export type Hand = "turkey" | "everyone" | "four" | "house" | "straight" | "three" | "twopairs" | "pair" | "longshot";

/** The hand the number cards make, best first, or null with fewer than two. `streak`: how many rounds before this one ended
 *  in everyone alike, in a row. */
export function hand(votes: readonly string[], deck: readonly string[], streak: number): Hand | null {
  const cards = votes.filter((v) => deck.includes(v));
  if (cards.length < 2) return null;
  const counts = new Map<string, number>();
  for (const c of cards) counts.set(c, (counts.get(c) ?? 0) + 1);
  const n = [...counts.values()].sort((a, b) => b - a);
  if (n.length === 1 && cards.length >= 3 && cards.length === votes.length) return streak >= 2 ? "turkey" : "everyone";
  if (n[0] >= 4) return "four";
  if (n[0] === 3 && n[1] >= 2) return "house";
  if (n[0] === 1 && cards.length >= 4) {
    const at = cards.map((c) => deck.indexOf(c));
    if (Math.max(...at) - Math.min(...at) === cards.length - 1) return "straight";
  }
  return n[0] === 3 ? "three" : n[0] === 2 && n[1] === 2 ? "twopairs" : n[0] === 2 ? "pair" : "longshot";
}

/** The number offered: the most picked, and on a tie the higher. */
export function offered(votes: readonly string[], deck: readonly string[]): string | null {
  const counts = new Map<string, number>();
  for (const v of votes) if (deck.includes(v)) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || deck.indexOf(b[0]) - deck.indexOf(a[0]))[0]?.[0] ?? null;
}

// ---- what a room holds --------------------------------------------------------------------------------------------------
export type Person = { id: string; name: string; pass: string; /** came in signed in, as someone who may start a session (T-801) */ signed?: boolean };
export type Item = { id: string; title: string; number: string | null; hand: Hand | null;
                     /** a Linear ticket (play_linear.ts), and how saving its number went */
                     ticket?: Ticket; saved?: { state: "saving" | "saved" | "failed" | "ask"; why?: string; of?: string; estimate?: string }; saving?: Promise<void> };
type Plan = { deck: string[]; items: Item[]; at: string | null; votes: Record<string, string>; shown: boolean; hand: Hand | null;
              showings: number; again: boolean; streak: number; auto: boolean; hands: Hand[]; rest: number | null;
              teams?: Record<string, Team & { cycle: string | null }> };
export const COLUMNS = ["start", "keep", "stop", "dial"] as const;
export type Column = (typeof COLUMNS)[number];
const PLAIN: Record<Column, string> = { start: "start doing", keep: "keep doing", stop: "stop doing", dial: "turn a dial" };
export const PHASES = ["write", "sort", "love", "talk"] as const;
type Phase = (typeof PHASES)[number];
type Entry = { id: string; column: Column; text: string; by: string; under: string | null };
type Action = { id: string; text: string; owner: string; from: string | null };
type Retro = { theme: Theme; columns: Column[]; phase: Phase; until: number | null; names: boolean; entries: Entry[];
               loves: Record<string, string[]>; actions: Action[] };
export type Kept = { code: string; kind: Kind; title: string; owner: string; host: string; runner: string | null; people: Person[];
                     /** everyone who was ever here, so an entry keeps its writer's name after they go */
                     known: Record<string, string>; made: number; touched: number; ended: number | null; plan: Plan | null; retro: Retro | null;
                     sent?: { id: string; ticket: Ticket | null; file: boolean; sending: boolean; actions: Record<string, { id: string; ticket: Ticket | null }> } };
export type Act = Record<string, unknown>;

const words = (v: unknown, most: number = MOST.text) => Array.from(String(v ?? "").replace(/[\s\p{Cc}]+/gu, " ").trim()).slice(0, most).join("");
/** Anyone's words as plain words in a Markdown file. */
export const md = (s: string) => s.replace(/[\\`*_[\]<>|~&]/g, "\\$&").replace(/^[#+\-=]/, "\\$&").replace(/^(\d+)([.)])/, "$1\\$2");

function deckOf(v: unknown): string[] {
  if (typeof v === "string" && Object.hasOwn(DECKS, v)) return [...DECKS[v]];
  const own = [...new Set((Array.isArray(v) ? v : []).map((c) => words(c, MOST.card)).filter((c) => c && c !== UNSURE && c !== COFFEE))];
  if (own.length) {
    if (own.length < 2 || own.length > MOST.deck) throw new Refused(`A deck is 2 to ${MOST.deck} cards.`);
    return own;
  }
  return [...DECKS["Extended Fibonacci"]];
}

export class Room {
  readonly kept: Kept;
  constructor(kept: Kept) { this.kept = kept; }

  static make(kind: Kind, owner: string, o: Act, now: number): Room {
    const th = theme(new Date(now)), title = words(o.title, 80);
    return new Room({
      code: newCode(), kind, owner, host: "", runner: null, people: [], known: {}, made: now, touched: now, ended: null,
      title: title || (kind === "gameplan" ? "" : `${th.mark} ${th.title}`),
      plan: kind !== "gameplan" ? null : { deck: deckOf(o.deck), items: [], at: null, votes: {}, shown: false, hand: null, showings: 0,
                                           again: false, streak: 0, auto: o.auto === true, hands: [], rest: null },
      retro: kind === "gameplan" ? null : { theme: th, columns: kind === "levelup" ? ["start", "keep", "stop"] : [...COLUMNS], phase: "write",
                                            until: null, names: o.names === true, entries: [], loves: {}, actions: [] },
    });
  }

  person(id: string) { return this.kept.people.find((p) => p.id === id) ?? null; }
  byPass(hash: string) { return this.kept.people.find((p) => p.pass === hash) ?? null; }
  runs(id: string) { return id === this.kept.host || id === this.kept.runner; }

  join(name: unknown, pass: string, now: number): Person {
    const k = this.kept;
    if (k.ended) throw new Refused("That session has ended.", 410);
    const base = words(name, MOST.name);
    if (!base) throw new Refused("Type a name.");
    if (k.people.length >= MOST.people) throw new Refused("That session is full.", 409);
    const taken = new Set(k.people.map((p) => p.name.toLowerCase()));
    let n = base;
    for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${base} ${i}`;
    const p = { id: randomUUID(), name: n, pass };
    k.people.push(p);
    k.known[p.id] = n;
    if (!k.host) k.host = p.id;
    k.touched = now;
    return p;
  }

  /** One person does one thing. `online`: who is here now. */
  act(me: string, a: Act, online: ReadonlySet<string>, now: number) {
    const k = this.kept;
    if (!this.person(me)) throw new Refused("You are not in that session.", 403);
    if (k.ended) throw new Refused("That session has ended.", 410);
    const host = () => { if (me !== k.host) throw new Refused("Only the host can do that.", 403); };
    const runs = () => { if (!this.runs(me)) throw new Refused("Only whoever is running it can do that.", 403); };
    k.touched = now;
    const id = String(a.id ?? "");
    switch (a.do) {
      case "title": runs(); k.title = words(a.text, 80); return;
      case "run": host(); k.runner = this.person(id) && id !== k.host ? id : null; return;
      case "remove":
        host();
        if (id === k.host) throw new Refused("The host stays.");
        k.people = k.people.filter((p) => p.id !== id);
        if (k.runner === id) k.runner = null;
        if (k.plan && !k.plan.shown) delete k.plan.votes[id];
        this.settle(online, now);
        return;
      case "end": host(); k.ended = now; return;
    }
    if (k.plan) return this.planAct(k.plan, me, a, id, runs, online, now);
    return this.retroAct(k.retro!, me, a, id, runs, now);
  }

  /** Cards show by themselves once everyone here has voted. Asked again when someone leaves. Says if it changed anything. */
  settle(online: ReadonlySet<string>, now: number): boolean {
    const p = this.kept.plan;
    if (!p || !p.auto || p.shown || !p.at || this.kept.ended) return false;
    const here = this.kept.people.filter((x) => online.has(x.id));
    if (!here.length || !here.every((x) => p.votes[x.id])) return false;
    this.show(p);
    return true;
  }

  private show(p: Plan) {
    if (p.shown || !Object.keys(p.votes).length) return;
    p.shown = true;
    p.showings++;
    p.hand = hand(Object.values(p.votes), p.deck, p.again ? 0 : p.streak);
    if (p.hand) p.hands.push(p.hand);
    // only a round's first showing counts toward a run of everyone alike, or breaks one; a turkey starts a new run
    if (!p.again) p.streak = p.hand === "turkey" ? 0 : p.hand === "everyone" ? p.streak + 1 : 0;
  }

  private round(p: Plan, at: string | null, again = false) {
    p.at = at; p.votes = {}; p.shown = false; p.hand = null; p.again = again;
  }

  addItems(list: { title: string; ticket?: Ticket }[]) {
    const p = this.kept.plan!;
    if (!list.length) return;
    if (p.items.length + list.length > MOST.items) throw new Refused(`At most ${MOST.items} items.`);
    for (const x of list) p.items.push({ id: randomUUID(), title: words(x.title), number: null, hand: null, ...(x.ticket ? { ticket: x.ticket } : {}) });
    if (!p.at) this.round(p, p.items.find((i) => i.number === null)!.id);
  }

  private planAct(p: Plan, me: string, a: Act, id: string, runs: () => void, online: ReadonlySet<string>, now: number) {
    const item = p.items.find((i) => i.id === id);
    switch (a.do) {
      case "add": {
        runs();
        const titles = String(a.text ?? "").slice(0, 16_000).split("\n").map((l) => words(l)).filter(Boolean);
        if (!titles.length) throw new Refused("Type what to vote on.");
        return this.addItems(titles.map((title) => ({ title })));
      }
      case "drop":
        runs();
        p.items = p.items.filter((i) => i.id !== id);
        if (p.at === id) this.round(p, p.items.find((i) => i.number === null)?.id ?? null);
        return;
      case "turn": runs(); if (item) this.round(p, id, item.number !== null); return;
      case "auto": runs(); p.auto = a.on === true; this.settle(online, now); return;
      case "vote": {
        if (!p.at) throw new Refused("There is nothing to vote on yet.");
        if (p.shown) throw new Refused("The cards are already shown.", 409);
        const card = String(a.card ?? "");
        if (a.card === null) delete p.votes[me];
        else if (p.deck.includes(card) || card === UNSURE || card === COFFEE) p.votes[me] = card;
        else throw new Refused("No such card.");
        this.settle(online, now);
        return;
      }
      case "show": runs(); this.show(p); return;
      case "again": runs(); if (p.at) this.round(p, p.at, true); return;
      case "accept": {
        runs();
        const on = p.items.find((i) => i.id === p.at);
        if (!on || !p.shown) throw new Refused("Show the cards first.", 409);
        const number = words(a.number, MOST.card);
        if (!number) throw new Refused("Choose a number.");
        on.number = number;
        on.hand = p.hand;
        this.round(p, p.items.find((i) => i.number === null)?.id ?? null);
        return;
      }
      case "rest": runs(); p.rest = a.on === false ? null : now + BREAK_MS; return;
    }
    throw new Refused("No such thing to do.");
  }

  private retroAct(r: Retro, me: string, a: Act, id: string, runs: () => void, now: number) {
    const entry = r.entries.find((e) => e.id === id), text = words(a.text);
    switch (a.do) {
      case "write": {
        if (r.phase === "love") throw new Refused("The board is being voted on.", 409);
        if (!r.columns.includes(a.column as Column)) throw new Refused("No such column.");
        if (!text) throw new Refused("Type something.");
        if (r.entries.length >= MOST.entries) throw new Refused("The board is full.", 409);
        r.entries.push({ id: randomUUID(), column: a.column as Column, text, by: me, under: null });
        return;
      }
      case "edit":
        if (!entry || entry.by !== me) throw new Refused("Only whoever wrote it can change it.", 403);
        if (text) entry.text = text;
        return;
      case "unwrite":
        if (!entry || (entry.by !== me && !(r.phase !== "write" && this.runs(me)))) throw new Refused("Only whoever wrote it can take it back.", 403);
        r.entries = r.entries.filter((e) => e !== entry);
        for (const e of r.entries) if (e.under === id) e.under = null;
        for (const k of Object.keys(r.loves)) r.loves[k] = r.loves[k].filter((x) => x !== id);
        return;
      case "phase": {
        runs();
        if (!(PHASES as readonly unknown[]).includes(a.to)) throw new Refused("No such part.");
        r.phase = a.to as Phase;
        r.until = null;
        return;
      }
      case "timer": {
        runs();
        const minutes = Number(a.minutes);
        r.until = minutes > 0 && minutes <= 60 ? now + minutes * 60_000 : null;
        return;
      }
      case "stack": {   // one entry onto another, or off again
        if (r.phase === "write" || r.phase === "love") throw new Refused("Not yet.", 409);
        const onto = a.onto ? r.entries.find((e) => e.id === a.onto) : null;
        if (!entry || (a.onto && !onto) || onto === entry) throw new Refused("No such entry.", 404);
        const top = onto ? onto.under ?? onto.id : null;
        if (top === entry.id) return;
        if (top) for (const e of r.entries) if (e.under === entry.id) e.under = top;
        entry.under = top;
        return;
      }
      case "love": {
        if (r.phase !== "love") throw new Refused("The voting is not open.", 409);
        if (!entry || entry.under) throw new Refused("No such entry.", 404);
        const mine = r.loves[me] ?? [];
        if (mine.includes(id)) r.loves[me] = mine.filter((x) => x !== id);
        else if (mine.length >= MOST.loves) throw new Refused(`${MOST.loves} hearts each.`);
        else r.loves[me] = [...mine, id];
        return;
      }
      case "action": {
        if (a.id && (!entry || (r.phase === "write" && entry.by !== me))) throw new Refused("No such entry.", 404);
        if (r.actions.length >= MOST.entries) throw new Refused("That is enough to do.", 409);
        if (entry && r.actions.some((x) => x.from === entry.id)) return;
        const what = text || entry?.text;
        if (!what) throw new Refused("Type something.");
        r.actions.push({ id: randomUUID(), text: what, owner: words(a.owner, MOST.name), from: entry?.id ?? null });
        return;
      }
      case "reaction": {
        const x = r.actions.find((y) => y.id === id);
        if (!x) throw new Refused("No such action item.", 404);
        if (text) x.text = text;
        if (a.owner !== undefined) x.owner = words(a.owner, MOST.name);
        return;
      }
      case "unaction": r.actions = r.actions.filter((x) => x.id !== id); return;
    }
    throw new Refused("No such thing to do.");
  }

  private hearts(r: Retro) {
    const n = new Map<string, number>();
    for (const l of Object.values(r.loves)) for (const id of l) n.set(id, (n.get(id) ?? 0) + 1);
    return n;
  }
  /** The entries as they stand, the most loved first once the voting is over. */
  private ranked(r: Retro) {
    const n = this.hearts(r);
    const over = r.phase === "talk" || this.kept.ended !== null;
    return over ? [...r.entries].sort((x, y) => (n.get(y.id) ?? 0) - (n.get(x.id) ?? 0)) : r.entries;
  }

  /** What one person sees, and nothing else. */
  view(me: string, online: ReadonlySet<string>, now: number) {
    const k = this.kept, p = k.plan, r = k.retro, hearts = r ? this.hearts(r) : null;
    const open = !!r && (r.phase !== "write" || k.ended !== null), tallied = !!r && (r.phase === "talk" || k.ended !== null);
    return {
      code: k.code, kind: k.kind, name: NAMES[k.kind], title: k.title, now, ended: k.ended, you: me, host: me === k.host, runs: this.runs(me),
      people: k.people.map((x) => ({ id: x.id, name: x.name, here: online.has(x.id), host: x.id === k.host, runner: x.id === k.runner, ...(me === k.host ? { signed: !!x.signed } : {}),
                                     voted: p ? !!p.votes[x.id] : undefined, card: p?.shown ? p.votes[x.id] ?? null : undefined })),
      plan: p && {
        deck: p.deck, extra: [UNSURE, COFFEE], items: p.items.map(({ id, title, number, hand, ticket, saved }) => ({ id, title, number, hand, key: ticket?.key ?? null, url: ticket?.url || null,
                                                                          team: ticket?.team ?? null, saved: ticket && this.runs(me) ? saved ?? null : null })), at: p.at, mine: p.votes[me] ?? null, shown: p.shown, auto: p.auto, rest: p.rest,
        showings: p.showings, hand: p.hand, offered: p.shown ? offered(Object.values(p.votes), p.deck) : null,
        coffees: p.shown ? Object.values(p.votes).filter((v) => v === COFFEE).length : 0,
        teams: me === k.host ? Object.values(p.teams ?? {}) : [],
        edges: p.shown && p.hand === "longshot" ? this.edges(p) : null,
      },
      retro: r && {
        theme: r.theme, plain: PLAIN, columns: r.columns, phase: r.phase, until: r.until, names: r.names,
        entries: this.ranked(r).map((e) => {
          const mine = e.by === me, seen = open || mine;
          return { id: e.id, column: e.column, mine, text: seen ? e.text : null, by: r.names && seen ? k.known[e.by] ?? null : null, under: e.under,
                   loved: !!r.loves[me]?.includes(e.id), hearts: tallied ? hearts!.get(e.id) ?? 0 : null };
        }),
        left: MOST.loves - (r.loves[me]?.length ?? 0), actions: r.actions,
      },
      file: me === k.host ? this.file(me, now) : null,   // the host's browser keeps this, in case the session is lost
    };
  }

  private edges(p: Plan) {
    const at = Object.entries(p.votes).filter(([, c]) => p.deck.includes(c)).sort((a, b) => p.deck.indexOf(a[1]) - p.deck.indexOf(b[1]));
    return at.length < 2 ? null : [at[0][1], at[at.length - 1][1]];
  }

  /** A retro in short: what is to be done, and what was most loved in each column. No name that was hidden is in it. */
  summary(): string {
    const r = this.kept.retro!, n = this.hearts(r), v: string[] = [];
    if (r.actions.length) v.push("## Action items", "", ...r.actions.map((x) => `- ${md(x.text)}${x.owner ? `, ${md(x.owner)}` : ""}`), "");
    for (const c of r.columns) {
      const top = this.ranked(r).filter((e) => e.column === c && !e.under).slice(0, 3);
      if (top.length) v.push(`## ${r.theme[c]} (${PLAIN[c]})`, "", ...top.map((e) => `- ${md(e.text)}${n.get(e.id) ? ` (${n.get(e.id)} ❤)` : ""}`), "");
    }
    return v.join("\n").trim();
  }

  /** The whole of it as Markdown, with only what `me` may see. */
  file(me: string, now: number): string {
    const k = this.kept, v: string[] = [`# ${NAMES[k.kind]}${k.title ? ": " + md(k.title) : ""}`, "", new Date(k.made).toDateString(), ""];
    if (k.plan) {
      v.push("| Item | Number |", "|---|---|", ...k.plan.items.map((i) => `| ${md(i.title)} | ${i.number === null ? "" : md(i.number)} |`));
    } else if (k.retro) {
      const r = k.retro, open = r.phase !== "write" || k.ended !== null, over = r.phase === "talk" || k.ended !== null, n = this.hearts(r);
      const line = (e: Entry) => md(e.text) + (over && n.get(e.id) ? ` (${n.get(e.id)} ❤)` : "") + (r.names ? `, ${md(k.known[e.by] ?? "")}` : "");
      const entries = this.ranked(r).filter((e) => open || e.by === me);
      v.push("## Action items", "", ...(r.actions.length ? r.actions.map((x) => `- [ ] ${md(x.text)}${x.owner ? `, ${md(x.owner)}` : ""}`) : ["None."]));
      for (const c of r.columns) {
        v.push("", `## ${r.theme[c]} (${PLAIN[c]})`, "");
        const tops = entries.filter((e) => e.column === c && !e.under);
        if (!tops.length) v.push("Nothing.");
        for (const e of tops) v.push(`- ${line(e)}`, ...entries.filter((x) => x.under === e.id).map((x) => `  - ${line(x)}`));
      }
    }
    return v.join("\n") + "\n";
  }
}
