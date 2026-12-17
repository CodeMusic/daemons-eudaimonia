// THE COMMONS (d-Suite stage 6; DAEMONS spec 2026-12-14-manifold-workspace-design.md section 8): a culture that grows
// itself. Each Field is a culture, and MANIFOLD the culture above them; each holds a CHARTER drawn from its lines. A
// line's way: PROPOSED (on THE TABLE) -> THE CALL, by consent (DECIDED, its objections written down either way, or PARKED)
// -> three days in WAITING ON YOU (the user lets it stand, says NO, or NOT NOW; MANIFOLD's own waits for a YES) -> its
// TRIAL for one Revolution -> THE LOOK BACK: KEPT, DROPPED or CHANGED. A KEPT line SPREADS: it is offered on the other
// cultures' tables. A passed TOOL is a ticket the culture wants, never code it writes.
//
// THE KEEL: what no culture may change -- the never-lists, the safety rules, pay, rungs and reviews, the game's design --
// is refused by code before THE CALL (`keel`). Its list is DAEMONS' FRM/COMMONS.md, the user's to change; the words below
// are what is read when that file is not here.
//
// Kept in the workspace's database, a space of its own (form "commons"), so the company log's forms stay as the other
// apps keep them. Every word DRAFT.
//
// 6.3 THE CHARTER: drawn from the lines, never kept apart from them: its dials (a Field's own value of a dial THE DIALS
// allow "by each Field", the later decision winning), spoken norms, rituals, tools, words, and where each came from. It is
// a page in DRIVE's THE COMMONS folder (charterPage, read live), and THE DIALS read a Field's held values (`held`).
import { existsSync, readFileSync } from "node:fs";
import { Refused } from "./accounts.ts";
import { cycles } from "./calendar.ts";
import { fieldsNow } from "./company.ts";
import type { Form, Item, Praxis } from "./praxis.ts";

/** every culture, as the org stands (T-875): each Field's, and MANIFOLD's */
export const cultures = () => [...fieldsNow().map((f) => ({ id: f.id, name: f.name })), { id: "manifold", name: "MANIFOLD" }];
export const LINE_KINDS = ["dial", "norm", "ritual", "tool", "word"] as const;
export type LineKind = (typeof LINE_KINDS)[number];
/** where a proposal came from (never who said what in THE TALK: that is the ceremony's) */
export const SOURCES = ["daemon", "person", "retro", "offering", "liner", "spread", "changed"] as const;
export const VETO_DAYS = 3;
const DAY_MS = 86_400_000;

const text = (d: string) => ({ type: "text" as const, title: d });
const long = (d: string) => ({ type: "long" as const, title: d });
export const FORM: Form = {
  name: "commons", version: 2,
  kinds: {
    LINE: { title: "Line", states: [
      { name: "proposed", phase: "open" }, { name: "parked", phase: "open" }, { name: "decided", phase: "doing" },
      { name: "trial", phase: "doing" }, { name: "kept", phase: "done" }, { name: "dropped", phase: "aside" },
      { name: "changed", phase: "aside" }, { name: "vetoed", phase: "aside" }, { name: "not-now", phase: "aside", title: "not now" },
      { name: "refused", phase: "aside" }],
      fields: { culture: text("whose charter"), sort: text("dial, norm, ritual, tool or word"), line: long("the line, as the charter would hold it"),
                dial: text("a dial's name, for a dial"), value: text("its value, for a dial"), why: long("why it was proposed"),
                from: text("where it came from"), by: text("who proposed it"), objections: long("objections, written down either way"),
                decided: text("when THE CALL passed it"), trial: text("the Revolution's cycle its trial began in"), grewFrom: text("the line it grew from"),
                keel: text("the KEEL line it touched, when refused"), ticket: text("a TOOL line's ticket, once filed (6.8)") } },
  },
};

// ---- THE KEEL -------------------------------------------------------------------------------------------------------

