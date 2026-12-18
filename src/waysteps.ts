// T-897: WAYSTEPS and links. A Waystep is a ticket inside a Challenge (its "Waystep of" field), one level deep; a Duplicate
// names the ticket it repeats; a QA ticket names the ones it Tests together. PRAXIS's door holds the rules (door.ts).
import { ESTIMATES, isDone, isFinal, isSetAside, type Ticket } from "./redmine.ts";

/** what the door says on a Challenge when its last Waystep ends: no answer to a question its channel was asked */
export const WHOLE = "Its Waysteps are all finished";
export const names = (v: string | null | undefined) => (v ?? "").split(/[\s,]+/).filter(Boolean);

/** the card nearest the average of these; between two, the higher */
export function nearest(sizes: number[]): string {
  const mean = sizes.reduce((a, b) => a + b, 0) / sizes.length;
  return ESTIMATES.reduce((a, b) => (Math.abs(Number(b) - mean) <= Math.abs(Number(a) - mean) ? b : a));
}

/** What each ticket counts as, so the same work is never counted twice. A Challenge counts, or its Waysteps do: they do once
 *  one of them has an estimate, and one without takes the card nearest the others' average. DAEMONS' tools/waysteps.py is the same. */
export function counted(all: Pick<Ticket, "id" | "status" | "stepOf" | "estimate">[]): Map<string, { counts: boolean; size: string | null }> {
  const out = new Map(all.map((t) => [t.id, { counts: true, size: t.estimate || null }])), under = new Map<string, typeof all>();
  for (const t of all) if (t.stepOf && out.has(t.stepOf) && !isSetAside(t.status)) under.set(t.stepOf, [...(under.get(t.stepOf) ?? []), t]);
  for (const [id, steps] of under) {
    const sized = steps.filter((t) => t.estimate).map((t) => Number(t.estimate));
    if (!sized.length) { for (const t of steps) out.set(t.id, { counts: false, size: null }); continue; }
    out.get(id)!.counts = false;
    for (const t of steps) if (!t.estimate) out.set(t.id, { counts: true, size: nearest(sized) });
  }
  return out;
}

const brief = (t: Ticket) => ({ id: t.id, title: t.title, status: t.status, lane: t.lane, estimate: t.estimate ?? null, testing: t.testing ?? null, done: isDone(t.status), final: isFinal(t.status) });
export type Brief = ReturnType<typeof brief>;
const inOrder = (a: Ticket, b: Ticket) => Number(isFinal(a.status)) - Number(isFinal(b.status)) || a.id.localeCompare(b.id, "en", { numeric: true });

/** everything one ticket is tied to, for its page */
export function ties(all: Ticket[], id: string) {
  const by = new Map(all.map((t) => [t.id, t])), t = by.get(id), one = (k?: string | null) => (k && by.has(k) ? brief(by.get(k)!) : null);
  const where = (f: (x: Ticket) => boolean) => all.filter(f).sort(inOrder).map(brief);
  const c = counted(all), steps = where((x) => x.stepOf === id), live = steps.filter((x) => !x.final || x.done);
  return { of: one(t?.stepOf), steps, duplicateOf: one(t?.duplicateOf), duplicates: where((x) => x.duplicateOf === id),
           tests: names(t?.tests).flatMap((k) => one(k) ?? []), testedBy: where((x) => names(x.tests).includes(id)),
           /** how it counts in TEMPO and GAMEPLAN */ counts: c.get(id)?.counts ?? true, size: c.get(id)?.size ?? null, split: live.length > 0 };
}
