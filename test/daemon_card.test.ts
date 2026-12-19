// E-133: one daemon's card on THE ALMANAC: what it serves, its pace, and what it has shared. An admin's, and no ranking in it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Fields } from "../src/company.ts";
import { comms, letters, pace, serves, sharedBy } from "../src/daemon_card.ts";
import { Goals } from "../src/goals.ts";
import type { Ticket } from "../src/redmine.ts";
import { makeServer } from "../src/server.ts";
import { otherEnd, paceRows, toWhom } from "../web/daemon_card.js";

const AT = "2026-12-18T00:00:00Z";
const t = (id: string, status: string, o: Partial<Ticket> = {}): Ticket =>
  ({ id, project: "daemons", title: id, status, lane: "game", updated: AT, closed: status === "Done" ? AT : null, ...o }) as Ticket;

test("what it serves: its own tickets by Campaign in the user's order, and those that serve none", () => {
  const g = new Goals(null, () => Date.parse("2026-12-18T12:00:00Z"));
  g.act({ do: "add", title: "First", horizon: "short" }); g.act({ do: "add", title: "Second", horizon: "long" }); g.act({ do: "add", title: "Untouched", horizon: "long" });
  const s = serves("game", [t("T-1", "Done", { goal: "G-2" }), t("T-2", "In progress", { goal: "G-1" }), t("T-3", "Backlog", { goal: "G-1" }), t("T-4", "Done"), t("T-5", "Done", { goal: "G-1", lane: "art" }),
    t("T-6", "Cancelled", { goal: "G-1", closed: AT }), t("T-7", "Backlog", { counts: false })], g);
  assert.deepEqual(s.campaigns.map((c) => [c.id, c.title, c.closed, c.working, c.open]), [["G-1", "First", 0, 1, 2], ["G-2", "Second", 1, 0, 0]]);
  assert.deepEqual([s.none.closed, s.none.open, s.all.total], [1, 0, 4]);
});

const m = (n: number, o = {}) => ({ phrase: { count: n }, sustain: { hours: 2 }, chord: { mean: 3, most: 4, dial: 2, over: true }, echoes: { count: 1, share: 0.5 }, response: { hours: null }, rests: { count: 0, tickets: [] }, ...o });
const view = (cycle: string, cycles: string[], lanes: object) => ({ cycles, cycle, numbers: { cycle, final: false, at: AT, lanes }, liner: null, revolution: [] }) as never;

test("its pace: this cycle's numbers with the last cycle's beside them, and a gap where there was none", () => {
  const p = pace("game", (c) => (c === "R1C2F" ? view("R1C2F", [], { game: m(9) }) : view("R1C3H", ["R1C3H", "R1C2F"], { game: m(4) })))!;
  assert.deepEqual([p.cycle, p.final, p.before, p.now.phrase, p.last?.phrase, p.now.chord, p.dial, p.now.response], ["R1C3H", false, "R1C2F", 4, 9, 3, 2, null]);
  assert.equal(pace("art", () => view("R1C3H", ["R1C3H"], { game: m(4) })), null);
  const alone = pace("game", () => view("R1C3H", ["R1C3H"], { game: m(4) }))!;
  assert.deepEqual([alone.before, alone.last], [null, null]);
  assert.deepEqual(paceRows(p).map((r: string[]) => r.slice(0, 3))[0], ["PHRASE", "4", "9"]);
  assert.equal(paceRows(p).find((r: string[]) => r[0] === "RESPONSE")![1], "-");
  assert.equal(paceRows(alone)[0][2], "-");
});

test("what it shared: only its own, only what reaches someone else, newest first; the rest is a number", () => {
  const org = { kind: "org", id: "", edit: false } as const;
  const row = (handle: string, maker: string, made: string, w: object[]) => ({ handle, title: handle, maker, made, with: w });
  const s = sharedBy("game", { doc: [row("DOC-1", "agent:game", "2026-12-01", [org]), row("DOC-2", "agent:game", "2026-12-02", []), row("DOC-3", "agent:art", "2026-12-03", [org])],
                               file: [row("FILE-4", "agent:game", "2026-12-04", [org])] } as never);
  assert.deepEqual(s.shared.map((x) => [x.kind, x.handle, x.with.length]), [["file", "FILE-4", 1], ["doc", "DOC-1", 1]]);
  assert.equal(s.kept, 1);
});

