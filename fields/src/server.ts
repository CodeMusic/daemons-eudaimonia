// Fields' pages and API. Signed in means signed in to EUDAIMONIA: a cookie belongs to a host and not a port, so the one
// EUDAIMONIA sets reaches Fields on the same machine, and Fields asks EUDAIMONIA whose it is. A comm is its maker's alone.
//   GET  /api/me      GET /api/roster      GET /api/comms      POST /api/comms {members: [lane], name?, entangled?}
//   GET  /api/comms/<id>/messages?after=N  -> {messages, thinking}      POST the same {text} -> 202, the answers follow
//   GET  /api/comms/people  whom a chat by text may be with; POST /api/comms {person: card, or group: id, members?}; POST /api/comms/<id>/close   (E-179)
//   POST /api/turn {lane | field | all: true, text}  -> {answers: [{lane, name, text}]}   C-767: said by text, and waited for
//   RoverByte sends X-Text-Key, on this machine, for what the project lead texted: /api/roster, /api/turn, and in
//   D-Mail a letter sent {to, subject, body}, one read {do: "letter", id}, or one answered {re: id, body}   (E-185)
//   POST /api/comms/<id>/drafts/<message>  {do: "drop"} | {do: "send", emails, subject, body, include}   (T-793)
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import type { DMail } from "./dmail/routes.ts";
import { Refused as DMailRefused } from "./dmail/letters.ts";
import type { Engine } from "./engine.ts";
import { type Account, byText, type Eudaimonia, isText, Unreachable } from "./eudaimonia.ts";
import { allowed, ourHost, proxied } from "../../src/reach.ts";
import { GROUP, type Rooms } from "./rooms.ts";
import type { Book } from "./dmail/book.ts";
import type { Store } from "./store.ts";

class Refused extends Error { readonly status: number; constructor(m: string, status = 400) { super(m); this.status = status; } }
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
const HEADERS = { "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
                  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const LOCAL = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]), BY_TEXT = new Set(["GET /api/roster", "POST /api/turn", "POST /api/dmail"]);   // C-767
const TEXT_MOST = 4000, BODY_MOST = 16 * 1024, NAME_MOST = 60, TURNS_MOST = 2, COMMS_MOST = 60;

