// E-129: FRM REFINEMENT -- before each cycle the ops lane proposes what goes into it and into the Revolution (DAEMONS'
// tools/refinement.py propose, FRM/<cycle folder>/refinement.json), and an admin picks here, ticket by ticket. A ticket
// nobody touched keeps the proposal. On the cycle's Monday `refinement.py apply` reads the picks as the ops lane, puts them
// into PRAXIS and says so; from then on they are shut. The proposals are read when asked for; only the picks are kept here.
// E-130: one REFINEMENT for each band. A proposal says the bands it was made for and their lanes, as the org stood then;
// each is picked and finished on its own, and the cycle is done when they all are. One made before that is one whole.
// Every word DRAFT.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Refused } from "./accounts.ts";
import { LANES } from "./redmine.ts";

export const PLACES = ["cycle", "revolution", "later"] as const;
export type Place = (typeof PLACES)[number];
export type Pick = { place: Place; lane: string | null; at: string };
type Proposed = { id: string; title: string; lane: string | null; place: Place; [k: string]: unknown };
/** a band, as its proposal was made for it */
export type ProposedBand = { id: string; name: string; lanes: string[] };
export type Proposal = { bands?: ProposedBand[]; cycle: string; long: string; dates: string; start: string; deadline: string; tickets: Proposed[]; [k: string]: unknown };
type Kept = { picks: Record<string, Pick>; done: boolean; /** E-130: the bands finished, by id */ bands?: string[]; at: string | null; applied: string | null };

const FOLDER = /^(R\d+(?:C\d+[FH]|L)) /, CYCLE = /^R\d{1,3}(?:C\d{1,2}[FH]|L)$/;
/** a cycle's proposal, by its name now or the one it had until T-879 */
export const proposalIn = (dir: string) => ["refinement.json", "grooming.json"].map((f) => join(dir, f)).find((f) => existsSync(f)) ?? null;

export class Refinement {
  private readonly root: string;
  private readonly file: string | null;
  private readonly now: () => number;
  private kept: Record<string, Kept> = {};
  /** the picks are there and can't be read: shut, so no pick is written over them */
  private broken = false;
  /** `root` is DAEMONS' folder; `file` null keeps the picks in memory (the tests) */
  constructor(root: string, file: string | null, now: () => number = Date.now) {
    this.root = root; this.file = file; this.now = now;
    if (file) try { this.kept = JSON.parse(readFileSync(file, "utf8")).cycles ?? {}; } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") this.broken = true; }
  }

  private proposals(): Map<string, string> {
    const frm = join(this.root, "FRM"), out = new Map<string, string>();
    if (existsSync(frm)) for (const d of readdirSync(frm)) { const m = FOLDER.exec(d), f = m && proposalIn(join(frm, d)); if (f) out.set(m![1], f); }
    return out;
  }
  private proposal(cycle: string): Proposal {
    if (this.broken) throw new Refused("The picks kept here can't be read, so nothing is taken until someone looks at them.", 503);
    const f = CYCLE.test(cycle) ? this.proposals().get(cycle) : undefined;
    if (!f) throw new Refused("Nothing is proposed for that cycle.", 404);
    const p = JSON.parse(readFileSync(f, "utf8"));
    if (p?.cycle !== cycle || !Array.isArray(p.tickets)) throw new Refused("That cycle's proposal can't be read.", 503);
    return p;
  }
  private of(cycle: string): Kept { return this.kept[cycle] ?? { picks: {}, done: false, at: null, applied: null }; }

