// E-179 (the user, 2026-12-26): a chat with somebody from the contacts, or a group text RoverByte is already in (E-181). They need no account. What is said in it reaches them as
// a text from RoverByte's number, saying who speaks, and what they text back comes here while it is open. Hermes sends, checks
// each one against the contacts and SETTINGS: PEOPLE, and keeps their own chat with RoverByte out of it (daemons-hermes, rooms.py).
//   - Only an admin begins one, and it is theirs alone: the site's readers of FIELDS never see that it exists (reader.ts).
//   - A daemon in it speaks only when named, and is given only what a signed-out visitor could read (engine.ts, inRoom).
//   - What the person says is talk: it is kept here, a named daemon answers it, and nothing else ever comes of it.
//   - A text is never sent twice. One that did not go, or may not have, is said so in the chat.
// No number is kept or shown here. Every word DRAFT.
import type { People } from "../../src/people.ts";
import type { Engine } from "./engine.ts";
import type { Comm, Room, Store } from "./store.ts";

const DAY = 24 * 3600_000;
export const GROUP = "group:";
export type Door = Pick<People, "roomSay" | "roomClose" | "roomsHeard">;

export class Rooms {
  private readonly store: Store;
  private readonly engine: Pick<Engine, "inRoom">;
  private readonly door: Door;
  private readonly log: (l: string) => void;
  private readonly now: () => number;
  private readonly lines = new Map<string, Promise<void>>();   // comm -> what is being said in it: one thing at a time, in order
  private asking = false;
  private away = false;
  constructor(store: Store, engine: Pick<Engine, "inRoom">, door: Door, log: (l: string) => void = () => {}, now: () => number = Date.now) {
    this.store = store; this.engine = engine; this.door = door; this.log = log; this.now = now;
    for (const { comm, name } of store.unsent()) this.notice(comm, `FIELDS stopped while a text to ${name} was going. It may not have gone.`);
  }

  /** the owner's own words, already kept in the comm: texted, and then answered by any daemon they name */
  say(comm: Comm, message: number, who: string, text: string): Promise<void> {
    this.store.sending(message);
    return this.next(comm, async () => { if (await this.text(comm, message, who, text)) await this.answer(comm, text); });
  }

  close(comm: Comm, why: "closed" | "quiet" = "closed"): Promise<void> {
    return this.next(comm, async () => {
      const room = this.store.room(comm.id);
      if (!room || room.status === "closed") return;
      if (room.status === "open") await this.door.roomClose(comm.id, why);   // refused: it is still open, and says so
      this.shut(comm.id, why === "quiet" ? `Nothing was said for a day, so this chat with ${room.name} is closed.` : "You closed this chat.");
    });
  }

  /** take what was texted back, and end what is over; called every few seconds */
  async tick(): Promise<void> {
    if (this.asking) return;
    this.asking = true;
    try {
      const open = this.store.openRooms();
      if (!open.length) return;
      const { rooms } = await this.door.roomsHeard(Object.fromEntries(open.map((r) => [r.comm, r.heard])));
      this.away = false;
      for (const r of open) {
        const got = rooms?.[r.comm];
        if (!got) continue;
        const said = this.store.hear(r.comm, got.lines), comm = this.store.whole(r.comm)!;
        for (const text of said) void this.next(comm, () => this.answer(comm, text)).catch(() => {});
        if (!got.open) this.shut(r.comm, got.why === "left" ? (r.card.startsWith(GROUP) ? `${got.by ?? "Somebody"} texted STOP, so this chat is closed.` : `${r.name} left this chat.`) : got.why === "quiet" ? "Nothing was said for a day, so this chat is closed." : "This chat is closed: RoverByte no longer has it open.");
        else if (!said.length && this.now() - r.last > DAY) void this.close(comm, "quiet").catch(() => {});   // tried again at the next
      }
    } catch (e) {
      if (!this.away) this.log(`RoverByte isn't giving what was texted back: ${(e as Error).message}`);
      this.away = true;
    } finally { this.asking = false; }
  }

  /** everything now being said has been said (for the tests) */
  async settled(): Promise<void> { while (this.lines.size) await Promise.allSettled([...this.lines.values()]); }

  private next(comm: Comm, work: () => Promise<void>): Promise<void> {
    const p = (this.lines.get(comm.id) ?? Promise.resolve()).catch(() => {}).then(work);
    this.lines.set(comm.id, p);
    const done = () => { if (this.lines.get(comm.id) === p) this.lines.delete(comm.id); };
    p.then(done, done);
    return p;
  }

  /** one line as a text; false when it did not go */
  private async text(comm: Comm, message: number, who: string, text: string): Promise<boolean> {
    const room = this.store.room(comm.id);
    if (!room) return false;
    try {
      if (room.status === "closed") throw new Error("this chat is closed.");
      const { went } = await this.door.roomSay({ room: comm.id, ...(room.card.startsWith(GROUP) ? { group: room.card.slice(GROUP.length) } : { card: room.card }), who, text, daemons: room.daemons });
      this.store.opened(comm.id);
      if (went !== true) this.notice(comm.id, `That may not have reached ${room.name}. Ask them before you send it again.`);
      return true;
    } catch (e) {
      this.notice(comm.id, `Not sent to ${room.name}: ${(e as Error).message}`);
      if ((e as { status?: number }).status === 410) this.shut(comm.id, "This chat is closed.");
      return false;
    } finally { this.store.sent(message); }
  }

  private async answer(comm: Comm, text: string): Promise<void> {
    if (this.store.room(comm.id)?.status !== "open") return;
    for (const m of await this.engine.inRoom(comm, text)) {
      this.store.sending(m.id);
      if (!(await this.text(comm, m.id, m.from.name, m.text))) return;
    }
  }

  private shut(comm: string, why: string) { if (this.store.shut(comm)) this.notice(comm, why); }
  private notice(comm: string, text: string) { this.store.add(comm, { kind: "notice", id: "fields", name: "FIELDS", species: null }, text); }
}

export type { Room };