export type Keel = { dials: string[]; words: { line: string; re: RegExp }[] };
/** what is read when FRM/COMMONS.md is not here: the same list, DRAFT until the user reviews it */
export const KEEL_DEFAULT: Keel = {
  dials: ["metronome", "metronome-cap", "stop", "reviewers", "review", "dmail-cap", "salaries", "pay", "pto", "rungs"],
  words: [
    { line: "pay, wages and the bank", re: /\b(pay|paid|wages?|salar(y|ies)|staters?|bonus)\b/i },
    { line: "rungs and what a daemon is trusted to do", re: /\b(rungs?|promot(e|ion)|demot(e|ion))\b/i },
    { line: "reviews, by evidence, by the record", re: /\b(reviews?|reviewers?|appraisal)\b/i },
    { line: "no lane scored by throughput; nothing ranked", re: /\b(throughput|rank(ing|ed)?|leaderboard|score(s|d)?)\b/i },
    { line: "the safety rules: STOP, THE METRONOME's caps, the D-MAIL cap", re: /\b(stop|metronome|cap|caps|d-?mail cap)\b/i },
    { line: "a model's words never act", re: /\b(model|llm|ai)\b.*\b(run|execute|merge|publish|send|act)s?\b/i },
    { line: "the never-lists: nothing personal, no key, no secret", re: /\b(secrets?|passwords?|keys?|tokens?|personal)\b/i },
    { line: "the game's design: the bible and the type chart", re: /\b(type chart|bible|craft rule)\b/i },
  ],
};
/** THE KEEL from FRM/COMMONS.md: its ```keel block (JSON: dials, and words as {line, re}); the default when absent or unread */
export function readKeel(file: string | null): Keel {
  if (!file || !existsSync(file)) return KEEL_DEFAULT;
  try {
    const m = /```keel\s*\n([\s\S]*?)\n```/.exec(readFileSync(file, "utf8"));
    if (!m) return KEEL_DEFAULT;
    const j = JSON.parse(m[1]) as { dials?: string[]; words?: { line: string; re: string }[] };
    return { dials: (j.dials ?? []).map(String), words: (j.words ?? []).map((w) => ({ line: String(w.line), re: new RegExp(String(w.re), "i") })) };
  } catch { return KEEL_DEFAULT; }
}
/** the KEEL line a proposal would touch, or null */
export function keel(k: Keel, p: { kind: string; line: string; dial?: string }): string | null {
  if (p.kind === "dial" && p.dial && k.dials.includes(p.dial.toLowerCase())) return `the dial ${p.dial}`;
  return k.words.find((w) => w.re.test(p.line) || (p.dial ? w.re.test(p.dial) : false))?.line ?? null;
}

// ---- the commons ----------------------------------------------------------------------------------------------------

export type LineView = { id: string; culture: string; kind: LineKind; line: string; dial: string | null; value: string | null; why: string;
                         from: string; by: string; state: string; at: string; decided: string | null; trial: string | null; parent: string | null;
                         objections: string; keel: string | null; waitsTill: string | null; ticket: string | null };
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const cultureOf = (v: unknown) => { const c = cultures().find((x) => x.id === v); if (!c) throw new Refused(`A culture is one of: ${cultures().map((x) => x.id).join(", ")}.`); return c.id; };

export class Commons {
  readonly p: Praxis;
  private readonly now: () => number;
  private readonly keelOf: () => Keel;
  private readonly dialOf: ((dial: string, value: string) => string) | null;
  /** `dial`: THE DIALS' check of a dial line -- the dial may be held by each Field, and the value is one it allows (it
   *  throws why not, and gives the value as the dial keeps it) */
  constructor(p: Praxis, o: { now?: () => number; keel?: () => Keel; dial?: (dial: string, value: string) => string } = {}) {
    this.p = p; this.now = o.now ?? Date.now; this.keelOf = o.keel ?? (() => KEEL_DEFAULT); this.dialOf = o.dial ?? null;
  }
  space() {
    const s = this.p.spaces().find((x) => x.form?.name === FORM.name);
    if (s && (s.form?.version ?? 0) < FORM.version) { this.p.adopt(s.id, FORM, { actor: "eudaimonia" }); return this.p.space(s.id)!; }
    return s ?? this.p.space(this.p.makeSpace({ title: "THE COMMONS", prefix: "CM", form: FORM, reach: "home", actor: "eudaimonia" }))!;
  }
  private items() { return this.p.items(this.space().id, { kind: "LINE", archived: false }); }
  private one(id: unknown): Item {
    const it = this.p.item(str(id));
    if (!it || it.kind !== "LINE" || it.space !== this.space().id) throw new Refused("No such line.", 404);
    return it;
  }
  /** the Revolution's cycle now ("R5C3H"), from the FRM's count */
  private cycleNow() { const d = new Date(this.now()).toISOString().slice(0, 10); return cycles(d, d)[0]?.name ?? null; }
  private lineOf(it: Item): LineView {
    const decided = str(it.fields.decided) || null;
    return { id: it.id, culture: str(it.fields.culture), kind: str(it.fields.sort) as LineKind, line: str(it.fields.line), dial: str(it.fields.dial) || null,
             value: str(it.fields.value) || null, why: str(it.fields.why), from: str(it.fields.from), by: str(it.fields.by), state: it.state ?? "proposed",
             at: it.made, decided, trial: str(it.fields.trial) || null, parent: str(it.fields.grewFrom) || null, objections: str(it.fields.objections),
             keel: str(it.fields.keel) || null, ticket: str(it.fields.ticket) || null,
             waitsTill: it.state === "decided" && decided && str(it.fields.culture) !== "manifold" ? new Date(Date.parse(decided) + VETO_DAYS * DAY_MS).toISOString() : null };
  }
  private to(it: Item, state: string, by: string, fields: Record<string, unknown> = {}) {
    this.p.transaction(() => {
      for (const [k, v] of Object.entries(fields)) this.p.set(it.id, k, v, { actor: by });
      this.p.state(it.id, state, { actor: by });
    });
  }

