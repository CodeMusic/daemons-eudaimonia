// E-66, T-785: /play's ROOMS -- made by someone allowed, joined by anyone with the code, live in every browser in them.
// The rules are play.ts's. A room is kept in memory and in one file, so a restart does not end a retro; the file goes when
// the room ends, and everything goes 30 minutes after that, or 24 hours after anyone last did anything. The log never
// holds a room's words or its code.
//
//   POST /api/play {kind, title?, deck?, auto?, names?}   (an admin, or a HOST account) a room; its maker is in it
//   GET  /api/play/<CODE>          what kind it is, and whether this browser is in it
//   POST /api/play/<CODE>/join {name}                     a pass for this room alone, as a cookie only it is sent
//   GET  /api/play/<CODE>/live     this person's view, again at every change (server-sent events)
//   GET  /api/play/<CODE>/view     the same, once: for a browser whose network holds the stream back
//   POST /api/play/<CODE>/do {do, ...}                    one thing done (play.ts)
//   GET  /api/play/<CODE>/file     all of it, as Markdown
import type { IncomingMessage, ServerResponse } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Account, Refused } from "./accounts.ts";
import type { Linear } from "./linear.ts";
import { addTickets, linearRoute, retroTicket, saveNumber, sendRetro } from "./play_linear.ts";
import { CODE, isKind, type Item, type Kept, NAMES, type Person, Room } from "./play.ts";

export const IDLE_MS = 24 * 60 * 60_000, ENDED_MS = 30 * 60_000, ROOMS_MOST = 20, WRONG_MOST = 10, WRONG_MS = 15 * 60_000;
const COOKIE = "eudaimonia-play", STREAMS_MOST = 4, POLLED_MS = 15_000, GRACE_MS = 4_000, BEAT_MS = 20_000;
const sha = (s: string) => createHash("sha256").update(s).digest("base64url");
type Stream = { person: string; res: ServerResponse };
export type Asked = { req: IncomingMessage; res: ServerResponse; path: string; method: string; body: Record<string, unknown>;
                      account: Account | null; /** E-66: a lane, by its own Redmine key (DAEMONS' tools/retro.py) */ lane?: string | null; client: string; secure: string; cookie: (name: string) => string | null;
                      json: (v: unknown, status?: number) => void; headers: Record<string, string> };

export const mayHost = (a: Account | null) => !!a && a.kind === "person" && (a.admin || !!a.host);

export class Play {
  private readonly rooms = new Map<string, Room>();
  private readonly streams = new Map<string, Set<Stream>>();
  private readonly polled = new Map<string, number>();   // a person whose browser asks instead of listening
  private readonly wrong = new Map<string, number[]>();
  private readonly due = new Set<string>();
  private readonly o: { dir: string | null; /** where an invitation points: https://name/play/ */ link?: string | null; linear?: Linear | null; now?: () => number; log?: (l: string) => void };
  private readonly timers: NodeJS.Timeout[] = [];

  constructor(o: { dir: string | null; /** where an invitation points: https://name/play/ */ link?: string | null; linear?: Linear | null; now?: () => number; log?: (l: string) => void }) {
    this.o = o;
    if (o.dir) {
      mkdirSync(o.dir, { recursive: true, mode: 0o700 });
      for (const f of readdirSync(o.dir)) {
        if (!f.endsWith(".json")) continue;
        try {
          const kept = JSON.parse(readFileSync(join(o.dir, f), "utf8")) as Kept;
          if (CODE.test(kept.code) && isKind(kept.kind) && Array.isArray(kept.people)) {
            for (const i of kept.plan?.items ?? []) if (i.saved?.state === "saving") i.saved = { state: "failed", why: "It was interrupted." };
            this.rooms.set(kept.code, new Room(kept));
          }
        } catch { /* a file half written: that room is lost, and its host's browser has a copy */ }
      }
    }
    this.sweep();
    this.timers.push(setInterval(() => this.sweep(), 60_000).unref(), setInterval(() => this.beat(), BEAT_MS).unref());
  }
  close() { this.timers.forEach(clearInterval); for (const s of this.streams.values()) for (const x of s) x.res.end(); }
  get count() { return this.rooms.size; }
  private now() { return (this.o.now ?? Date.now)(); }

