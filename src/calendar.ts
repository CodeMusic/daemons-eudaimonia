// CALENDAR (d-Suite stage 4.4; spec section 4): a VIEW of what the site already keeps -- the working days and hours, the
// ceremonies, who is AWAY or SICK (never why: HR keeps that), paydays, the Revolution's cycles and LATENT -- with a
// person's own events beside them, kept in the workspace's space. A daemon never writes to anyone's calendar; nothing
// here changes the record. Every word DRAFT.
import type { Item, Praxis } from "./praxis.ts";
import { Refused } from "./accounts.ts";
import type { Docs } from "./docs.ts";
import { mayOpen, ONLY_ME, shareOf, type Viewer } from "./share.ts";

export type Event = { day: string; time?: string; kind: "work" | "ceremony" | "away" | "sick" | "payday" | "cycle" | "latent" | "mine";
                      title: string; href?: string; id?: string; by?: string };

// THE FRM's cycles, as DAEMONS' tools/tickets.py counts them (frm_cycles): R1 is three one-week cycles, then six weeks a
// Revolution, two-week cycles, the last of each its Horizon. A LATENT cycle, R<n>L, two weeks (T-850), comes after the
// cycle it was called in; uncalled, after the first Revolution that ends in or after a planned month (March, September;
// the user, 2026-12-15: "Yes, automatically"). Keep these in step with it.
export const FRM_START = "2026-11-30";
const DIVIDED: Record<number, number[]> = { 1: [1, 1, 1], 2: [2, 2, 2] };
export const PLANNED = [2, 8] as const;   // the months a LATENT cycle falls in when none is called sooner (0 = January)
const LATENT_WEEKS = 2;
export type Cycle = { name: string; long: string; start: string; end: string; planned?: boolean };

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (day: string, n: number) => iso(new Date(Date.parse(day + "T00:00:00Z") + n * 86_400_000));
export const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const monthOf = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;

/** the planned LATENT months still standing (year * 12 + month), in order and without end: each call takes off the
 *  first planned month at or after its own (tickets.py frm_planned) */
export function* standing(calls: { at: string }[]): Generator<number> {
  const gone = new Set<number>(), start = monthOf(FRM_START), planned = (m: number) => (PLANNED as readonly number[]).includes(m % 12);
  for (const at of calls.map((c) => c.at.slice(0, 10)).sort()) {
    let m = Math.max(monthOf(at), start);
    while (!planned(m) || gone.has(m)) m++;
    gone.add(m);
  }
  for (let m = start; ; m++) if (planned(m) && !gone.has(m)) yield m;
}

/** the cycles that touch from..to; calls are the LATENT calls (latent.ts) */
export function cycles(from: string, to: string, calls: { at: string }[] = []): Cycle[] {
  const out: Cycle[] = [], days = calls.map((c) => c.at.slice(0, 10)).sort(), due = standing(calls);
  let start = FRM_START, rev = 0, next = due.next().value as number;
  const put = (c: Cycle) => { if (c.end >= from && c.start <= to) out.push(c); start = addDays(c.end, 1); };
  while (start <= to && rev < 500) {
    rev++;
    const weeks = DIVIDED[Math.max(...Object.keys(DIVIDED).map(Number).filter((r) => r <= rev))];
    let had = false;
    weeks.forEach((w, i) => {
      const kind = i === weeks.length - 1 ? "Horizon" : "Forward", begun = start, end = addDays(start, w * 7 - 1);
      put({ name: `R${rev}C${i + 1}${kind[0]}`, long: `Revolution ${rev}, Cycle ${i + 1} (${kind})`, start: begun, end });
      const called = days.some((d) => d >= begun && d <= end);
      const plannedNow = i === weeks.length - 1 && !had && monthOf(end) >= next;
      if (called || plannedNow) {
        put({ name: `R${rev}L`, long: `The LATENT cycle after Revolution ${rev}`, start, end: addDays(start, LATENT_WEEKS * 7 - 1), planned: !called });
        had = true;
        if (plannedNow) next = due.next().value as number;
      }
    });
  }
  return out;
}

export type CalendarIn = {
  from: string; to: string;
  hours?: { days: boolean[]; start: number; end: number } | null;
  ceremonies?: { kind: string; one: string; rows: { when: string; long: string; covers: string; field?: string; href: string }[] }[];
  away?: { lane: string; from: string; to: string; where?: string | null; state: string | null }[];
  sick?: { lane: string; day: string }[];
  latent?: { at: string }[];   // the LATENT calls (latent.ts): each makes the cycle after its own LATENT
  mine?: Event[];
};