  /** a decision left three days without a NO or a NOT NOW begins its trial (MANIFOLD's waits for a YES). Each read settles. */
  settle() {
    const now = this.now();
    for (const it of this.items()) {
      if (it.state !== "decided" || str(it.fields.culture) === "manifold") continue;
      if (Date.parse(str(it.fields.decided)) + VETO_DAYS * DAY_MS <= now) this.to(it, "trial", "eudaimonia", { trial: this.cycleNow() ?? "" });
    }
  }

  /** a proposal, onto THE TABLE; refused by THE KEEL (kept, marked REFUSED, so the refusal is part of the lineage) */
  propose(by: string, o: Record<string, unknown>): LineView {
    const culture = cultureOf(o.culture);
    const kind = LINE_KINDS.find((k) => k === o.kind);
    if (!kind) throw new Refused(`A line is one of: ${LINE_KINDS.join(", ")}.`);
    const line = str(o.line).trim(), why = str(o.why).trim(), dial = str(o.dial).trim().toLowerCase();
    let value = str(o.value).trim();
    if (!line || line.length > 600) throw new Refused("A line is one to 600 letters.");
    if (why.length > 2000) throw new Refused("Why is at most 2000 letters.");
    if (kind === "dial" && (!/^[a-z0-9-]{1,40}$/.test(dial) || !value)) throw new Refused("A dial line names its dial and its value.");
    const touched = keel(this.keelOf(), { kind, line, dial });
    if (kind === "dial" && !touched) {
      if (culture === "manifold") throw new Refused("MANIFOLD's dials are THE DIALS themselves, turned by the user.");
      if (this.dialOf) value = this.dialOf(dial, value);
    }
    const from = SOURCES.find((s) => s === o.from) ?? (by.startsWith("person:") ? "person" : "daemon");
    const parent = str(o.parent) ? this.one(o.parent).id : "";
    const id = this.p.make(this.space().id, "LINE", { title: line.slice(0, 120), culture, sort: kind, line, dial, value, why, from, by, grewFrom: parent, keel: touched ?? "" }, { actor: by });
    if (touched) this.p.state(id, "refused", { actor: "eudaimonia" });
    return this.lineOf(this.p.item(id)!);
  }

  /** THE CALL, by consent: it passes unless an objection stands; the objections are written down either way */
  call(by: string, id: unknown, passed: boolean, objections: unknown) {
    const it = this.one(id);
    if (!["proposed", "parked"].includes(it.state ?? "")) throw new Refused("Only a line on THE TABLE is called.", 409);
    const o = str(objections).trim().slice(0, 4000);
    if (!passed && !o) throw new Refused("A line that does not pass says the objection that stood.");
    this.to(it, passed ? "decided" : "parked", by, { objections: o, ...(passed ? { decided: new Date(this.now()).toISOString() } : {}) });
  }

