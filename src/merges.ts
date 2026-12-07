// E-58: the pull requests that wait for the user to merge them -- a woken lane's, its ticket reviewed by every lane asked,
// each of them Approve (DAEMONS' FRM/README.md, THE METRONOME; T-652). The verdicts are read from the ticket's notes.
import type { Pull } from "./changes.ts";
import type { Talk } from "./talk.ts";

const VERDICT = /^\s*\*\*(Approve|Changes needed)\*\*/i;
export type Verdict = { lane: string; verdict: string };

/** the newest review's verdicts on a ticket: null while one is still awaited, or when no review was asked */
export function verdicts(ticket: string, talk: Talk[]): Verdict[] | null {
  const asked = talk.filter((t) => t.ticket === ticket && t.choices.join("|").toLowerCase() === "approve|changes needed");
  const last = asked.reduce((a, t) => (t.asked > a ? t.asked : a), "");
  const round = asked.filter((t) => t.asked === last);
  const said = round.map((t) => ({ lane: t.to, verdict: VERDICT.exec(t.answer?.text ?? "")?.[1] ?? "" }));
  return said.length && said.every((v) => v.verdict) ? said.sort((a, b) => a.lane.localeCompare(b.lane)) : null;
}

/** the pull requests to merge, each with its ticket and its verdicts */
export function toMerge(pulls: Pull[], talk: Talk[]): (Pull & { ticket: string; verdicts: Verdict[] })[] {
  return pulls.flatMap((p) => {
    if (p.draft || !p.woken) return [];
    const v = verdicts(p.woken.ticket, talk);
    return v?.every((x) => /^approve$/i.test(x.verdict)) ? [{ ...p, ticket: p.woken.ticket, verdicts: v }] : [];
  });
}