/** every event from..to, day by day, in order */
export function calendar(i: CalendarIn): Event[] {
  const out: Event[] = [];
  for (let d = i.from; d <= i.to; d = addDays(d, 1)) {
    if (i.hours?.days[new Date(d + "T00:00:00Z").getUTCDay()]) out.push({ day: d, time: `${i.hours.start}:00`, kind: "work", title: `Working hours, ${i.hours.start}:00 to ${i.hours.end}:00` });
  }
  for (const c of i.ceremonies ?? []) for (const r of c.rows) {
    const day = r.when.slice(0, 10);
    if (day >= i.from && day <= i.to) out.push({ day, time: r.when.slice(11, 16) || undefined, kind: "ceremony", title: [c.one, r.field, r.covers || r.long].filter(Boolean).join(" · "),
                                                 href: r.href.startsWith("#") ? `/dashboard${r.href}` : r.href });
  }
  for (const a of i.away ?? []) {
    if (a.state !== "approved" && a.state !== "asked") continue;
    for (let d = a.from > i.from ? a.from : i.from; d <= a.to && d <= i.to; d = addDays(d, 1))
      out.push({ day: d, kind: "away", title: `${a.lane} AWAY${a.where ? `, in ${a.where}` : ""}${a.state === "asked" ? " (asked)" : ""}` });
  }
  for (const s of i.sick ?? []) if (s.day >= i.from && s.day <= i.to) out.push({ day: s.day, kind: "sick", title: `${s.lane} SICK` });
  for (const c of cycles(i.from, i.to, i.latent ?? [])) {
    const lat = c.name.endsWith("L");
    if (c.start >= i.from) out.push({ day: c.start, kind: lat ? "latent" : "cycle", title: `${c.name} begins: ${c.long}${c.planned ? " (planned)" : ""}` });
    if (c.end <= i.to) out.push({ day: c.end, kind: "payday", title: `PAYDAY: ${c.name} ends` });
  }
  out.push(...(i.mine ?? []).filter((e) => e.day >= i.from && e.day <= i.to));
  const order = ["cycle", "payday", "latent", "away", "sick", "work", "ceremony", "mine"];
  return out.sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? "").localeCompare(b.time ?? "") || order.indexOf(a.kind) - order.indexOf(b.kind));
}

/** a person's own events, kept in the workspace's space; a daemon keeps none */
export class OwnEvents {
  readonly p: Praxis;
  private readonly docs: Docs;
  constructor(docs: Docs) { this.docs = docs; this.p = docs.p; }
  private items(): Item[] { return this.p.items(this.docs.space().id, { kind: "EVENT", archived: false }); }
  private share(e: Item) { try { return shareOf(JSON.parse(String(e.fields.share ?? "{}"))); } catch { return ONLY_ME; } }

  list(v: Viewer, from: string, to: string): Event[] {
    return this.items().filter((e) => mayOpen(v, { maker: e.maker, share: this.share(e) }))
      .map((e) => ({ day: String(e.fields.day), time: String(e.fields.time ?? "") || undefined, kind: "mine" as const, title: e.title, id: e.handle, by: e.maker }))
      .filter((e) => e.day >= from && e.day <= to);
  }
  add(v: Viewer, o: { title?: unknown; day?: unknown; time?: unknown; share?: unknown }): string {
    if (!v) throw new Refused("Sign in first.", 401);
    if (!v.actor.startsWith("person:")) throw new Refused("A daemon writes on nobody's calendar.", 403);
    const title = String(o.title ?? "").trim(), day = String(o.day ?? ""), time = String(o.time ?? "");
    if (!title || title.length > 120) throw new Refused("An event needs a title, at most 120 letters.");
    if (!DAY.test(day)) throw new Refused("An event needs its day, as 2026-12-14.");
    if (time && !/^\d{1,2}:\d{2}$/.test(time)) throw new Refused("A time is as 9:30.");
    const id = this.p.make(this.docs.space().id, "EVENT", { title, day, time, share: JSON.stringify(o.share === undefined ? ONLY_ME : shareOf(o.share)) }, { actor: v.actor });
    return this.p.item(id)!.handle;
  }
  remove(v: Viewer, handle: string) {
    const e = this.items().find((x) => x.handle === handle);
    if (!e || !v || (e.maker !== v.actor && !v.admin)) throw new Refused("No such event of yours.", 404);
    this.p.archive(e.id, true, { actor: v.actor });
  }
}
