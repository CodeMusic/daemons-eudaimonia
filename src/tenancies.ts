// E-35: TYPES and TENANCIES on EUDAIMONIA (the user, 2026-11-30, by multiple choice; companion docs/PROJECTS.md 14).
// The first layer is the type of management, not a list of projects. A signed-in person or agent makes a TYPE -- names
// what its item is called, picks its states from the ones already in use or writes new ones, names its levels, sets
// its run mode (all human, hybrid, all AI) and the parts it switches on -- then a TENANCY from it, a tree of spaces whose
// words and run mode are inherited down and may be changed at any level. The engine does the work (daemons-praxis
// tenancy.ts); this is the site's door to it. Types are kept as items of one TYPES space, so each has its history and
// goes to the always-on replica like any space of the site's own. Every word here is DRAFT.
import { px, type Form, type Praxis, type Space } from "./praxis.ts";
import { Refused } from "./accounts.ts";
import { MIRRORED_PREFIXES } from "./spaces.ts";
import { STAGE_PREFIX } from "./theoria.ts";

export const SHELF_PREFIX = "TYPE";
const TITLE_MOST = 120, TYPES_MOST = 20;

export type TypeView = { name: string; starter: boolean; form: Form; maker: string | null };
export type LevelView = {
  id: string; prefix: string; title: string; type: string; level: number; levelName: string; mode: string; maker: string; components: string[];
  own: { words?: unknown; mode?: string } | null;
  kinds: { name: string; title: string; prefix: string | null; states: { name: string; title: string; phase: string }[] }[];
  levels: string[]; items: number; children: LevelView[];
};

/** an engine's refusal, said to the page as a refusal */
function plainly<T>(fn: () => T): T {
  try { return fn(); } catch (e) { throw e instanceof Refused ? e : new Refused((e as Error).message); }
}

export class Tenancies {
  readonly px: Praxis;
  private readonly changed: () => void;
  constructor(p: Praxis, o: { changed?: () => void } = {}) { this.px = p; this.changed = o.changed ?? (() => {}); }

  /** the space the types are kept in, made the first time it is asked for */
  shelf(actor = "eudaimonia"): string {
    const had = this.px.spaces().find((s) => s.prefix === SHELF_PREFIX && s.form?.name === px.TYPES.name && !s.archived);
    if (had) return had.id;
    const id = this.px.makeSpace({ title: "Types", prefix: SHELF_PREFIX, form: px.TYPES, reach: "home", actor });
    this.changed();
    return id;
  }

  /** every type: the ones kept here, then each starter not yet kept under its name */
  types(): TypeView[] {
    const makers = this.makers();
    const kept = px.types(this.px, this.shelf()).map((form) => ({ name: form.tenancy!.type, starter: false, form, maker: makers.get(form.tenancy!.type.trim()) ?? null }));
    const names = new Set(kept.map((t) => t.name));
    return [...kept, ...px.STARTER_TYPES.filter((f) => !names.has(f.tenancy!.type)).map((form) => ({ name: form.tenancy!.type, starter: true, form, maker: null }))];
  }
  /** E-80: who first kept the type of each name */
  private makers(): Map<string, string> {
    const out = new Map<string, string>();
    for (const it of this.px.items(this.shelf(), { kind: "type" })) {
      try { const n = String(JSON.parse(String(it.fields.form)).tenancy.type).trim(); if (!out.has(n)) out.set(n, it.maker); } catch { /* not a type */ }
    }
    return out;
  }

  /** every state any type or tenancy uses, to pick a new type's states from */
  states(types = this.types()) {
    const forms = [...types.map((t) => t.form), ...this.spaces().map((s) => s.form!)];
    return px.statesInUse(forms);
  }

  /** a type kept (made, or rewritten under its name) */
  saveType(actor: string, form: unknown, any = false): TypeView {
    if (typeof form !== "object" || form === null) throw new Refused("Send {form}: the type, as a form.");
    const f = this.clean(form as Form, any);
    const problems = px.checkType(f);
    if (problems.length) throw new Refused(`The type: ${problems.join("; ")}.`);
    if (f.tenancy!.type.trim().length > TITLE_MOST) throw new Refused(`A type's name is at most ${TITLE_MOST} characters.`);
    // E-80: a type is its maker's to rewrite, and a starter, everyone's, the house's
    const name = f.tenancy!.type.trim(), makers = this.makers(), maker = makers.get(name);
    if (!any && (maker ? maker !== actor : px.STARTER_TYPES.some((x) => x.tenancy!.type === name)))
      throw new Refused(`${name} isn't yours to change. Give yours another name.`, 403);
    if (!any && !maker && [...makers.values()].filter((m) => m === actor).length >= TYPES_MOST) throw new Refused(`You have ${TYPES_MOST} types already.`, 409);
    plainly(() => px.saveType(this.px, this.shelf(actor), f, { actor }));
    this.changed();
    return { name: f.tenancy!.type, starter: false, form: f, maker: maker ?? actor };
  }

