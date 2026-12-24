// LATER (E-83, part 2): a hand put off comes as a D-MAIL. The CEO's own letter asks the daemon, and the daemon answers it with what
// it was going to say, so it reaches the CEO without the week's cap or a Conductor in between (fields/src/dmail/letters.ts).
import { Refused } from "./accounts.ts";
import { askFields } from "./fields.ts";

export const SUBJECT = "Your hand at UNIFIED & ALIGNED WILL";   // DRAFT
/** true: it has answered. false: it has the letter, and answers it itself */
export type Later = (cookie: string, lane: string, about: string, said: string) => Promise<boolean>;

/** `keys`: each lane's own key. The person's cookie sends the letter, so it is theirs */
export function laterBy(url: string, keys: Readonly<Record<string, string>>): Later {
  return async (cookie, lane, about, said) => {
    const body = `At the meeting I said: "${about}"\n\nYour hand was up. Tell me here what you were going to say.`;   // DRAFT
    const r = await askFields(url, "POST", "/api/dmail", cookie, JSON.stringify({ do: "send", to: lane, subject: SUBJECT, body }));
    if (!r || r.status !== 200) throw new Refused("D-MAIL isn't answering, so the hand is still up. You can hear it now.", 502);
    try {
      const sent = (JSON.parse(r.data.toString("utf8")).sent as { id: number; to: string; subject: string; body: string }[]).filter((l) => l.to === lane && l.subject === SUBJECT && l.body === body);
      const id = Math.max(...sent.map((l) => l.id)); if (!Number.isInteger(id) || !Object.hasOwn(keys, lane)) return false;
      const a = await fetch(new URL("/api/dmail", url), { method: "POST", redirect: "error", signal: AbortSignal.timeout(30_000), headers: { "content-type": "application/json", "X-Redmine-Key": keys[lane] }, body: JSON.stringify({ do: "reply", id, body: said }) });
      return a.ok;
    } catch { return false; }
  };
}