  /** the cycles proposed, newest first, and one of them whole: the one asked for, else the newest */
  view(cycle?: string | null) {
    const cycles = [...this.proposals().keys()].flatMap((c) => {
      try { const p = this.proposal(c); return p.start && p.long ? [{ cycle: c, long: p.long, dates: p.dates, start: p.start }] : []; } catch (e) { if (this.broken) throw e; return []; }
    }).sort((a, b) => b.start.localeCompare(a.start));
    const which = cycle || cycles[0]?.cycle;
    return { cycles, lanes: LANES, proposal: which ? this.proposal(which) : null, ...(which ? this.of(which) : this.of("")) };
  }
  /** E-134: where each ticket goes by the newest proposal and its picks, for THE ALMANAC; null once they are in PRAXIS */
  planned(): { cycle: string; places: Map<string, Place> } | null {
    const v = this.view();
    return !v.proposal || v.applied ? null : { cycle: v.proposal.cycle, places: new Map(v.proposal.tickets.map((t) => [t.id, v.picks[t.id]?.place ?? t.place])) };
  }
  /** the newest cycle's REFINEMENTS, for the CEREMONIES menu: one a band, or the one whole */
  menu(): { name: string; href: string }[] {
    const p = this.view().proposal;
    if (!p) return [];
    return p.bands?.length ? p.bands.map((b) => ({ name: `${b.name.toUpperCase()} REFINEMENT`, href: `/refinement#${b.id}` })) : [{ name: "FRM REFINEMENT", href: "/refinement" }];
  }
  /** what `refinement.py apply --picks` takes */
  picks(cycle: string) {
    this.proposal(cycle);
    const k = this.of(cycle);
    return { cycle, done: k.done, applied: k.applied, picks: Object.fromEntries(Object.entries(k.picks).map(([id, p]) => [id, { place: p.place, ...(p.lane ? { lane: p.lane } : {}) }])) };
  }

  /** a ticket's place and lane; the proposal's own, or a null place, is no pick */
  pick(cycle: string, ticket: unknown, place: unknown, lane: unknown) {
    const { p, k } = this.open(cycle), t = p.tickets.find((x) => x.id === ticket);
    if (!t) throw new Refused("That ticket is not in this proposal.", 404);
    if (place === null) delete k.picks[t.id];
    else {
      if (!(PLACES as readonly unknown[]).includes(place)) throw new Refused("A ticket goes to this cycle, the Revolution or later.");
      const l = lane ?? t.lane;
      if (l !== t.lane && !(LANES as readonly unknown[]).includes(l)) throw new Refused("No such channel.");
      if (place === t.place && l === t.lane) delete k.picks[t.id];
      else k.picks[t.id] = { place: place as Place, lane: l as string | null, at: this.iso() };
    }
    return this.keep(cycle, k);
  }
  /** one lane's tickets, back to the proposal */
  reset(cycle: string, lane: unknown) {
    const { p, k } = this.open(cycle);
    for (const t of p.tickets) if (t.lane === lane) delete k.picks[t.id];
    return this.keep(cycle, k);
  }
  /** a band's picks finished, or open again; the whole cycle's where its proposal has no bands */
  done(cycle: string, done: unknown, band?: unknown) {
    if (typeof done !== "boolean") throw new Refused("done is true or false.");
    const { p, k } = this.open(cycle), ids = (p.bands ?? []).map((b) => b.id);
    if (!ids.length) return this.keep(cycle, { ...k, done });
    if (typeof band !== "string" || !ids.includes(band)) throw new Refused("Say which band is done.");
    const bands = ids.filter((b) => (b === band ? done : k.bands?.includes(b)));
    return this.keep(cycle, { ...k, bands, done: bands.length === ids.length });
  }
  /** the ops lane put them into PRAXIS */
  applied(cycle: string) { return this.keep(cycle, { ...this.open(cycle).k, applied: this.iso() }); }

  private open(cycle: string) {
    const p = this.proposal(cycle), k = structuredClone(this.of(cycle));
    if (k.applied) throw new Refused("These picks have gone into PRAXIS. Move a ticket on its own page now.", 409);
    return { p, k };
  }
  private iso() { return new Date(this.now()).toISOString(); }
  private keep(cycle: string, k: Kept): Kept {
    const next = { ...this.kept, [cycle]: { ...k, at: this.iso() } };
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
      writeFileSync(this.file + ".new", JSON.stringify({ cycles: next }, null, 1), { mode: 0o600 });
      renameSync(this.file + ".new", this.file);
    }
    this.kept = next;
    return next[cycle];
  }
}