  /** the user's part: NO, NOT NOW, or (MANIFOLD's own, or not to wait) YES */
  rule(by: string, id: unknown, to: unknown) {
    const it = this.one(id);
    if (it.state !== "decided") throw new Refused("Only a decision waiting on you is ruled.", 409);
    if (to === "no") this.to(it, "vetoed", by);
    else if (to === "not-now") this.to(it, "not-now", by);
    else if (to === "yes") this.to(it, "trial", by, { trial: this.cycleNow() ?? "" });
    else throw new Refused("Say yes, no or not-now.");
  }

  /** THE LOOK BACK: a trial KEPT (and offered to the other cultures), DROPPED, or CHANGED (the change goes on THE TABLE) */
  lookBack(by: string, id: unknown, to: unknown, changed?: unknown): LineView[] {
    const it = this.one(id);
    if (it.state !== "trial") throw new Refused("Only a line on trial is looked back at.", 409);
    const v = this.lineOf(it);
    if (to === "kept") {
      this.to(it, "kept", by);
      // SPREAD: offered on each other Field's table, with where it came from (MANIFOLD's own is the company's already)
      return v.culture === "manifold" ? [] : cultures().filter((c) => c.id !== v.culture && c.id !== "manifold").map((c) =>
        this.propose("eudaimonia", { culture: c.id, kind: v.kind, line: v.line, dial: v.dial ?? "", value: v.value ?? "", from: "spread", parent: v.id,
                                     why: `Kept by ${cultures().find((x) => x.id === v.culture)?.name ?? v.culture} after a Revolution's trial.` }));
    }
    if (to === "dropped") { this.to(it, "dropped", by); return []; }
    if (to === "changed") {
      const line = str(changed).trim();
      if (!line) throw new Refused("A changed line says what it becomes.");
      this.to(it, "changed", by);
      return [this.propose(by, { culture: v.culture, kind: v.kind, line, dial: v.dial ?? "", value: v.value ?? "", from: "changed", parent: v.id, why: `Changed at THE LOOK BACK from: ${v.line}` })];
    }
    throw new Refused("Say kept, dropped or changed.");
  }

  /** every culture: its CHARTER (lines on trial and kept), THE TABLE (proposed, parked), and what waits on the user */
  view(): { cultures: { id: string; name: string; charter: LineView[]; table: LineView[]; waiting: LineView[] }[] } {
    this.settle();
    const all = this.items().map((i) => this.lineOf(i));
    return { cultures: cultures().map((c) => ({ id: c.id, name: c.name,
      charter: all.filter((l) => l.culture === c.id && (l.state === "trial" || l.state === "kept")),
      table: all.filter((l) => l.culture === c.id && (l.state === "proposed" || l.state === "parked")),
      waiting: all.filter((l) => l.culture === c.id && l.state === "decided") })) };
  }
  /** 6.3: a culture's CHARTER by its parts: the lines on trial and kept, and of the dials only the latest decided for each */
  charter(culture: unknown): Charter {
    const id = cultureOf(culture), name = cultures().find((c) => c.id === id)!.name;
    this.settle();
    const lines = this.items().map((i) => this.lineOf(i)).filter((l) => l.culture === id && (l.state === "trial" || l.state === "kept"))
      .sort((a, b) => (a.decided ?? a.at).localeCompare(b.decided ?? b.at));
    const dials = new Map<string, LineView>();
    for (const l of lines) if (l.kind === "dial" && l.dial) dials.set(l.dial, l);   // the later decision wins
    const of = (k: LineKind) => lines.filter((l) => l.kind === k);
    return { id, name, dials: [...dials.values()], norms: of("norm"), rituals: of("ritual"), tools: of("tool"), words: of("word") };
  }
  /** 6.3: the dials a Field holds, dial -> value, for THE DIALS to read */
  held(culture: unknown): Record<string, string> {
    return Object.fromEntries(this.charter(culture).dials.map((l) => [l.dial!, l.value ?? ""]));
  }
  /** how many decisions wait on the user */
  waiting(): number { this.settle(); return this.items().filter((i) => i.state === "decided").length; }
  /** the tools the cultures want (passed TOOL lines), for the ticket's way: a ticket each, filed by the ops lane */
  tools(): LineView[] { this.settle(); return this.items().map((i) => this.lineOf(i)).filter((l) => l.kind === "tool" && (l.state === "trial" || l.state === "kept")); }
  /** 6.8: a TOOL line's ticket, once the ops lane has filed it (DAEMONS tools/commons.py tools --file); once only */
  filed(by: string, id: unknown, ticket: unknown) {
    const it = this.one(id), v = this.lineOf(it), t = str(ticket).trim();
    if (v.kind !== "tool" || !(v.state === "trial" || v.state === "kept")) throw new Refused("Only a TOOL line that passed is filed as a ticket.", 409);
    if (!/^[A-Z]-\d{1,6}$/.test(t)) throw new Refused("A ticket is its id, like T-900.");
    if (v.ticket) throw new Refused(`It was filed already, as ${v.ticket}.`, 409);
    this.p.set(it.id, "ticket", t, { actor: by });
  }

