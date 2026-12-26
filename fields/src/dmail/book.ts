// E-178 (the user, 2026-12-26: "all communications should follow that same path"): D-MAIL's emails pass the check RoverByte's
// texts and emails pass. Who may be written to is the Contacts app on the Mac Hermes runs on, narrowed in SETTINGS: PEOPLE;
// Hermes is asked, on this machine alone, when a letter is written and again just before each email goes. No answer is a no.
//   start  a person is written to by the user, or by a daemon that is not answering them
//   in     a person's own letter is read, and answered
import { People } from "../../../src/people.ts";
import { Refused } from "./letters.ts";

export type How = "in" | "start";
/** wait: the no is not about them (all messages out are off, or nobody could be asked), so it may pass */
export type Let = { may: boolean; why: string; wait: boolean };
export type Pick = { id: string; name: string; shown: string; may: boolean };
export type Picks = { out: boolean; people: Pick[]; groups: { id: string; name: string; people: string[]; may: boolean }[] };
export type Book = { may(to: string, how: How): Promise<Let>; emails(ids: string[]): Promise<string[]>; picks(): Promise<Picks> };

export const PEOPLE_MOST = 5;
const AWAY = "RoverByte isn't answering, so nobody can be looked up in the contacts";

/** nobody to ask, so nobody may be written to */
export const NOBODY: Book = { may: async () => ({ may: false, why: AWAY, wait: true }),
  emails: async () => { throw new Refused(AWAY + ".", 503); }, picks: async () => { throw new Refused(AWAY + ".", 503); } };

export function book(keyFile: string): Book {
  const people = new People(keyFile);
  const said = <T>(p: Promise<T>) => p.catch((e) => { throw new Refused((e as Error).message, (e as { status?: number }).status ?? 503); });
  return {
    async may(to, how) {
      try {
        const v = await people.may(to, how);
        return v?.may === true ? { may: true, why: "", wait: false } : { may: false, why: typeof v?.why === "string" ? v.why : AWAY, wait: v?.wait !== false };
      } catch { return { may: false, why: AWAY, wait: true }; }
    },
    emails: (ids) => said(people.emails(ids)),
    async picks() {
      const v = await said(people.view()), all = v.people.flatMap((p) => {
        const way = p.ways.find((w) => w.way === "email");
        return way ? [{ id: p.id, name: p.name, shown: way.shown, may: p.own || (v.out && p.start) }] : [];
      });
      return { out: v.out, people: all, groups: v.groups.filter((g) => g.people.length).map((g) => ({ ...g,
        may: g.people.length <= PEOPLE_MOST && g.people.every((id) => all.some((p) => p.id === id && p.may)) })) };
    },
  };
}

/** Refuses, in words for the person writing, unless every one of these may be written to now. */
export async function mayAll(b: Book, to: string[], how: How): Promise<void> {
  for (const one of to) {
    const v = await b.may(one, how);
    if (!v.may) throw new Refused(`Not emailed: ${v.why}.${v.wait ? "" : ` That is ${one}. Add them, or allow them, in SETTINGS: PEOPLE.`}`, 409);
  }
}
