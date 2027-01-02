// E-42: DRAFTED BY DESCRIPTION (the user, 2026-11-30, by multiple choice; the design "EUDAIMONIA: types, run modes and
// agents", ideas 2 and 10). A sentence ("I want to track my garden") becomes a draft TYPE, and a role becomes a draft
// AGENT: a free daemon chosen to fit, a voice, its walls and its mind. Neither exists until a person takes it: a type
// through the builder's own save (POST /api/types), an agent through an admin's yes here, which makes its account and
// keeps its hire card. The model only suggests words; the daemon, the walls and the checks are code's. Every word DRAFT.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { px, type Form } from "./praxis.ts";
import { Refused, type Account, type Accounts } from "./accounts.ts";
import type { Avatars } from "./avatars.ts";
import { OUTWARD } from "./run_modes.ts";

/** the house model, asked once: a system message and a user's, its words back */
export type Think = (system: string, user: string, tokens: number) => Promise<string>;

export const SAID_MOST = 300, KINDS_MOST = 4, STATES_MOST = 8, FIELDS_MOST = 8, DRAFT_TOKENS = 8_000, HIRES_MOST = 200;
/** the role's seat as the design names them; a role of the person's own words is kept as written */
export const ROLES = ["REASON", "INSTINCT", "THE THIRD", "TUTOR", "REVIEWER", "WORKER"] as const;
/** until SETTINGS > MIND (E-37) gives each agent its own, every hire thinks with the site's */
export const SITE_MIND = "the site's own";

export type TypeDraft = { form: Form; guesses: string[] };
export type AgentDraft = {
  name: string; role: string; does: string;
  daemon: { id: number; name: string; types: string[] }; why: string;
  voice: string; walls: { tenancies: string[]; always: string[] }; mind: string; guesses: string[];
};
export type Hire = { account: string; name: string; role: string; does: string; daemon: number; voice: string;
                     walls: { tenancies: string[]; always: string[] }; mind: string; by: string; at: string };

const words = (v: unknown, most = 80) => (typeof v === "string" ? v.replace(/[\p{Cc}<>]/gu, " ").replace(/\s+/g, " ").trim().slice(0, most) : "");
const key = (v: unknown) => words(v, 40).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const list = (v: unknown, most: number) => (Array.isArray(v) ? v.slice(0, most) : []);

/** the model's JSON, wherever it put it */
export function jsonIn(text: string): Record<string, unknown> | null {
  const m = /\{[\s\S]*\}/.exec(text.replace(/^```(json)?|```$/gm, ""));
  try { return m ? (JSON.parse(m[0]) as Record<string, unknown>) : null; } catch { return null; }
}

/** what a person asked for, checked before the model is asked */
export function said(v: unknown, what: string): string {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  if (s.length < 3) throw new Refused(`Say in a sentence what ${what}.`);
  if (s.length > SAID_MOST || /[<>\p{Cc}]/u.test(s)) throw new Refused(`Say it in plain words, ${SAID_MOST} letters at most.`);
  return s;
}

// ---- a type from a sentence -----------------------------------------------------------------------------------------

const TYPE_SYSTEM = [
  "You draft a TYPE of management for a project and life management site, from one sentence. A type names what its items are called,",
  "the states an item moves through, the levels of spaces items are kept in, and who runs it. Answer with JSON only, in this shape:",
  '{"type": "Garden Management", "levels": ["Garden", "Bed", "Season"], "mode": "human|hybrid|ai",',
  ' "components": ["board", "calendar", "points", "breath", "parallax", "reviews"],',
  ' "kinds": [{"title": "Plant", "states": [{"title": "Planned", "phase": "open"}], "fields": [{"title": "Sown on", "type": "date"}]}]}',
  `Phases are open, doing, done and aside, and never failed: every kind has at least one state in open and one in done. At most ${KINDS_MOST} kinds,`,
  `${STATES_MOST} states and ${FIELDS_MOST} fields each, 1 to ${px.LEVELS_MOST} levels. Field types: ${px.FIELD_TYPES.filter((t) => !["item", "blob", "virtue", "centre", "feeling"].includes(t)).join(", ")}.`,
  "Use the person's own words where they gave any. Mode: human unless the sentence says agents or automation should do the work.",
  "Short plain titles, no emoji.",
].join(" ");

const PLAIN_FIELDS = new Set(["text", "long", "number", "date", "duration", "rating", "choice"]);

