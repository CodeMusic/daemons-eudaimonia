// E-1's second slice: ANSWER a ticket that waits on the user, from its modal on THE DASHBOARD (the user, 2026-11-18:
// "the answer is added to the ticket as a note in the user's name and its status moves back ... so its lane's agent
// picks it up again. Multiple-choice questions shown as choices where the ticket gives them").
//
// This is the site's only write to Redmine, and it does exactly one thing: on a ticket of our four projects that is
// waiting on the user (Needs decision, or Blocked on them), it adds the user's answer as a note and, unless they say it
// still waits on them, moves it back to In progress (E-30; Ready until then). Only a signed-in admin of EUDAIMONIA can ask for it (server.ts). Its key
// is its own (main.ts, from ~/.redmine.env), never the reader's, never logged, never sent to a page.
//
// A ticket gives its choices the way `tools/tickets.py ask` writes them (DAEMONS): a line "Choices:" and a list under
// it, in the ticket's newest note that has one, or else its description.
//
// E-52: an answer is never lost. One that Redmine cannot be reached to take is kept in a file of this site's own (only
// its owner may read it) and tried again every minute until Redmine takes it, or no longer wants it: the ticket is gone,
// or stopped waiting on the user.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";
import { LANES, PROJECTS, TICKET_ID, waitsOnUser } from "./redmine.ts";

const TIMEOUT_MS = 15 * 1000, TEXT_MOST = 4000, CHOICE_MOST = 300, CHOICES_MOST = 8;

/** A question's choices: the list under the last "Choices:" line of a text (bold or not), at most eight. */
export function choicesOf(text: string): string[] {
  const lines = String(text ?? "").replace(/\r/g, "").split("\n");
  let at = -1;
  lines.forEach((l, i) => { if (/^\s*(?:\*\*)?choices(?:\*\*)?\s*:?\s*(?:\*\*)?\s*$/i.test(l)) at = i; });
  if (at < 0) return [];
  const out: string[] = [];
  for (const l of lines.slice(at + 1)) {
    const m = /^\s*(?:[-*]|\d+[.)]|\(?[a-z]\))\s+(.+?)\s*$/i.exec(l);
    if (m) out.push(m[1]);
    else if (l.trim()) break;
    else if (out.length) break;
  }
  return out.slice(0, CHOICES_MOST);
}

// T-653's heading (DAEMONS FRM/README.md): a note whose first line starts "Requesting Feedback From: @<account>" asks
// whom it tags -- the user when any account is not a lane's (the admin), else only lanes (E-31's AGENTS TALKING, which
// reads it the same way in talk.ts; kept apart here so neither file imports the other).
const ASKS = /^\s*(?:\*\*)?\s*requesting feedback from\b/i, TAGGED = /(?<![\w@.])@([A-Za-z0-9_-]+)/g;
const isLaneTag = (tag: string) =>
  (LANES as readonly string[]).includes(tag.toLowerCase().replace(/_/g, "-").replace(/^lane-/, ""));

/** a note's T-653 heading: whom it asks and its words after the tags; null when its first line has none */
function heading(text: string): { asks: "user" | "lanes"; words: string } | null {
  const lines = text.replace(/\r/g, "").split("\n"), at = lines.findIndex((l) => l.trim());
  if (at < 0 || !ASKS.test(lines[at])) return null;
  const tags = [...lines[at].matchAll(TAGGED)].map((m) => m[1]);
  const rest = lines[at].replace(ASKS, "").replace(/\*\*/g, "").replace(/^\s*:?\s*/, "").replace(TAGGED, "")
    .replace(/^[\s,:;-]+/, "").trim();
  return { asks: tags.length && tags.every(isLaneTag) ? "lanes" : "user", words: [rest, ...lines.slice(at + 1)].join("\n") };
}

/** E-30: the question a ticket asks the user, as words to read (signed out too): the newest note that asks one --
 *  T-653's "Requesting Feedback From: @admin" (what `tools/tickets.py ask` writes), the older "**A question for the
 *  user**", or a note with Choices: -- without its list of choices, which the page draws apart; a question only
 *  between lanes is never the user's; null when no note asks. */
export function ticketQuestion(t: { notes: { text: string }[] }): string | null {
  for (const n of t.notes) {   // newest first
    const text = String(n.text ?? ""), h = heading(text);
    if (h?.asks === "lanes") continue;
    if (!h && !/a question for the user/i.test(text) && !choicesOf(text).length) continue;
    const words = (h ? h.words : text).replace(/\r/g, "").split(/\n\s*(?:\*\*)?choices(?:\*\*)?\s*:?\s*(?:\*\*)?\s*\n/i)[0]
      .replace(/^\*\*A question for the user\*\*\s*(\([^)]*\))?\s*:?\s*/i, "").trim();
    return words || null;
  }
  return null;
}

