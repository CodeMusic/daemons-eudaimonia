// E-177 (the user, 2026-12-26): SETTINGS: PEOPLE, who the daemons may reach. The list is the Contacts app on the Mac that Hermes
// runs on; Hermes reads it, keeps what an admin narrows, and checks each message as it goes (daemons-hermes, people.py, C-841).
// This only carries the page's questions there, over this machine's own address, with the key Hermes made:
//   ~/.daemons-people.json   {"key": "<32 characters or more>", "url": "http://127.0.0.1:4797"}   mode 0600, read each time
// Numbers and emails come from there masked. No name, number or email is kept or logged here. Every word DRAFT.
import { readFileSync, statSync } from "node:fs";
import { Refused } from "./accounts.ts";

export type Tick = "in" | "start" | "ask";
export type PeopleView = { out: boolean; levels: string[]; groups: { id: string; name: string; people: string[] }[];
  people: ({ id: string; name: string; level: string | null; own: boolean; ways: { way: "text" | "email"; shown: string }[] } & Record<Tick, boolean>)[] };

/** E-184: what waits on the user, told to them by text; `at` in ms */
export type Waits = { key: string; kind: "letters" | "questions"; lane: string; name: string; words: string; at: number; ticket?: string; choices?: string[] };
/** their settings for it: `off` the lanes unticked, `quiet` from and until (hours), `last` the newest text (went null: it may not have arrived) */
export type TextsView = { on: Record<Waits["kind"], boolean>; off: string[]; quiet: [number, number]; most: number; today: number; last: { at: number; went: boolean | null } | null;
  /** E-185: until when, when they texted "quiet today" */ hush?: number | null;
  ways: { id: string; way: "text" | "email"; shown: string; picked: boolean }[] };

const AWAY = "RoverByte isn't answering here, so this can't be shown or changed. It still checks every message itself.";

export class People {
  private readonly file: string;
  constructor(file: string) { this.file = file; }

  private door(): { key: string; url: string } {
    try {
      if (statSync(this.file).mode & 0o077) throw new Error("someone else could read it");
      const { key, url } = JSON.parse(readFileSync(this.file, "utf8"));
      if (typeof key === "string" && key.length >= 32 && /^http:\/\/127\.0\.0\.1:[0-9]{1,5}$/.test(url)) return { key, url };
    } catch { /* said below */ }
    throw new Refused(AWAY, 503);
  }

  private async ask(path: string, body?: unknown, wait = 15_000): Promise<unknown> {
    const { key, url } = this.door();
    let r: Response, v: { error?: unknown };
    try {
      r = await fetch(url + path, { method: body === undefined ? "GET" : "POST", redirect: "error", signal: AbortSignal.timeout(wait),
        headers: { "X-People-Key": key, ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      v = await r.json() as { error?: unknown };
    } catch { throw new Refused(AWAY, 503); }
    if (r.ok) return v;
    if (r.status === 401 || typeof v?.error !== "string") throw new Refused(AWAY, 503);
    throw new Refused(v.error, r.status);
  }

  view() { return this.ask("/people") as Promise<PeopleView>; }

  /** ALL MESSAGES OUT, or one person's ticks. Which it is, and that it is well formed, is Hermes's to say too. */
  set(body: Record<string, unknown>) {
    const { out, id, in: may, start, ask } = body;
    return this.ask("/people/set", out !== undefined ? { out } : { id, in: may, start, ask }) as Promise<PeopleView>;
  }

  /** E-178: may one message go to them now? D-MAIL asks it of every email. */
  may(to: string, how: "in" | "start") { return this.ask("/people/may", { to, how }) as Promise<{ may: boolean; why?: string; wait?: boolean }>; }

  /** the email each picked card is written to: for D-MAIL's server, never a page */
  async emails(ids: string[]): Promise<string[]> {
    const v = await this.ask("/people/emails", { ids }) as { emails?: { email?: unknown }[] };
    return (Array.isArray(v?.emails) ? v.emails : []).map((e) => String(e?.email ?? ""));
  }

  /** E-179: one line of a chat in FIELDS, texted to them. `went` null: it may have gone. Hermes looks for a while, so it is given time */
  roomSay(b: { room: string; card?: string; group?: string; who: string; text: string; daemons: string[] }) { return this.ask("/rooms/say", b, 140_000) as Promise<{ went: boolean | null }>; }
  roomClose(room: string, why: "closed" | "quiet") { return this.ask("/rooms/close", { room, why }, 140_000) as Promise<{ ok: true }>; }
  /** what they texted back, after the last of theirs already taken */
  roomsHeard(rooms: Record<string, number>) {
    return this.ask("/rooms/heard", { rooms }) as Promise<{ rooms: Record<string, { open: boolean; why: string; by?: string; lines: { n: number; who?: string; text: string; at: number }[] }> }>;
  }
  /** E-181: the group texts RoverByte is in, the last used first; it can't begin one. `last` in ms */
  roomGroups() { return this.ask("/rooms/groups", {}, 100_000) as Promise<{ groups: { id: string; name: string; people: string[]; last: number; may: boolean }[] }>; }

  /** E-184: TEXTS TO ME, the user's own settings and one change to them; well formed or not is Hermes's to say */
  texts() { return this.ask("/notices", {}) as Promise<TextsView>; }
  setTexts(body: Record<string, unknown>) {
    const { kind, lane, on, quiet, most, to, hush } = body;
    return this.ask("/notices/set", kind !== undefined ? { kind, on } : lane !== undefined ? { lane, on } : quiet !== undefined ? { quiet } : most !== undefined ? { most } : hush !== undefined ? { hush } : { to }) as Promise<TextsView>;
  }
  tell(items: Waits[]) { return this.ask("/notices/tell", { items }, 140_000) as Promise<{ sent: boolean }>; }

  /** A real card, made in the Contacts app: which may first ask the person at that Mac, so it is given a minute. */
  add(body: Record<string, unknown>) { return this.ask("/people/add", { name: body.name, level: body.level, ways: body.ways }, 75_000) as Promise<{ ok: true }>; }
}
