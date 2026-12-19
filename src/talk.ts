// E-31: AGENTS TALKING (the user, 2026-11-25; DAEMONS FRM/README.md, "Agents talking, on the dashboard"). A lane's agent
// asks another lane's agent in the ticket itself: its note starts "Requesting Feedback From: @<account>" (T-653 writes
// it), and the tagged lane's agent answers there. Read here from the ticket's notes, never written: a question is a note
// tagging a lane, its answer the first later note by that lane on the same ticket. A tag that names no lane (the admin,
// a person) is a question for the user, and WAITING ON YOU already shows those. Every word DRAFT.
import { WHOLE } from "./waysteps.ts";
import { choicesOf } from "./answers.ts";
import { LANES } from "./redmine.ts";

/** one question between lanes, and its answer once there is one */
export type Talk = {
  key: string;                 // "T-673/1": the ticket, then which of its questions, in the order asked
  ticket: string; title: string; status: string; redmine: number | null; closed: boolean;
  from: string | null;         // the asking lane; null for a session or a person
  to: string;                  // the lane asked
  asked: string; question: string; choices: string[];
  answer: { at: string; text: string } | null;   // a consult's: the reply to its latest round
  // E-103 (DAEMONS T-846): a review (Approve / Changes needed), a consult (a "Consult:" line, up to three rounds) or
  // any other question, a check-in
  kind: "consult" | "review" | "check-in";
  topic?: string; round?: number;               // a consult: what it is about, and how many rounds it has run
  turns?: Turn[];                               // a consult: every turn, oldest first, up to its Settled line
  brought?: string[]; shown?: string[];         // the tickets and repo@sha it brought, and those it was shown
  settled?: { at: string; text: string } | null;
  replaced?: true;                              // T-896: a review or sign-off asked again, or handed on, before it was answered
};
export type Turn = { by: "asker" | "consulted"; at: string; text: string; sure?: string };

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

const REVIEW = ["Approve", "Changes needed"], SIGN = ["Ready to merge", "Not yet"];   // T-896: SIGN is its Conductor's
const FLAGGED = "Needs the user's approval before it is merged:";   // no answer to what its channel was asked
const INSTEAD = /\bIn place of: ([a-z0-9-]+)\./;
const same = (a: string[], b: string[]) => a.length === b.length && a.every((c, j) => c === b[j]);
const CONSULT = /^\s*consult:\s*(.+?)\s*(?:\(round (\d) of \d\))?\s*$/i;
const SETTLED = /^\s*(?:\*\*)?settled(?:\*\*)?\s*\(consult with ([\w-]+)\)\s*:?\s*(?:\*\*)?\s*([\s\S]*)$/i;
const CONSULTED = /^\s*(?:\*\*)?consulted(?:\*\*)?\s*\(lane\s+[\w-]+\s*,\s*from\s+([^)]+)\)/im;
const SOURCE = /\b(?:[TCEB]-\d+[a-z]?|[\w.-]+@[0-9a-f]{7,40})\b/g;

/** a consult's topic, when a question's words open with "Consult: <topic>" (DAEMONS tools/consults.py) */
export function consultOf(words: string): { topic: string; round: number } | null {
  const m = CONSULT.exec(words.split("\n")[0] ?? "");
  return m ? { topic: m[1], round: Number(m[2] ?? 1) } : null;
}

/** the tickets and repo@sha a consult brought: those named in its "Where I am" line */
export function brought(words: string): string[] {
  const where = words.split("\n").find((l) => /^\s*where i am:/i.test(l)) ?? "";
  return [...new Set(where.match(SOURCE) ?? [])];
}

/** the tickets and repo@sha a consulted lane's reply rests on: its "(lane L, from ...)" list */
export function shown(text: string): string[] {
  const m = CONSULTED.exec(text);
  return m ? [...new Set(m[1].match(SOURCE) ?? [])] : [];
}