  /** THE LINEAGE, public: every line, where it came from and what became of it; never who said what, never the objections */
  lineage() {
    this.settle();
    return { cultures: cultures().map((c) => ({ id: c.id, name: c.name })),
             lines: this.items().map((i) => this.lineOf(i)).map((l) => ({ id: l.id, culture: l.culture, kind: l.kind, line: l.line, from: l.from, state: l.state,
                                                                       at: l.at.slice(0, 10), trial: l.trial, parent: l.parent })) };
  }
}

// ---- 6.5 THE TALK: each member's hand, from its nature and its mood now (no model; a model only fills words) -----------

export type Hand = { lane: string; say: "consent" | "concern" | "object"; why: string };
/** a mind as the site last read it from the hub (social_clock's lastMinds): OCEAN, and the eight moods, each -10..10 */
export type HandMind = { nature: { O: number; C: number; E: number; A: number; N: number }; mood: Record<string, number> };
/** one member's hand on one line (DRAFT weights): openness, extraversion, engagement and excitement lean toward trying it;
 *  conscientiousness (on a line that changes how the work is done), neuroticism, fear and anger lean against; agreeableness
 *  softens. A CONCERN is said and does not block; an OBJECTION would stand at THE CALL unless it is answered. */
export function hand(lane: string, m: HandMind, l: { kind: string }): Hand {
  const n = m.nature, mo = (a: string) => m.mood[a] ?? 0, work = l.kind === "dial" || l.kind === "ritual" || l.kind === "norm";
  const toward = 0.5 * n.O + 0.2 * n.E + 0.2 * mo("engagement") + 0.3 * mo("excitement");
  const parts = { careful: work ? 0.3 * n.C : 0, wary: 0.3 * n.N, uneasy: 0.4 * mo("afraid") + 0.3 * mo("mad") };
  const net = toward - parts.careful - parts.wary - parts.uneasy + 0.3 * n.A;
  const say = net >= -3 ? "consent" : net >= -6 ? "concern" : "object";
  const top = (Object.entries(parts) as [keyof typeof parts, number][]).sort((a, b) => b[1] - a[1])[0];
  const why = say === "consent" ? (toward >= 3 ? "open to trying it" : "can live with it for a Revolution")
    : { careful: "careful about how the work is done", wary: "wary of change, by nature", uneasy: "uneasy today" }[top[0]];
  return { lane, say, why };
}

export type Charter = { id: string; name: string; dials: LineView[]; norms: LineView[]; rituals: LineView[]; tools: LineView[]; words: LineView[] };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** 6.3: a charter as the page DRIVE's THE COMMONS folder holds: each part, and where each line came from. `dialName` names a dial. */
export function charterPage(ch: Charter, dialName: (id: string) => string = (id) => id): string {
  const whence = (l: LineView) => `${l.from === "spread" ? "spread from another Field" : `from ${esc(l.from)}`}, proposed by ${esc(l.by)}` +
    (l.decided ? `, decided ${esc(l.decided.slice(0, 10))}` : "") + (l.state === "trial" ? `, on TRIAL since ${esc(l.trial ?? "")}` : ", KEPT") + ` (${esc(l.id)})`;
  const part = (title: string, rows: LineView[], words: (l: LineView) => string) => `<h2>${title}</h2>` + (rows.length
    ? `<ul>${rows.map((l) => `<li>${words(l)}<small>${whence(l)}</small></li>`).join("")}</ul>` : `<p class="none">Nothing yet.</p>`);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(ch.name)} CHARTER</title><meta name="robots" content="noindex">