/** the model's words made into a form the engine accepts; each guess it had to make is said */
export function typeFrom(v: Record<string, unknown> | null, sentence: string, inUse: { title: string; phase: string }[] = []): TypeDraft {
  const guesses: string[] = [];
  const name = words(v?.type, 60) || `${sentence.replace(/^(i want to |i'd like to |help me )/i, "").split(/\s+/).slice(0, 3).join(" ")} Management`;
  if (!words(v?.type)) guesses.push("Its name was made from your sentence.");
  let levels = list(v?.levels, px.LEVELS_MOST).map((l) => words(l, 40)).filter(Boolean);
  if (!levels.length) { levels = ["Space", "Project"]; guesses.push("Its levels are the plain ones: Space, Project."); }
  const mode = (px.RUN_MODES as readonly string[]).includes(String(v?.mode)) ? String(v!.mode) : "human";
  if (mode !== v?.mode) guesses.push("It is run by people, all human: change it if agents should carry the work.");
  const components = [...new Set(list(v?.components, 10).map(String).filter((c) => (px.COMPONENTS as readonly string[]).includes(c)))];
  const kinds: Form["kinds"] = {};
  for (const k of list(v?.kinds, KINDS_MOST) as Record<string, unknown>[]) {
    const title = words(k?.title, 40), name = key(title);
    if (!name || kinds[name]) continue;
    const seen = new Set<string>();
    const states = list(k?.states, STATES_MOST).flatMap((s: any) => {
      const t = words(s?.title ?? s?.name, 40), n = key(t), phase = (px.PHASES as readonly string[]).includes(s?.phase) ? s.phase : null;
      if (!n || !phase || seen.has(n)) return [];
      seen.add(n); return [{ name: n, phase, title: t }];
    });
    for (const [phase, plain] of [["open", "Not started"], ["done", "Done"]] as const)
      if (!states.some((s) => s.phase === phase)) {
        const t = inUse.find((s) => s.phase === phase)?.title ?? plain;
        states.push({ name: key(t) || phase, phase, title: t });
        guesses.push(`${title} had no state that is ${phase === "open" ? "not started" : "finished"}: ${t} was added.`);
      }
    const fields = Object.fromEntries(list(k?.fields, FIELDS_MOST).flatMap((f: any) => {
      const t = words(f?.title ?? f?.name, 40), n = key(t).replace(/-/g, "_");
      if (!n) return [];
      const type = PLAIN_FIELDS.has(f?.type) ? f.type : "text";
      const choices = type === "choice" ? list(f?.choices, 12).map((c) => words(c, 30)).filter(Boolean) : [];
      return type === "choice" && !choices.length ? [[n, { type: "text", title: t }]] : [[n, { type, title: t, ...(choices.length ? { choices } : {}) }]];
    }));
    kinds[name] = { title, states, ...(Object.keys(fields).length ? { fields } : {}) };
  }
  if (!Object.keys(kinds).length) {
    kinds.item = { title: "Item", states: [{ name: "open", phase: "open", title: "Not started" }, { name: "doing", phase: "doing", title: "Under way" },
                                           { name: "done", phase: "done", title: "Done" }, { name: "aside", phase: "aside", title: "Set aside" }] };
    guesses.push("No kind of item could be read from the answer: it has one, Item, to rename.");
  }
  const form = { name: `type-${key(name).slice(0, 50)}`, version: 1, kinds, tenancy: { type: name, levels, mode, components } } as Form;
  const problems = px.checkType(form);
  if (problems.length) throw new Refused(`The draft would not make a type (${problems.join("; ")}). Try saying it another way.`, 422);
  return { form, guesses };
}

export async function draftType(sentence: unknown, think: Think, inUse: { title: string; phase: string }[] = []): Promise<TypeDraft> {
  const s = said(sentence, "you want to keep track of");
  const have = inUse.length ? `\nStates already used on this site, to reuse where they fit: ${inUse.slice(0, 40).map((x) => `${x.title} (${x.phase})`).join(", ")}.` : "";
  return typeFrom(jsonIn(await think(TYPE_SYSTEM, `The sentence: ${s}${have}`, DRAFT_TOKENS)), s, inUse);
}

// ---- an agent from a role -------------------------------------------------------------------------------------------

const agentSystem = (types: string[], tenancies: string[]) => [
  "You draft an AI AGENT for a project and life management site, from a description of its role. Answer with JSON only:",
  '{"name": "GARDENER", "role": "WORKER", "does": "one sentence: what it carries", "types": ["the daemon types that fit, best first"],',
  ' "why": "one sentence: why those types fit the role", "tenancies": ["the tenancies it works in"]}',
  `role is one of ${ROLES.join(", ")}, or a short role of your own. name: one or two words, capitals, not a person's name.`,
  `types from: ${types.join(", ")}. tenancies from: ${tenancies.length ? tenancies.join(", ") : "none yet; answer []"}.`,
].join(" ");

/** the first daemon nobody holds, of the types that fit, in the order they fit: code's choice, never the model's */
export function freeDaemon(avatars: Avatars, taken: Map<number, string>, fit: string[], skip = new Set<number>()) {
  const order = [...new Set([...fit.map((t) => t.toUpperCase()), ...avatars.groups.map((g) => g.type.toUpperCase())])];
  for (const t of order) {
    const d = avatars.groups.find((g) => g.type.toUpperCase() === t)?.daemons.find((x) => !taken.has(x.id) && !skip.has(x.id));
    if (d) return { id: d.id, name: d.name, types: d.types, fitted: fit.map((x) => x.toUpperCase()).includes(t) };
  }
  return null;
}