/** a reply's Sure / Likely / Guess line, as it wrote it */
const sureOf = (text: string) => text.split("\n").map((l) => l.trim()).find((l) => /^(?:\*\*)?(sure|likely|guess)\b/i.test(l));

/** every question between lanes in these tickets, the newest asked or answered first; the turns of one consult (one
 *  ticket, one asker, one lane, one topic) are one Talk, up to its Settled line */
export function talk(tickets: TalkTicket[]): Talk[] {
  const out: Talk[] = [];
  for (const t of tickets) {
    let n = 0;
    let asking: Talk[] = [];   // the reviews and sign-offs of its round now
    const open = new Map<string, Talk>();   // "asker>lane>topic" -> the consult still open
    t.notes.forEach((note, i) => {
      const from = laneOfActor(note.actor);
      const settled = SETTLED.exec(note.text);
      if (settled && from) {
        const k = [...open.keys()].find((k) => k.startsWith(`${from}>${settled[1].toLowerCase()}>`));
        if (k) {
          const c = open.get(k)!;
          c.settled = { at: note.at, text: settled[2].trim() };
          c.turns!.push({ by: "asker", at: note.at, text: `Settled: ${settled[2].trim()}` });
          open.delete(k);
        }
        return;
      }
      const a = asked(note.text);
      if (!a) return;
      const choices = choicesOf(note.text), consult = consultOf(a.words), review = same(choices, REVIEW), sign = same(choices, SIGN);
      if (review || sign) {
        const instead = review ? INSTEAD.exec(a.words)?.[1] : undefined;
        for (const x of asking) if (!x.answer && (sign ? same(x.choices, SIGN) : !instead || x.to === instead)) x.replaced = true;
        if (review && !instead) asking = [];
      }
      for (const to of a.to) {
        if (to === from) continue;   // a lane does not ask itself
        const reply = t.notes.slice(i + 1).find((x) => laneOfActor(x.actor) === to && !x.text.startsWith(FLAGGED) && !x.text.startsWith(WHOLE));
        const answer = reply ? { at: reply.at, text: reply.text } : null;
        if (consult && from) {
          const k = `${from}>${to}>${consult.topic.toLowerCase()}`;
          let c = open.get(k);
          if (!c) {
            c = { key: `${t.id}/${++n}`, ticket: t.id, title: t.title, status: t.status, redmine: t.redmine, closed: t.closed,
                  from, to, asked: note.at, question: a.words, choices: [], answer: null, kind: "consult",
                  topic: consult.topic, round: 0, turns: [], brought: brought(a.words), shown: [], settled: null };
            open.set(k, c);
            out.push(c);
          }
          c.round! += 1;
          c.asked = note.at;
          c.answer = answer;
          c.turns!.push({ by: "asker", at: note.at, text: a.words.split("\n").slice(1).join("\n").trim() });
          if (reply) {
            const sure = sureOf(reply.text);
            c.turns!.push({ by: "consulted", at: reply.at, text: reply.text, ...(sure ? { sure } : {}) });
            c.shown = [...new Set([...c.shown!, ...shown(reply.text)])];
          }
          continue;
        }
        const q: Talk = { key: `${t.id}/${++n}`, ticket: t.id, title: t.title, status: t.status, redmine: t.redmine, closed: t.closed,
                          from, to, asked: note.at, question: a.words, choices, answer, kind: review || sign ? "review" : "check-in" };
        out.push(q);
        if (review || sign) asking.push(q);
      }
    });
  }
  const latest = (x: Talk) => [x.settled?.at, x.answer?.at, x.asked].filter((s): s is string => !!s).sort().pop()!;
  return out.sort((a, b) => latest(b).localeCompare(latest(a)) || a.key.localeCompare(b.key));
}

/** still waiting: no answer yet, and the ticket still open. A consult is live until it is settled: between rounds it
 *  waits on the asker */
export const isActive = (t: Talk) => !t.closed && !t.replaced && (t.kind === "consult" ? !t.settled : !t.answer);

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