  /** erase what is over */
  sweep() {
    const t = this.now();
    for (const [code, r] of this.rooms)
      if (r.kept.ended !== null ? t - r.kept.ended > ENDED_MS : t - r.kept.touched > IDLE_MS) this.erase(code);
    for (const [k, at] of this.polled) if (t - at > POLLED_MS) this.polled.delete(k);
    for (const [k, l] of this.wrong) if (l.every((x) => t - x > WRONG_MS)) this.wrong.delete(k);
    for (const r of this.rooms.values()) if (r.settle(this.online(r.kept.code), t)) this.changed(r);
  }
  private erase(code: string) {
    this.rooms.delete(code);
    this.forget(code);
    for (const s of this.streams.get(code) ?? []) { s.res.write("event: gone\ndata: {}\n\n"); s.res.end(); }
    this.streams.delete(code);
  }
  private file(code: string) { return join(this.o.dir!, `${code}.json`); }
  private forget(code: string) { if (this.o.dir) for (const f of [this.file(code), this.file(code) + ".tmp"]) rmSync(f, { force: true }); }
  private save(r: Room) {
    if (!this.o.dir || !this.rooms.has(r.kept.code)) return;
    if (r.kept.ended !== null) return this.forget(r.kept.code);
    const f = this.file(r.kept.code);
    writeFileSync(f + ".tmp", JSON.stringify(r.kept), { mode: 0o600 });
    renameSync(f + ".tmp", f);
  }

  private online(code: string): Set<string> {
    const t = this.now(), out = new Set([...(this.streams.get(code) ?? [])].map((s) => s.person));
    for (const p of this.rooms.get(code)?.kept.people ?? []) if (t - (this.polled.get(p.id) ?? 0) <= POLLED_MS) out.add(p.id);
    return out;
  }
  private send(s: Stream, r: Room, online: Set<string>) { s.res.write(`data: ${JSON.stringify(r.view(s.person, online, this.now()))}\n\n`); }
  /** everyone in a room is told, once for however much changed at once */
  private changed(r: Room) {
    const code = r.kept.code;
    if (this.due.has(code)) return;
    this.due.add(code);
    setTimeout(() => {
      this.due.delete(code);
      try { this.save(r); } catch (e) { this.o.log?.(`play: a room could not be kept (${(e as Error).message})`); }
      const online = this.online(code);
      for (const s of [...(this.streams.get(code) ?? [])]) {
        if (r.person(s.person)) this.send(s, r, online);
        else { s.res.write("event: gone\ndata: {}\n\n"); s.res.end(); }
      }
    }, 30).unref();
  }
  private beat() { for (const l of this.streams.values()) for (const s of l) s.res.write(": here\n\n"); }

  private room(code: string, client: string): Room {
    const t = this.now(), recent = (this.wrong.get(client) ?? []).filter((x) => t - x < WRONG_MS);
    const r = CODE.test(code) ? this.rooms.get(code) : undefined;
    if (recent.length >= WRONG_MOST) throw new Refused("Too many wrong codes. Wait a quarter of an hour and try again.", 429);
    if (r) return r;   // a right code is never counted, so a whole office can join from one address
    this.wrong.set(client, [...recent, t]);
    throw new Refused("No session has that code. It may be over.", 404);
  }

  private number(r: Room, item: Item, estimate?: string) {
    saveNumber(this.o.linear ?? null, r, item, () => this.changed(r), estimate).catch((e) => this.o.log?.(`play: a number was not saved (${(e as Error).name})`));
  }
  private async linear(q: Asked, r: Room) {
    const l = this.o.linear, p = r.kept.plan, b = q.body;
    if (!l) throw new Refused("Linear is not set up on this site.", 409);
    switch (b.do) {
      case "add": await addTickets(l, r, b.keys); break;
      case "cycle": {
        const team = p?.teams && typeof b.team === "string" && Object.hasOwn(p.teams, b.team) ? p.teams[b.team] : null;
        if (!team || (b.cycle && !team.cycles.some((c) => c.id === b.cycle))) throw new Refused("No such cycle.", 404);
        team.cycle = b.cycle ? String(b.cycle) : null;
        break;
      }
      case "save": {
        const item = p?.items.find((i) => i.id === b.id);
        if (!item?.ticket) throw new Refused("No such ticket.", 404);
        if (b.estimate !== undefined && (typeof b.estimate !== "string" || !/^\d{1,4}$/.test(b.estimate))) throw new Refused("Type a whole number.");
        this.number(r, item, b.estimate);
        break;
      }
      case "plan": return retroTicket(r, b);
      case "send": return sendRetro(l, r, b);
      default: throw new Refused("No such thing to do.");
    }
    r.kept.touched = this.now();
    this.changed(r);
    return { ok: true };
  }