/** The choices a ticket gives: its newest note that lists some (not a question only between lanes), else its
 *  description. */
export function ticketChoices(t: { description: string; notes: { text: string }[] }): string[] {
  for (const n of t.notes) {   // notes come newest first
    if (heading(String(n.text ?? ""))?.asks === "lanes") continue;
    const c = choicesOf(n.text);
    if (c.length) return c;
  }
  return choicesOf(t.description);
}

type Issue = { id: number; project: { id: number }; status: { id: number; name: string };
               custom_fields?: { name: string; value: string | null }[] };

export type Answer = { text: string; choice: string | null; keep: boolean; /** "on THE DASHBOARD" unless said */ where?: string };
/** an answer Redmine has not taken yet */
export type Kept = Answer & { id: string; at: number };
/** what became of an answer: on the ticket, or kept to be tried again */
export type Answered = { ticket: string; status: string; kept?: true };

export class Answers {
  private readonly call: Call;
  private readonly now: () => number;
  private readonly file: string | null;
  private readonly log: (line: string) => void;
  private queue: Kept[] = [];
  private trying: Promise<number> | null = null;

  /** `file`: where an answer Redmine can't be reached to take is kept (E-52); without one it is refused instead.
   *  `as`: a Redmine login to write as (Redmine's X-Redmine-Switch-User), when the key is an admin's; else the key's own. */
  constructor(url: string, key: string, o: { as?: string | null; fetch?: typeof fetch; now?: () => number; file?: string | null; log?: (line: string) => void } = {}) {
    this.call = doorCall(url, key, o); this.now = o.now ?? (() => Date.now());
    this.file = o.file ?? null; this.log = o.log ?? (() => {});
    if (this.file && existsSync(this.file)) this.queue = JSON.parse(readFileSync(this.file, "utf8")) as Kept[];
  }

  /** is an answer to it kept here, for Redmine to take? */
  waiting(id: string) { return this.queue.some((k) => k.id === id); }

  private keep(queue: Kept[]) {
    const tmp = this.file! + ".tmp";
    mkdirSync(dirname(this.file!), { recursive: true });
    writeFileSync(tmp, JSON.stringify(queue, null, 1) + "\n", { mode: 0o600 });
    renameSync(tmp, this.file!);
    this.queue = queue;   // only once it is on the disk: an answer called kept is
  }

  /** Try each kept answer again, oldest first. How many Redmine took. */
  retry(): Promise<number> {
    return this.trying ??= (async () => {
      let took = 0;
      for (const k of [...this.queue]) {
        try {
          const r = await this.send(k.id, k, k.at, true);
          took++;
          this.log(`${k.id}: the answer kept since ${new Date(k.at).toISOString()} is on it: ${r.status}`);
        } catch (e) {
          if (!(e instanceof Refused)) throw e;
          if (e.status !== 404 && e.status !== 409) break;   // Redmine is still away, or this site's key is refused: they all wait
          this.log(`${k.id}: the answer kept since ${new Date(k.at).toISOString()} is let go: ${e.message}`);
        }
        this.keep(this.queue.filter((x) => x !== k));
      }
      return took;
    })().finally(() => { this.trying = null; });
  }

  /** The note an answer becomes, in the project's own way of quoting the user. */
  note(a: Answer, day = this.day(this.now())) {
    const head = `**The user's answer** (*the user, ${day}, ${a.where ?? "on THE DASHBOARD"}*)`;
    const body = [a.choice ? `**${a.choice}**` : "", a.text.trim()].filter(Boolean).join(a.text.includes("\n") ? "\n\n" : " -- ");
    return `${head}: ${body}${a.keep ? "\n\n*It still waits on the user.*" : ""}`;
  }

  /** Answer one ticket: a note, and back to Ready unless `keep`. Refused unless it is ours and waiting on the user. */
  async answer(id: string, a: Answer): Promise<Answered> {
    const text = String(a.text ?? ""), choice = a.choice == null ? null : String(a.choice).trim() || null;
    if (!TICKET_ID.test(id)) throw new Refused("No such ticket.", 404);
    if (!text.trim() && !choice) throw new Refused("Choose, or write your answer.");
    if (text.length > TEXT_MOST || (choice?.length ?? 0) > CHOICE_MOST) throw new Refused("That is too long for a note.");
    const at = this.now(), said: Answer = { text, choice, keep: !!a.keep, ...(a.where ? { where: a.where } : {}) };
    try { return await this.send(id, said, at, false); } catch (e) {
      if (!this.file || !(e instanceof Refused) || e.status !== 503) throw e;
      this.keep([...this.queue.filter((k) => k.id !== id), { id, ...said, at }]);   // a second answer is in the first one's place
      this.log(`${id}: Redmine can't be reached, so the answer is kept and tried again every minute`);
      return { ticket: id, status: "kept", kept: true };
    }
  }