<style>body{background:#eef1ec;font:16px/1.5 system-ui,sans-serif;color:#1d2a22;margin:0;padding:24px}main{max-width:680px;margin:auto;background:#fff;border:1px solid #cfd8d0;border-radius:9px;padding:24px}.k{letter-spacing:.2em;font-size:12px;margin:0}h1{margin:.2em 0 .4em}h2{font-size:15px;letter-spacing:.12em;margin:1.4em 0 .3em}li{margin:.4em 0}small{display:block;color:#5b6b60}.none{color:#5b6b60}</style></head>
<body><main><p class="k">THE COMMONS</p><h1>${esc(ch.name)} CHARTER</h1>
<p>Drawn from its lines as they stand now: what is on TRIAL for a Revolution, and what was KEPT.</p>
${part("DIALS", ch.dials, (l) => `<b>${esc(dialName(l.dial ?? ""))}</b>: ${esc(l.value ?? "")}. ${esc(l.line)}`)}
${part("SPOKEN NORMS", ch.norms, (l) => esc(l.line))}
${part("RITUALS", ch.rituals, (l) => esc(l.line))}
${part("TOOLS", ch.tools, (l) => esc(l.line) + (l.ticket ? ` (${esc(l.ticket)})` : ""))}
${part("WORDS", ch.words, (l) => esc(l.line))}
</main></body></html>`;
}

/** who is asking: the user (an admin) rules; a lane's daemon or the admin runs THE CALL and THE LOOK BACK (the Cadence
 *  Conductor, at Fine-Tuning); anyone signed in reads and proposes */
export type Asker = { actor: string; admin: boolean; lane: string | null };

/** /api/commons: GET the cultures; POST { do: propose | call | rule | look-back } */
/** 6.5: who sits at a culture's COMMONS: a Field's lanes; MANIFOLD's, every lane */
export const membersOf = (culture: string): string[] =>
  culture === "manifold" ? fieldsNow().flatMap((f) => [...f.lanes]) : [...(fieldsNow().find((f) => f.id === culture)?.lanes ?? [])];

/** 6.5: THE TABLE's lines with each member's hand, for the minds the site has read (a member not read yet raises none) */
export function withHands(v: ReturnType<Commons["view"]>, minds: Map<string, HandMind> | null) {
  if (!minds) return v;
  return { cultures: v.cultures.map((c) => ({ ...c, table: c.table.map((l) => ({ ...l,
    hands: membersOf(c.id).flatMap((lane) => { const m = minds.get(lane); return m ? [hand(lane, m, l)] : []; }) })) })) };
}

export function commonsAnswer(c: Commons, a: Asker, method: string, body: Record<string, any>, minds: (() => Map<string, HandMind>) | null = null): object {
  if (method === "GET") return { ...withHands(c.view(), minds?.() ?? null), waiting: a.admin ? c.waiting() : null, admin: a.admin };
  if (method !== "POST") throw new Refused("GET or POST.", 405);
  const runs = a.admin || !!a.lane;
  switch (body.do) {
    case "propose": return { line: c.propose(a.actor, { ...body, from: a.lane ? body.from ?? "daemon" : "person" }) };
    case "call":
      if (!runs) throw new Refused("THE CALL is the ceremony's: a channel's daemon or the user.", 403);
      c.call(a.actor, body.id, body.passed === true, body.objections); break;
    case "rule":
      if (!a.admin) throw new Refused("Only the user rules on a decision.", 403);
      c.rule(a.actor, body.id, body.to); break;
    case "tools":   // 6.8: the passed TOOL lines not filed yet, for the ops lane
      if (!runs) throw new Refused("A channel's daemon or the user files the tools.", 403);
      return { tools: c.tools().filter((l) => !l.ticket) };
    case "filed":
      if (!runs) throw new Refused("A channel's daemon or the user files the tools.", 403);
      c.filed(a.actor, body.id, body.ticket); return { tools: c.tools().filter((l) => !l.ticket) };
    case "look-back":
      if (!runs) throw new Refused("THE LOOK BACK is the ceremony's: a channel's daemon or the user.", 403);
      return { spread: c.lookBack(a.actor, body.id, body.to, body.changed), ...c.view() };
    default: throw new Refused("Do one of: propose, call, rule, look-back, tools, filed.");
  }
  return c.view();
}