test("its letters, each once, with no person's address; its conversations, and the one with everyone", () => {
  const l = (id: number, from: string | null, to: string | null, o = {}) => ({ id, from, to, up: false, kind: "request", subject: `s${id}`, body: "the words", at: `2026-12-0${id}`, status: "held", ...o });
  const mail = { inbox: [l(1, "game", null)], company: [l(2, "game", "art"), l(3, "hub", "art"), l(4, "game", null, { up: true }), l(5, "art", "game")], email: [l(1, "game", null), l(6, "someone@example.com", "game")], sent: [l(7, null, "game")] };
  const got = letters("game", mail);
  assert.deepEqual(got.map((x) => [x.id, x.wrote, x.others[0]]), [[7, false, "user"], [6, false, "email"], [5, false, "art"], [4, true, "conductor"], [2, true, "art"], [1, true, "user"]]);
  assert.doesNotMatch(JSON.stringify(got), /example\.com|the words/);
  const many = letters("ops", { company: ["art", "hub", "app", "docs"].map((to, i) => l(5, "ops", to, { id: 20 + i, subject: "All of you" })) });
  assert.deepEqual(many.map((x) => [x.subject, toWhom(x.others, {})]), [["All of you", "4 daemons"]]);
  assert.equal(toWhom(["art", "user"], { art: "RILLE" }), "RILLE, you");
  assert.deepEqual(letters("game", { error: "x" }), []);
  assert.deepEqual(comms("game", { comms: [{ name: "Unified Field", kind: "unified", members: [], made: AT }, { name: "Two", kind: "group", members: ["art", "game"], made: AT }, { name: "Art", kind: "direct", members: ["art"], made: AT }] })
    .map((c) => [c.name, c.kind]), [["Unified Field", "unified"], ["Two", "group"]]);
  assert.deepEqual(["user", "email", "conductor", "art"].map((x) => otherEnd(x, { art: "RILLE" })), ["you", "someone by email", "its Conductor", "RILLE"]);
});

test("GET /api/daemon: an admin who is a person, and no one else; without Fields the rest still comes", async () => {
  const root = mkdtempSync(join(tmpdir(), "eud-card-")), accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  await accounts.changePassword(admin, "admin", "the lead's own long password");
  const agent = await accounts.make(admin, "game", "agent"), goals = new Goals(null);
  goals.act({ do: "add", title: "Ship the slice", horizon: "short" });
  let up = true;
  const fields = createServer((q, r) => { r.writeHead(up ? 200 : 500, { "content-type": "application/json" })
    .end(JSON.stringify(q.url === "/api/comms" ? { comms: [{ name: "Game", kind: "direct", members: ["game"], made: AT }] } : { inbox: [{ id: 1, from: "game", to: null, kind: "request", subject: "Hello", body: "private", at: AT, status: "inbox" }] })); });
  await new Promise<void>((r) => fields.listen(0, "127.0.0.1", r));
  const server = makeServer({ accounts, avatars: new Avatars(join(root, "none.json"), root), web: join(import.meta.dirname, "..", "web"), log: () => {}, goals, fields: new Fields(),
    fieldsUrl: `http://127.0.0.1:${(fields.address() as AddressInfo).port}`,
    redmine: { every: async () => [t("T-1", "In progress", { goal: "G-1" })] } } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const get = async (p: string, headers: Record<string, string> = {}) => { const r = await fetch(base + p, { headers }); return { status: r.status, body: await r.json() }; };
  try {
    const inn = await fetch(`${base}/api/signin`, { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "the lead's own long password" }) });
    const me = { cookie: inn.headers.get("set-cookie")!.split(";")[0] }, it = { authorization: `Bearer ${agent.secret}` };
    for (const p of ["/api/daemon", "/api/daemon/game"]) { assert.equal((await get(p)).status, 401); assert.equal((await get(p, it)).status, 403); }
    assert.ok((await get("/api/daemon", me)).body.bands[0].fields[0].seats.some((s: { lane: string }) => s.lane === "game"));
    assert.equal((await get("/api/daemon/nobody", me)).status, 404);
    const c = (await get("/api/daemon/game", me)).body;
    assert.deepEqual([c.lane, c.field, c.serves.campaigns[0].id, c.pace, c.comms.length, c.letters[0].subject], ["game", "Worlds", "G-1", null, 1, "Hello"]);
    assert.doesNotMatch(JSON.stringify(c), /private/);
    up = false;
    const d = (await get("/api/daemon/game", me)).body;
    assert.deepEqual([d.comms, d.letters, d.serves.all.total], [null, null, 1]);
  } finally { server.closeAllConnections(); server.close(); fields.closeAllConnections(); fields.close(); }
});

test("the card ranks no one", () => {
  for (const f of ["../src/daemon_card.ts", "../web/daemon_card.js"]) assert.doesNotMatch(readFileSync(join(import.meta.dirname, f), "utf8").replace(/\/\/.*|\/\*.*?\*\//g, ""), /\brank|\bscore|\bbest\b|leader/i);
});