  async route(q: Asked): Promise<void> {
    const { method, path, body, account, json } = q, t = this.now();
    if (path === "/api/play" && method === "GET") return json({ mayHost: mayHost(account), names: NAMES });
    if (path === "/api/play" && method === "POST") {
      // the daemons' own retros: lane ops makes the rooms, and any lane joins one
      if (q.lane && (q.lane !== "ops" || body.kind === "gameplan")) throw new Refused("Only channel ops makes a room, and only for a retro.", 403);
      if (!account && !q.lane) throw new Refused("Sign in first.", 401);
      if (!q.lane && !mayHost(account)) throw new Refused("Ask an admin to let you start a session.", 403);
      if (!isKind(body.kind)) throw new Refused("Choose what to play.");
      if (this.rooms.size >= ROOMS_MOST) throw new Refused("There are too many sessions open. End one first.", 409);
      const owner = q.lane ? `lane:${q.lane}` : account!.id;
      let r = Room.make(body.kind, owner, body, t);
      while (this.rooms.has(r.kept.code)) r = Room.make(body.kind, owner, body, t);
      this.rooms.set(r.kept.code, r);
      this.enter(q, r, r.join(body.name || account?.alias || account?.name || "The host", "", t));
      this.o.log?.(`play: ${account?.name ?? owner} started ${NAMES[body.kind]}`);
      return json({ code: r.kept.code }, 201);
    }
    const li = /^\/api\/play\/linear(?:\/(connect|back|forget|teams|projects|find))?$/.exec(path);
    if (li) {
      if (!account) throw new Refused("Sign in first.", 401);
      if (!mayHost(account)) throw new Refused("Only someone who may start a session connects Linear.", 403);
      if (method !== (li[1] ? "POST" : "GET")) throw new Refused("Nothing here.", 404);
      return json(await linearRoute(this.o.linear ?? null, account, li[1] ?? "", body));
    }
    const m = /^\/api\/play\/([A-Za-z0-9]{6})(?:\/(join|live|view|do|file|linear))?$/.exec(path);
    if (!m) throw new Refused("Nothing here.", 404);
    const r = this.room(m[1], q.client), k = r.kept, what = m[2] ?? "", pass = q.cookie(COOKIE), me = pass ? r.byPass(sha(pass)) : null;
    const owns = !q.lane && !!account && account.id === k.owner && mayHost(account);
    if (!what && method === "GET") return json({ code: k.code, kind: k.kind, name: NAMES[k.kind], title: k.title, ended: k.ended !== null, in: !!me, owns, link: this.o.link ? this.o.link + k.code : null });
    if (what === "join" && method === "POST") {
      if (me) return json({ ok: true });
      const host = owns ? r.person(k.host) : null;   // its host, on another machine: the same person
      const person = host ?? r.join(body.name, "", t);
      if (!q.lane && mayHost(account)) person.signed = true;   // T-801: retro.py lets only such a person run the daemons' room
      this.enter(q, r, person);
      return json({ ok: true });
    }
    if (!me) throw new Refused("Join it first.", 401);
    if (what === "do" && method === "POST") {
      const on = k.plan?.at;
      r.act(me.id, body, this.online(k.code), t);
      const item = body.do === "accept" ? k.plan?.items.find((i) => i.id === on) : null;
      if (item?.ticket) this.number(r, item);
      this.changed(r);
      return json({ ok: true });
    }
    if (what === "linear" && method === "POST") {
      if (!owns) throw new Refused("Sign in as whoever started it.", 403);
      return json(await this.linear(q, r));
    }
    if (what === "view" && method === "GET") {
      const was = this.online(k.code).has(me.id);
      this.polled.set(me.id, t);
      if (!was) this.changed(r);
      return json(r.view(me.id, this.online(k.code), t));
    }
    if (what === "file" && method === "GET") {
      if (k.ended === null && me.id !== k.host) throw new Refused("It can be downloaded when it ends.", 409);
      q.res.writeHead(200, { ...q.headers, "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-store",
                             "Content-Disposition": `attachment; filename="${k.kind}-${new Date(k.made).toISOString().slice(0, 10)}.md"` });
      q.res.end(r.file(me.id, t));
      return;
    }
    if (what === "live" && method === "GET") return this.listen(q, r, me);
    throw new Refused("Nothing here.", 404);
  }

  private enter(q: Asked, r: Room, p: Person) {
    const pass = randomBytes(32).toString("base64url");
    p.pass = sha(pass);
    q.res.setHeader("Set-Cookie", `${COOKIE}=${pass}; HttpOnly; SameSite=Strict; Path=/api/play/${r.kept.code}; Max-Age=${IDLE_MS / 1000}${q.secure}`);
    this.changed(r);
  }

  private listen(q: Asked, r: Room, me: Person) {
    const code = r.kept.code, all = this.streams.get(code) ?? new Set<Stream>(), s = { person: me.id, res: q.res };
    this.streams.set(code, all);
    const mine = [...all].filter((x) => x.person === me.id);
    if (mine.length >= STREAMS_MOST) { mine[0].res.end(); all.delete(mine[0]); }
    q.res.writeHead(200, { ...q.headers, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" });
    all.add(s);
    this.send(s, r, this.online(code));
    this.changed(r);
    q.res.on("close", () => {
      all.delete(s);
      // a refresh comes straight back: only after a moment is a person gone
      setTimeout(() => {
        if (this.rooms.get(code) !== r) return;
        r.settle(this.online(code), this.now());
        this.changed(r);
      }, GRACE_MS).unref();
    });
  }
}