  /** `again`: it may have been taken the first time, its reply lost: never the same note twice */
  private async send(id: string, a: Answer, at: number, again: boolean): Promise<Answered> {
    const ids = new Set<number>();
    for (const p of PROJECTS) ids.add((await this.call<{ project: { id: number } }>("GET", `/projects/${p.ident}.json`)).project.id);
    const found = (await this.call<{ issues: Issue[] }>("GET", `/issues.json?status_id=*&cf_1=${encodeURIComponent(id)}&limit=5`))
      .issues.find((i) => ids.has(i.project.id) && i.custom_fields?.find((f) => f.name === "Ticket")?.value === id);
    if (!found) throw new Refused(`No ticket ${id} here.`, 404);
    const notes = this.note(a, this.day(at));
    if (again) {
      const was = (await this.call<{ issue: { journals?: { notes?: string | null }[] } }>("GET", `/issues/${found.id}.json?include=journals`)).issue;
      if (was.journals?.some((j) => (j.notes ?? "").replace(/\r/g, "").trim() === notes.trim())) return { ticket: id, status: found.status.name };
    }
    const blocked = found.custom_fields?.find((f) => f.name === "Blocked on")?.value ?? null;
    if (!waitsOnUser(found.status.name, blocked)) throw new Refused(`${id} is not waiting on you: it is ${found.status.name}.`, 409);
    const statuses = (await this.call<{ issue_statuses: { id: number; name: string }[] }>("GET", "/issue_statuses.json")).issue_statuses;
    // E-30 (the user, 2026-11-25): "the answer becomes a comment and the ticket returns to In Progress" -- its lane at it
    const back = statuses.find((s) => /^in progress$/i.test(s.name)) ?? statuses.find((s) => s.name === "Ready");
    if (!back) throw new Refused("Redmine has no In progress status.", 502);
    const issue: Record<string, unknown> = { notes };
    if (!a.keep) issue.status_id = back.id;
    await this.call("PUT", `/issues/${found.id}.json`, { issue });
    return { ticket: id, status: a.keep ? found.status.name : back.name };
  }

  private day(at: number) {
    const d = new Date(at);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
}

/** a call of the door's (or Redmine's) API with this key: its JSON, or why not, in words a page may show */
export type Call = <T>(method: "GET" | "PUT" | "POST", path: string, body?: unknown) => Promise<T>;
/** what the door refused, from its {"errors": [...]}, wherever it stands in these words */
export function doorSaid(s: string): string | null {
  try {
    const e = JSON.parse(s.slice(s.indexOf("{"))).errors;
    return Array.isArray(e) && e.length ? `${e.map(String).join(". ").slice(0, 300)}.` : null;
  } catch { return null; }
}
export function doorCall(url: string, key: string, o: { as?: string | null; fetch?: typeof fetch } = {}): Call {
  const base = url.replace(/\/+$/, "");
  return async <T>(method: "GET" | "PUT" | "POST", path: string, body?: unknown): Promise<T> => {
    const headers: Record<string, string> = { "X-Redmine-API-Key": key, Accept: "application/json" };
    if (o.as) headers["X-Redmine-Switch-User"] = o.as;
    if (body) headers["Content-Type"] = "application/json";
    let r: Response;
    try {
      r = await (o.fetch ?? fetch)(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined,
                                                  signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new Refused("The tickets can't be reached just now.", 503);
    }
    // T-897: a 422 is PRAXIS's door saying why
    const why = r.status === 422 ? doorSaid(await r.text().catch(() => "")) : null;
    if (!r.ok) throw new Refused(why ?? `The tickets answered ${r.status}.`, r.status >= 500 ? 503 : 502);   // 503: away, and may come back
    const raw = await r.text();
    return (raw.trim() ? JSON.parse(raw) : {}) as T;
  };
}

/** The answering key from ~/.redmine.env (the user, 2026-11-21, by multiple choice: "sessions now, mine later"): the
 *  user's own Redmine account's key, REDMINE_KEY_USER, once they add it; until then the sessions' own, REDMINE_API_KEY
 *  (Claude sessions), the note naming the user either way. */
export function answersEnv(text: string): { url: string; key: string; as: string | null; whose: "user" | "sessions" } | null {
  const env = new Map<string, string>();
  for (const line of text.split("\n")) {
    const m = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trimStart().startsWith("#")) env.set(m[1], m[2].replace(/^(['"])(.*)\1$/, "$2"));
  }
  const url = env.get("REDMINE_URL"), own = env.get("REDMINE_KEY_USER"), sessions = env.get("REDMINE_API_KEY");
  if (!url || !(own || sessions)) return null;
  return own ? { url, key: own, as: env.get("REDMINE_USER_AS") || null, whose: "user" } : { url, key: sessions!, as: null, whose: "sessions" };
}
