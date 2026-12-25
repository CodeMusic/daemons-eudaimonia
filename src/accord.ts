// THE ACCORD (E-168; docs/superpowers/specs/2026-12-25-accord-design.md): what each Field's note does at UNIFIED & ALIGNED WILL,
// worked out from the meetings' record each time, so nothing is kept for it. For members only. Every word DRAFT.
import type { Ticket } from "./redmine.ts";
import { fieldStages, type Meeting } from "./will.ts";

/** agrees: it promised, was asked, and has no doubt open. unasked: it promised, and nobody has asked it yet */
export type Note = { field: string; name: string; /** as it is heard: a step higher when it leans */ midi: number; colour: 0 | 1 | 2; lean: boolean; state: "agrees" | "doubts" | "unasked" | "silent"; /** how far its promise has grown, 0 to 4; null when that can't be counted just now */ stage: number | null };

const OWN = [60, 64, 67], LEANING = [62, 65, 69], OCTAVES = 3;   // C E G, and D F A

/** each Field's place, by the first meeting it came to. It is given to no other, so a Field that misses a meeting has it again */
export function places(newestFirst: readonly Pick<Meeting, "fields">[]): Map<string, number> {
  const at = new Map<string, number>();
  for (const m of [...newestFirst].reverse()) for (const f of m.fields) if (!at.has(f.id)) at.set(f.id, at.size);
  return at;
}

/** each Field's stage: as it was kept at the harvest, else counted now. null: the tickets can't be read. One harvested before stages were kept has the whole seed's */
export const stagesOf = (m: Pick<Meeting, "fields" | "pledges" | "harvested">, tickets: readonly Ticket[] | null): Record<string, number> | null =>
  m.harvested ? m.harvested.fields ?? Object.fromEntries(m.fields.map((f) => [f.id, m.harvested!.stage])) : tickets && fieldStages(m, tickets);
/** the whole of it is finished, and nothing leans */
export const flowers = (notes: readonly Note[], stage: number | undefined) => stage === 4 && notes.some((n) => n.state !== "silent") && !notes.some((n) => n.lean);
const HELD = 2;   // nothing is planted yet: every note at one middle fullness

/** each Field of a meeting, the lowest note first. An open doubt is heard whether or not it promised */
export function accord(m: Pick<Meeting, "fields" | "pledges" | "doubts" | "asked" | "planted">, at: ReadonlyMap<string, number>, stages: Record<string, number> | null): Note[] {
  return m.fields.map((f): Note => {
    const place = at.get(f.id) ?? 0, colour = (place % 3) as Note["colour"], lean = m.doubts.some((d) => d.field === f.id && !d.settled);
    const promised = m.pledges.some((p) => p.field === f.id && p.state === "accepted");
    return { field: f.id, name: f.name, midi: (lean ? LEANING : OWN)[colour] + 12 * (Math.floor(place / 3) % OCTAVES), colour, lean,
             state: lean ? "doubts" : !promised ? "silent" : m.asked[f.id] ? "agrees" : "unasked", stage: !m.planted ? HELD : stages ? stages[f.id] ?? 0 : null };
  }).sort((a, b) => a.midi - b.midi);
}

const and = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
/** what is heard, in words: never by sound alone */
export function accordWords(notes: readonly Note[]): string {
  const say = (state: Note["state"], one: string, more: string) => { const its = notes.filter((n) => n.state === state).map((n) => n.name); return its.length ? `${and(its)} ${its.length === 1 ? one : more}.` : ""; };
  return [say("agrees", "agrees", "agree"), say("doubts", "still has a doubt", "still have doubts"), say("unasked", "hasn't been asked for doubts", "haven't been asked for doubts"),
          say("silent", "has made no promise", "have made no promise"), notes.some((n) => n.stage === null) ? "How far it has grown can't be counted just now." : ""].filter(Boolean).join(" ");
}