  /** E-80: only what a type is made of, whatever was sent: its form's own name can stand for no other (WORK, the lanes' memory),
   *  and a kind's numbers, unless the house says, are its space's */
  private clean(v: Form, any: boolean): Form {
    const str = (x: unknown) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, TITLE_MOST) : "");
    const obj = (x: unknown) => Object.entries(x && typeof x === "object" && !Array.isArray(x) ? x as Record<string, any> : {}).slice(0, 40);
    const list = (x: unknown) => (Array.isArray(x) ? x.slice(0, 40) : []);
    const t = v.tenancy as unknown as Record<string, unknown> | undefined;
    const name = str(t?.type);
    return {
      name: `type-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50)}`, version: v.version,
      kinds: Object.fromEntries(obj(v.kinds).map(([k, d]) => [k, {
        title: str(d?.title), ...(d?.points === undefined ? {} : { points: d.points }), ...(any && str(d?.prefix) ? { prefix: str(d.prefix) } : {}),
        states: list(d?.states).map((s) => ({ name: str(s?.name), phase: s?.phase, title: str(s?.title) || str(s?.name) })),
        ...(d?.fields ? { fields: Object.fromEntries(obj(d.fields).map(([n, f]) => [n, { type: f?.type, title: str(f?.title) || n,
          ...(Array.isArray(f?.choices) ? { choices: list(f.choices).map(str) } : {}) }])) } : {}),
      }])),
      ...(t ? { tenancy: { type: name, levels: list(t.levels).map(str), mode: t.mode, components: list(t.components) } } : {}),
    } as Form;
  }

  /** every space of every tenancy */
  private spaces(): (Space & { form: Form })[] {
    return this.px.spaces().filter((s): s is Space & { form: Form } => !s.archived && !!s.form?.tenancy);
  }

  /** the tenancies, each as its tree of levels */
  list(): LevelView[] {
    const all = this.spaces();
    const count = new Map<string, number>();
    for (const s of all) count.set(s.id, this.px.items(s.id, { archived: false }).length);
    const view = (s: Space & { form: Form }, level: number): LevelView => {
      const t = s.form.tenancy!;
      return {
        id: s.id, prefix: s.prefix, title: s.title, type: t.type, level, levelName: t.levels[level] ?? "", mode: t.mode, maker: s.maker,
        components: t.components, own: t.own ?? null, levels: t.levels,
        kinds: Object.entries(s.form.kinds).map(([name, k]) => ({ name, title: k.title, prefix: k.prefix ?? null,
          states: k.states.map((x) => ({ name: x.name, title: x.title ?? x.name, phase: x.phase })) })),
        items: count.get(s.id) ?? 0,
        children: all.filter((c) => c.parent === s.id).sort((a, b) => a.made.localeCompare(b.made)).map((c) => view(c, level + 1)),
      };
    };
    return px.tenancies(this.px).sort((a, b) => a.made.localeCompare(b.made)).map((s) => view(s as Space & { form: Form }, 0));
  }

  /** every space id this keeps, for the always-on replica: the types and every tenancy */
  ids(): string[] {
    const shelf = this.px.spaces().find((s) => s.prefix === SHELF_PREFIX && s.form?.name === px.TYPES.name);
    return [...(shelf ? [shelf.id] : []), ...this.spaces().map((s) => s.id)];
  }

  private prefix(p: unknown, title: string): string {
    const prefix = (typeof p === "string" && p.trim() ? p : title).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
    if (!/^[A-Z][A-Z0-9]{0,9}$/.test(prefix)) throw new Refused("A prefix is a capital letter and up to nine more letters or digits.");
    if (MIRRORED_PREFIXES.has(prefix) || prefix === SHELF_PREFIX || prefix === STAGE_PREFIX || this.px.spaces().some((s) => s.prefix === prefix))
      throw new Refused(`${prefix}- is taken already.`);
    return prefix;
  }

  private title(t: unknown): string {
    const title = typeof t === "string" ? t.replace(/\s+/g, " ").trim() : "";
    if (!title) throw new Refused("A space needs a title.");
    if (title.length > TITLE_MOST) throw new Refused(`A title is at most ${TITLE_MOST} characters.`);
    return title;
  }

  private mine(id: string, actor: string, any: boolean) {
    const s = this.px.space(id);
    if (!s || s.archived || !s.form?.tenancy) throw new Refused("No such tenancy here.", 404);
    if (!any && s.maker !== actor) throw new Refused(`${s.title} isn't yours: only its maker or an admin changes it.`, 403);
    return s;
  }

  /** a tenancy made from a type, by the type's name */
  make(actor: string, body: { type?: unknown; title?: unknown; prefix?: unknown }): LevelView {
    const t = this.types().find((x) => x.name === body.type);
    if (!t) throw new Refused(`No type ${String(body.type)} here.`);
    const title = this.title(body.title);
    const id = plainly(() => px.makeTenancy(this.px, t.form, { title, prefix: this.prefix(body.prefix, title), reach: "home", actor }));
    this.changed();
    return this.list().find((v) => v.id === id)!;
  }

  /** a level under a space of a tenancy */
  addLevel(actor: string, parent: string, body: { title?: unknown; prefix?: unknown }, any = false): LevelView {
    this.mine(parent, actor, any);
    const title = this.title(body.title);
    const id = plainly(() => px.makeLevel(this.px, parent, { title, prefix: this.prefix(body.prefix, title), actor }));
    this.changed();
    return this.find(id)!;
  }

  /** a level's own words and run mode, carried down to every level under it */
  reword(actor: string, space: string, body: { words?: unknown; mode?: unknown }, any = false): LevelView {
    this.mine(space, actor, any);
    // E-80: its words are carried down, so never over a level someone else made
    const others = (id: string): boolean => this.spaces().some((s) => s.parent === id && (s.maker !== actor || others(s.id)));
    if (!any && others(space)) throw new Refused("Someone else made a level under it, so only an admin changes its words.", 403);
    const own: Record<string, unknown> = {};
    if (body.words !== undefined && body.words !== null) own.words = body.words;
    if (body.mode !== undefined && body.mode !== null && body.mode !== "") own.mode = body.mode;
    plainly(() => px.reword(this.px, space, own, { actor }));
    this.changed();
    return this.find(space)!;
  }

  private find(id: string): LevelView | null {
    const walk = (vs: LevelView[]): LevelView | null => {
      for (const v of vs) { if (v.id === id) return v; const c = walk(v.children); if (c) return c; }
      return null;
    };
    return walk(this.list());
  }
}
