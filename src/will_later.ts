// LATER (E-83, part 2): a hand put off comes as a D-MAIL. The CEO's own letter asks the daemon, and the daemon answers it with what
// it was going to say, so it reaches the CEO without the week's cap or a Conductor in between (fields/src/dmail/letters.ts).
import { Refused } from "./accounts.ts";
import { askFields } from "./fields.ts";

export const SUBJECT = "Your hand at UNIFIED & ALIGNED WILL";   // DRAFT
type Letter = { id: number; to: string; subject: string; body: string };
export type Later = {
  /** the newest letter sent so far, read before a hand's own is */
  newest: (cookie: string) => Promise<number>;
  /** one newer than `after` that is this very letter went already, its answer lost, and is not sent again.
   *  true: the daemon has answered. false: it has the letter, and answers it itself */
  write: (cookie: string, lane: string, about: string, said: string, after: number) => Promise<boolean>;
};
const newestOf = (ls: readonly Letter[]) => ls.reduce((n, l) => Math.max(n, l.id), 0);

/** `keys`: each lane's own key. The person's cookie sends the letter, so it is theirs */
export function laterBy(url: string, keys: Readonly<Record<string, string>>): Later {
  const sent = async (cookie: string, letter?: object): Promise<Letter[] | null> => {
    const r = await askFields(url, letter ? "POST" : "GET", "/api/dmail", cookie, letter && JSON.stringify(letter));
    try { const ls = r?.status === 200 && JSON.parse(r.data.toString("utf8")).sent; return Array.isArray(ls) ? ls : null; } catch { return null; }
  };
  const look = async (cookie: string) => { const ls = await sent(cookie); if (!ls) throw new Refused("D-MAIL isn't answering, so the hand is still up. You can hear it now.", 502); return ls; };
  return {
    newest: async (cookie) => newestOf(await look(cookie)),
    write: async (cookie, lane, about, said, after) => {
      const body = `At the meeting I said: "${about}"\n\nYour hand was up. Tell me here what you were going to say.`;   // DRAFT
      const its = (ls: readonly Letter[] | null) => newestOf((ls ?? []).filter((l) => l.id > after && l.to === lane && l.subject === SUBJECT && l.body === body));
      const id = its(await look(cookie)) || its(await sent(cookie, { do: "send", to: lane, subject: SUBJECT, body })) || its(await sent(cookie));
      if (!id) throw new Refused("D-MAIL didn't say whether the letter went. Press LATER again: it looks first, and never sends it twice.", 502);
      if (!Object.hasOwn(keys, lane)) return false;
      try {
        const a = await fetch(new URL("/api/dmail", url), { method: "POST", redirect: "error", signal: AbortSignal.timeout(30_000), headers: { "content-type": "application/json", "X-Redmine-Key": keys[lane] }, body: JSON.stringify({ do: "reply", id, body: said }) });
        return a.ok;
      } catch { return false; }
    },
  };
}