export function makeServer(o: { store: Store; eud: Eudaimonia; engine: Engine; dmail?: DMail; rooms?: Rooms; contacts?: Book; web: string; signIn: number; log?: (l: string) => void }): Server {
  return createServer(async (req, res) => {
    if (!allowed(req.socket.remoteAddress) || !ourHost(req.headers.host)) { res.writeHead(403, HEADERS).end("not an address of this site's\n"); return; }
    try { await route(req, res); } catch (e) {
      if (e instanceof Refused || e instanceof DMailRefused) return json(res, { error: e.message }, e.status);
      if (e instanceof Unreachable) return json(res, { error: e.message }, 502);
      o.log?.(`${req.method} ${req.url}: ${(e as Error).stack}`);
      json(res, { error: "Something went wrong on the server." }, 500);
    }
  });

  async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://fields"), path = url.pathname, method = req.method ?? "GET";
    if (method !== "GET" && method !== "POST") throw new Refused("Not that.", 405);
    if (!path.startsWith("/api/")) return page(res, path);
    // D-Mail, as a lane: its key is not a browser's, so there is no page for it to come from
    const key = req.headers["x-redmine-key"];
    if (o.dmail && path === "/api/dmail" && key !== undefined) return json(res, await o.dmail.asLane(String(key), method, () => body(req)));
    const textKey = req.headers["x-text-key"], texted = textKey !== undefined;
    if (texted) {
      if (!LOCAL.has(req.socket.remoteAddress ?? "") || proxied(req.headers)) throw new Refused("Not from here.", 403);
      if (!BY_TEXT.has(`${method} ${path}`)) throw new Refused("That is not done by text.", 403);
    } else if (path === "/api/turn") throw new Refused("Nothing here.", 404);
    if (method === "POST" && !texted) {
      let from = ""; try { from = new URL(req.headers.origin ?? "").host; } catch { /* none */ }
      if (!from || from !== req.headers.host) throw new Refused("Not from a page of this site's.", 403);
      if (!/^application\/json\b/.test(req.headers["content-type"] ?? "")) throw new Refused("Send JSON.", 415);
    }
    const cookie = texted ? byText(String(textKey)) : cookieOf(req), me = await o.eud.who(cookie);
    if (texted && !me?.admin) throw new Refused("That key opens nothing here.", 401);
    if (texted && path === "/api/dmail") return json(res, await sent(me!, cookie!, await body(req)));
    if (texted && path === "/api/turn") return json(res, await turn(me!, cookie!, await body(req)));
    if (path === "/api/me") return json(res, { account: me && { id: me.id, name: me.name, admin: me.admin, level: me.level ?? null }, signIn: o.signIn });
    if (method === "POST" && me?.level === "observer") throw new Refused("An observer looks, and changes nothing.", 403);   // E-78
    if (o.dmail && path === "/api/dmail/people" && method === "GET") return json(res, await o.dmail.people(me));
    if (o.dmail && path === "/api/dmail") return json(res, await o.dmail.asUser(me, method, () => body(req), async () => (await o.eud.roster(cookie!)).map((e) => e.lane)));
    if (!me || !cookie) throw new Refused("Sign in to EUDAIMONIA first.", 401);
    if (path === "/api/roster") return json(res, { roster: await o.eud.roster(cookie) });
    if (path === "/api/comms" && method === "GET") {
      if (me.level !== "observer") o.store.make({ owner: me.id, name: "Unified Field", kind: "unified", members: [], entangled: true });
      return json(res, { comms: o.store.list(me.id) });
    }
    if (path === "/api/comms/people" && method === "GET") return json(res, await reachable(me));
    if (path === "/api/comms") {
      if (!me.admin && o.store.list(me.id).length >= COMMS_MOST) throw new Refused(`That is too many comms: ${COMMS_MOST} at most.`, 409);   // E-78
      const b = await body(req), roster = await o.eud.roster(cookie);
      const whom = b.person || b.group ? await reachable(me) : null, person = b.person ? whom!.people.find((p) => p.id === b.person) : b.group ? whom!.groups.find((g) => g.id === b.group) : null;
      if (whom && !person?.may) throw new Refused(person ? `${person.name} can't be texted now: see SETTINGS: PEOPLE.` : b.person ? "That person isn't in the contacts now." : whom.groupsWhy ?? "RoverByte isn't in that group now.", 409);
      const lanes = [...new Set(Array.isArray(b.members) ? b.members.map(String) : [])];
      const es = lanes.map((l) => roster.find((e) => e.lane === l) ?? (() => { throw new Refused(`No daemon holds the channel ${l.slice(0, 20)}.`); })());
      if (!es.length && !person) throw new Refused("Choose at least one daemon.");
      const across = new Set(es.map((e) => e.field)).size > 1;
      if (across && b.entangled !== true) throw new Refused("Those daemons are in different Fields: turn on Entangled Fields Comms.");
      const name = (typeof b.name === "string" && b.name.trim()) || es.map((e) => e.name).join(" · ");
      if (person) {
        const comm = o.store.makeRoom({ owner: me.id, name: ((typeof b.name === "string" && b.name.trim()) || [person.name, ...es.map((e) => e.name)].join(" · ")).slice(0, NAME_MOST), members: lanes, entangled: across },
          { card: b.person ? person.id : GROUP + person.id, name: person.name, daemons: es.map((e) => e.name) });
        return json(res, { comm });
      }
      return json(res, { comm: o.store.make({ owner: me.id, name: name.slice(0, NAME_MOST), kind: es.length === 1 ? "direct" : "group", members: lanes, entangled: across }) });
    }
    const dr = method === "POST" && /^\/api\/comms\/([0-9a-f-]{36})\/drafts\/(\d{1,12})$/.exec(path);
    if (dr) return json(res, { draft: await draft(me, cookie, dr[1], Number(dr[2]), await body(req)) });
    const shut = method === "POST" && /^\/api\/comms\/([0-9a-f-]{36})\/close$/.exec(path);
    if (shut) {
      const c = o.store.of(shut[1], me.id);
      if (!o.rooms || c?.kind !== "people") throw new Refused("No such chat of yours.", 404);
      await o.rooms.close(c);   // whoever began it, though an admin no longer
      return json(res, { comm: o.store.of(c.id, me.id) });
    }
    const at = /^\/api\/comms\/([0-9a-f-]{36})\/messages$/.exec(path);
    if (!at) throw new Refused("Nothing here.", 404);
    const comm = o.store.of(at[1], me.id);
    if (!comm) throw new Refused("No such comm of yours.", 404);
    if (method === "GET") {
      // read before the messages: a turn that ends between the two leaves one more poll, never a lost answer
      const thinking = o.engine.thinking(comm.id);
      return json(res, { thinking, ...(comm.room ? { room: comm.room } : {}), messages: o.store.read(comm.id, Math.max(0, Number(url.searchParams.get("after")) || 0))
        .map((m) => (m.from.kind === "person" && m.from.id === me.id ? { ...m, from: { ...m.from, name: me.name } } : m)) });   // E-128: by what they are called now
    }
    const b = await body(req), text = typeof b.text === "string" ? b.text.trim() : "";
    if (!text) throw new Refused("Say something.");
    if (text.length > TEXT_MOST) throw new Refused(`That is too long: ${TEXT_MOST} characters at most.`, 413);
    if (comm.kind === "people") {
      if (!o.rooms || !me.admin) throw new Refused("Only an admin texts people from here.", 403);
      if (comm.room?.status === "closed") throw new Refused("This chat is closed. Start a new one with New comm.", 409);
      const message = o.store.add(comm.id, { kind: "person", id: me.id, name: me.name, species: null }, text);
      void o.rooms.say(comm, message.id, me.name, text).catch((e) => o.log?.(`a chat by text: ${(e as Error).message}`));
      return json(res, { message }, 202);
    }
    if (o.engine.thinking(comm.id) !== null) throw new Refused("Someone is still answering here.", 409);
    if (!me.admin && o.store.list(me.id).filter((c) => o.engine.thinking(c.id) !== null).length >= TURNS_MOST) throw new Refused("Daemons are still answering you elsewhere. Wait for one to finish.", 409);   // E-78
    const message = o.store.add(comm.id, { kind: "person", id: me.id, name: me.name, species: null }, text);
    void o.engine.turn(comm, text, cookie, me.admin === true && o.dmail?.email === true, !me.admin);
    return json(res, { message }, 202);
  }

  /** E-179: whom an admin may begin a chat by text with */
  async function reachable(me: Account) {
    if (!me.admin || !o.rooms || !o.contacts) throw new Refused("Only an admin texts people from here.", 403);
    return o.contacts.texts();
  }

  /** C-767: a letter from the project lead to one daemon, or (E-185) one from a daemon read, or answered. Never an email. */
  async function sent(me: Account, cookie: string, b: Record<string, unknown>) {
    if (!o.dmail) throw new Refused("There is no D-Mail here.", 503);
    if (b.do === "letter") {
      const l = o.dmail.letters.reached(b.id);
      o.dmail.letters.seen(l.id);
      return { letter: { id: l.id, from: l.from, subject: l.subject, body: l.body } };
    }
    if (b.re !== undefined) {
      await o.dmail.asUser(me, "POST", async () => ({ do: "send", re: o.dmail!.letters.reached(b.re).id, body: b.body }), async () => []);   // to its daemon alone
      return { ok: true };
    }
    await o.dmail.asUser(me, "POST", async () => ({ do: "send", to: b.to, subject: b.subject, body: b.body }), async () => (await o.eud.roster(cookie)).map((e) => e.lane));
    return { ok: true };
  }

  /** C-767: one turn by text, in the comm the lead would have open here, its answers waited for */
  async function turn(me: Account, cookie: string, b: Record<string, unknown>) {
    const text = typeof b.text === "string" ? b.text.trim() : "";
    if (!text || text.length > TEXT_MOST) throw new Refused(`Say something, in ${TEXT_MOST} characters at most.`);
    const roster = await o.eud.roster(cookie), all = b.all === true;
    const es = all ? roster : typeof b.field === "string" ? roster.filter((e) => e.field === b.field) : roster.filter((e) => e.lane === b.lane);
    if (!es.length) throw new Refused("No daemon there.", 404);
    const members = all ? [] : es.map((e) => e.lane).sort(), kind = all ? "unified" as const : es.length === 1 ? "direct" as const : "group" as const;
    const name = all ? "Unified Field" : typeof b.field === "string" ? es[0].field : es[0].name;
    const had = kind === "group" ? o.store.list(me.id).find((c) => c.kind === "group" && c.name === name && JSON.stringify([...c.members].sort()) === JSON.stringify(members)) : null;
    const comm = had ?? o.store.make({ owner: me.id, name, kind, members, entangled: all, via: "text" });
    if (o.engine.thinking(comm.id) !== null) throw new Refused("Someone is still answering there.", 409);
    const m = o.store.add(comm.id, { kind: "person", id: me.id, name: me.name, species: null }, text);
    await o.engine.turn(comm, text, cookie);   // no email is drafted by text
    return { answers: o.store.read(comm.id, m.id).filter((x) => x.from.kind !== "person").map((x) => ({ lane: x.from.kind === "daemon" ? x.from.id : null, name: x.from.name, text: x.text })) };
  }

  /** an admin's click on a draft. Whoever it goes to was in their own message: the page may leave one out, never add one. */
  async function draft(me: Account, cookie: string, id: string, message: number, b: Record<string, unknown>) {
    const comm = o.store.of(id, me.id), m = comm && o.store.one(comm.id, message), d = m?.draft;
    if (!me.admin || !o.dmail) throw new Refused("Email is the project lead's.", 403);
    if (!comm || !m || !d) throw new Refused("No such draft of yours.", 404);
    if (b.do === "drop") { if (!o.store.turnDraft(m.id, "open", "dropped")) throw new Refused("That draft is closed.", 409); }
    else if (b.do === "send") {
      const emails = Array.isArray(b.emails) ? b.emails.map(String) : [];
      if (!emails.length || emails.some((e) => !d.emails.includes(e))) throw new Refused("It can go only to people you named.");
      const words = { subject: String(b.subject ?? "").trim(), body: String(b.body ?? "").trim() };
      const lanes = b.include === true ? (await o.eud.roster(cookie)).map((e) => e.lane) : [];   // read before it is claimed
      if (!o.store.turnDraft(m.id, "open", "sent", words)) throw new Refused("That draft is closed.", 409);
      try { await o.dmail.write(lanes, { emails, to: b.include === true ? m.from.id : "", ...words }); }
      catch (e) { o.store.turnDraft(m.id, "sent", "open", { subject: d.subject, body: d.body }); throw e; }   // refused, so nothing was queued
    } else throw new Refused("Send it or drop it.");
    return o.store.one(comm.id, m.id)!.draft;
  }

  async function page(res: ServerResponse, path: string): Promise<void> {
    if (/^\/sprite\/\d{1,4}\.png$/.test(path) || path === "/art/player.png") {
      const r = await o.eud.raw(path);
      res.writeHead(r.ok ? 200 : 404, { ...HEADERS, "Content-Type": "image/png", "Cache-Control": "max-age=3600" }).end(r.ok ? Buffer.from(await r.arrayBuffer()) : undefined);
      return;
    }
    const name = path === "/" ? "index.html" : path.slice(1), file = join(o.web, name);
    if (!/^[a-z]+\.(html|js|css)$/.test(name) || !existsSync(file)) { res.writeHead(404, HEADERS).end("nothing here\n"); return; }
    res.writeHead(200, { ...HEADERS, "Content-Type": TYPES[extname(file)], "Cache-Control": "no-cache" }).end(readFileSync(file));
  }
}

function cookieOf(req: IncomingMessage): string | null {
  for (const p of (req.headers.cookie ?? "").split(";")) {
    const [k, ...v] = p.trim().split("=");
    if (k === "eudaimonia" && v.length) try { const c = decodeURIComponent(v.join("=")); return isText(c) ? null : c; } catch { return null; }
  }
  return null;
}
async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  let s = "";
  req.setEncoding("utf8");
  for await (const c of req) { s += c; if (s.length > BODY_MOST) throw new Refused("Too much.", 413); }
  try { const v = JSON.parse(s); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { throw new Refused("That is not JSON."); }
}
function json(res: ServerResponse, v: unknown, status = 200) {
  res.writeHead(status, { ...HEADERS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }).end(JSON.stringify(v));
}