export function agentFrom(v: Record<string, unknown> | null, role: string, o: { avatars: Avatars; taken: Map<number, string>; names: (n: string) => boolean;
                                                                             tenancies: { title: string; prefix: string }[]; skip?: Set<number> }): AgentDraft {
  const guesses: string[] = [];
  // an account's name: 2 to 32 of a-z, 0-9, dots, dashes, underscores (accounts.ts)
  const handle = (x: string) => x.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[^a-z0-9]+|-+$/g, "").slice(0, 28);
  let name = handle(words(v?.name, 40));
  if (name.length < 2) { name = handle(role.split(/\s+/).slice(0, 2).join(" ")) || "new-agent"; guesses.push("Its name was made from the role."); }
  for (let n = 2, base = name; o.names(name); n++) { name = `${base}-${n}`; if (n === 2) guesses.push(`${base} is taken: it is ${name} for now.`); }
  const seat = words(v?.role, 30).toUpperCase() || "WORKER";
  const fit = list(v?.types, 4).map((t) => words(t, 20)).filter(Boolean);
  const d = freeDaemon(o.avatars, o.taken, fit, o.skip);
  if (!d) throw new Refused("Every daemon is held already: let an agent go first.", 409);
  if (!d.fitted) guesses.push(fit.length ? `No ${fit.join(" or ")} daemon is free: ${d.name} is the first free one.` : `${d.name} is the first free daemon.`);
  const wanted = list(v?.tenancies, 10).map((t) => words(t, 80).toLowerCase());
  const walls = o.tenancies.filter((t) => wanted.includes(t.title.toLowerCase()) || wanted.includes(t.prefix.toLowerCase())).map((t) => t.prefix);
  if (!walls.length) guesses.push("It works in no tenancy yet: add the ones it may act in.");
  return {
    name, role: seat, does: words(v?.does, 200) || role, daemon: { id: d.id, name: d.name, types: d.types },
    why: d.fitted ? words(v?.why, 200) : "", voice: voiceOf(d.name),
    walls: { tenancies: walls, always: Object.values(OUTWARD) }, mind: SITE_MIND, guesses,
  };
}

export async function draftAgent(role0: unknown, think: Think, o: Parameters<typeof agentFrom>[2]): Promise<AgentDraft> {
  const role = said(role0, "the agent is for");
  const types = o.avatars.groups.map((g) => g.type);
  return agentFrom(jsonIn(await think(agentSystem(types, o.tenancies.map((t) => t.title)), `The role: ${role}`, DRAFT_TOKENS)), role, o);
}

/** the daemon's own voice at the hub, until T-666's persona library: always read from the daemon, never from a client */
export const voiceOf = (daemon: string) => `${daemon}'s own, as the hub speaks for its kind`;

// ---- the hire, once an admin takes the draft ------------------------------------------------------------------------

export class Hires {
  private readonly file: string | null; private readonly now: () => Date;
  private kept: Hire[] = [];
  constructor(file: string | null, now: () => Date = () => new Date()) {
    this.file = file; this.now = now;
    if (file && existsSync(file)) try { this.kept = JSON.parse(readFileSync(file, "utf8")); } catch { this.kept = []; }
  }
  list() { return [...this.kept].reverse(); }
  of(account: string) { return this.kept.find((h) => h.account === account) ?? null; }

  /** the draft as the admin left it, checked again by code: the account is made here, or nothing is */
  async take(by: Account, draft0: unknown, accounts: Accounts, o: { avatars: Avatars; tenancies: { prefix: string }[] }) {
    if (!by.admin || by.kind !== "person") throw new Refused("Only an admin hires an agent.", 403);
    const d = (draft0 && typeof draft0 === "object" ? draft0 : {}) as Partial<AgentDraft>;
    const id = Number(d.daemon?.id);
    if (!o.avatars.has(id)) throw new Refused("Pick a daemon for it first.");
    const prefixes = new Set(o.tenancies.map((t) => t.prefix));
    const walls = { tenancies: [...new Set(list(d.walls?.tenancies, 20).map(String).filter((p) => prefixes.has(p)))], always: Object.values(OUTWARD) };
    const role = words(d.role, 30).toUpperCase(), does = words(d.does, 200);
    if (!role || !does) throw new Refused("Say its role and what it carries.");
    if (this.kept.length >= HIRES_MOST) throw new Refused(`${HIRES_MOST} agents have been hired here already.`, 409);
    const made = await accounts.make(by, String(d.name ?? ""), "agent", false, id);   // refuses a held daemon or a taken name
    const h: Hire = { account: made.account.id, name: made.account.name, role, does, daemon: id, voice: voiceOf(o.avatars.daemon(id)!.name),
                      walls, mind: SITE_MIND, by: by.id, at: this.now().toISOString() };
    this.kept = [...this.kept, h]; this.keep();
    return { hire: h, account: made.account, secret: made.secret };
  }
  private keep() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    writeFileSync(this.file + ".new", JSON.stringify(this.kept), { mode: 0o600 }); renameSync(this.file + ".new", this.file);
  }
}
