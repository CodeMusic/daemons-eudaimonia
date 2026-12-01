// E-31: AGENTS TALKING (the user, 2026-11-25; DAEMONS FRM/README.md, "Agents talking, on the dashboard"). A lane's agent
// asks another lane's agent in the ticket itself: its note starts "Requesting Feedback From: @<account>" (T-653 writes
// it), and the tagged lane's agent answers there. Read here from the ticket's notes, never written: a question is a note
// tagging a lane, its answer the first later note by that lane on the same ticket. A tag that names no lane (the admin,
// a person) is a question for the user, and WAITING ON YOU already shows those. Every word DRAFT.
import { choicesOf } from "./answers.ts";
import { LANES } from "./redmine.ts";

/** one question between lanes, and its answer once there is one */
export type Talk = {
  key: string;                 // "T-673/1": the ticket, then which of its questions, in the order asked
  ticket: string; title: string; status: string; redmine: number | null; closed: boolean;
  from: string | null;         // the asking lane; null for a session or a person
  to: string;                  // the lane asked
  asked: string; question: string; choices: string[];
  answer: { at: string; text: string } | null;
};

/** a note as talk() reads it: oldest first, with its PRAXIS actor ("lane:game", "sessions", ...) */
export type TalkNote = { at: string; actor: string; text: string };
export type TalkTicket = { id: string; title: string; status: string; redmine: number | null; closed: boolean; notes: TalkNote[] };

const HEAD = /^\s*(?:\*\*)?\s*requesting feedback from\b/i;
const TAG = /(?<![\w@.])@([A-Za-z0-9_-]+)/g;   // an account, never the @ inside DAEMONS@973a33ea (T-652)
const lanes = new Set<string>(LANES);

/** the lane an account names: "lane-pi-zero", "pi_zero" and "PI-ZERO" are all pi-zero; anything else is no lane */
export function laneOfTag(tag: string): string | null {
  const l = tag.toLowerCase().replace(/_/g, "-").replace(/^lane-/, "");
  return lanes.has(l) ? l : null;
}

/** the lanes a note asks, and its words without the heading or its list of choices; null when it asks no lane */
export function asked(text: string): { to: string[]; words: string } | null {
  const lines = text.replace(/\r/g, "").split("\n");
  const at = lines.findIndex((l) => l.trim());
  if (at < 0 || !HEAD.test(lines[at])) return null;
  const head = lines[at], to = [...new Set([...head.matchAll(TAG)].map((m) => laneOfTag(m[1])).filter((l): l is string => !!l))];
  if (!to.length) return null;
  // what follows the tags on the heading's own line is part of the question
  const rest = head.replace(HEAD, "").replace(/\*\*/g, "").replace(/^\s*:?\s*/, "").replace(TAG, "").replace(/^[\s,:;-]+/, "").trim();
  const body = [rest, ...lines.slice(at + 1)].join("\n")
    .split(/\n\s*(?:\*\*)?choices(?:\*\*)?\s*:?\s*(?:\*\*)?\s*\n/i)[0].trim();
  return { to, words: body };
}

const laneOfActor = (actor: string) => (actor.startsWith("lane:") ? actor.slice(5) : null);

/** every question between lanes in these tickets, the newest asked or answered first */
export function talk(tickets: TalkTicket[]): Talk[] {
  const out: Talk[] = [];
  for (const t of tickets) {
    let n = 0;
    t.notes.forEach((note, i) => {
      const a = asked(note.text);
      if (!a) return;
      const from = laneOfActor(note.actor);
      for (const to of a.to) {
        if (to === from) continue;   // a lane does not ask itself
        const reply = t.notes.slice(i + 1).find((x) => laneOfActor(x.actor) === to);
        out.push({ key: `${t.id}/${++n}`, ticket: t.id, title: t.title, status: t.status, redmine: t.redmine, closed: t.closed,
                   from, to, asked: note.at, question: a.words, choices: choicesOf(note.text),
                   answer: reply ? { at: reply.at, text: reply.text } : null });
      }
    });
  }
  const latest = (x: Talk) => x.answer?.at ?? x.asked;
  return out.sort((a, b) => latest(b).localeCompare(latest(a)) || a.key.localeCompare(b.key));
}

/** still waiting: no answer yet, and the ticket still open */
export const isActive = (t: Talk) => !t.answer && !t.closed;

/** whom a ticket's newest "Requesting Feedback From" asks (notes oldest first): "lanes" when every account it tags is a
 *  lane's -- an Awaiting Feedback ticket that then waits on another lane, not on the user -- "user" when any is not,
 *  null when no note asks */
export function newestAsks(notes: { text: string }[]): "lanes" | "user" | null {
  for (let i = notes.length - 1; i >= 0; i--) {
    const lines = String(notes[i].text ?? "").replace(/\r/g, "").split("\n"), head = lines.find((l) => l.trim()) ?? "";
    if (!HEAD.test(head)) continue;
    const tags = [...head.matchAll(TAG)].map((m) => m[1]);
    return tags.length && tags.every((t) => laneOfTag(t)) ? "lanes" : "user";
  }
  return null;
}
