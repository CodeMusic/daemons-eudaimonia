// E-66: /play's rooms over HTTP: who makes one, who joins, what a pass and a HOST account open, the limits, the erasing.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { ENDED_MS, IDLE_MS, Play } from "../src/play_server.ts";
import { Linear } from "../src/linear.ts";
import { makeServer } from "../src/server.ts";

let server: Server, base = "", play: Play, dir = "", clock = Date.now(), admin = "", host = "";
const logs: string[] = [];

before(async () => {
  const root = mkdtempSync(join(tmpdir(), "eudaimonia-play-"));
  dir = join(root, "play");
  writeFileSync(join(root, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(join(root, "accounts.json"), 1 << 10);
  await accounts.open();
  const linear = new Linear({ file: join(root, "linear.json"), client: "c", back: "https://x.test/play/linear", fetch: (async () => { throw new Error("no network"); }) as any });
  play = new Play({ dir, linear, now: () => clock, log: (l) => logs.push(l) });
  server = makeServer({ accounts, avatars: new Avatars(join(root, "cards.json"), root), web: join(import.meta.dirname, "..", "web"),
                        log: (l) => logs.push(l), play, laneOf: async (k: string) => ({ "key-ops": "ops", "key-art": "art" } as Record<string, string>)[k] ?? null });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const first = await call("POST", "/api/signin", { name: "admin", password: "admin" });
  admin = (await call("POST", "/api/password", { old: "admin", new: "a long enough one" }, first.cookie)).cookie;
  const made = await call("POST", "/api/accounts", { name: "coll", kind: "person", host: true }, admin);
  const once = await call("POST", "/api/signin", { name: "coll", password: made.body.secret });
  host = (await call("POST", "/api/password", { old: made.body.secret, new: "another long one" }, once.cookie)).cookie;
});
after(() => { play.close(); server.closeAllConnections(); server.close(); });

async function call(method: string, path: string, body?: unknown, cookie = "") {
  const r = await fetch(base + path, { method, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { Origin: base, ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(cookie ? { Cookie: cookie } : {}) } });
  const text = await r.text(), set = r.headers.get("set-cookie") ?? "";
  let b: any = text;
  try { b = JSON.parse(text); } catch { /* words */ }
  return { status: r.status, body: b, cookie: set.split(";")[0], set };
}
async function make(kind = "gameplan", o = {}) {
  const r = await call("POST", "/api/play", { kind, ...o }, admin);
  assert.equal(r.status, 201);
  return { code: r.body.code as string, pass: r.cookie, at: `/api/play/${r.body.code}` };
}
const joined = async (at: string, name: string) => (await call("POST", at + "/join", { name })).cookie;

test("only an admin or a HOST makes one", async () => {
  assert.equal((await call("POST", "/api/play", { kind: "gameplan" })).status, 401);
  const made = await call("POST", "/api/accounts", { name: "plain", kind: "person" }, admin);
  const once = await call("POST", "/api/signin", { name: "plain", password: made.body.secret });
  const plain = (await call("POST", "/api/password", { old: made.body.secret, new: "yet another one" }, once.cookie)).cookie;
  assert.equal((await call("POST", "/api/play", { kind: "gameplan" }, plain)).status, 403);
  assert.equal((await call("POST", "/api/play", { kind: "levelup" }, host)).status, 201);
  assert.equal((await call("POST", "/api/play", { kind: "poker" }, admin)).status, 400);
});

test("a HOST is a visitor everywhere else", async () => {
  assert.equal((await call("GET", "/api/me", undefined, host)).body.account.name, "coll");
  for (const p of ["/api/accounts", "/api/company", "/api/types", "/api/tenancies"]) assert.equal((await call("GET", p, undefined, host)).status, 401, p);
  for (const p of ["/api/spaces", "/api/avatar", "/api/accounts"]) assert.equal((await call("POST", p, {}, host)).status, 401, p);
  assert.ok([302, 404].includes((await fetch(base + "/downdrift/", { redirect: "manual", headers: { Cookie: host } })).status));
});

test("a guest joins by the code, sees, votes, and comes back", async () => {
  const { pass, at } = await make();
  assert.deepEqual((({ kind, in: i }) => [kind, i])((await call("GET", at)).body), ["gameplan", false]);
  assert.equal((await call("GET", at + "/view")).status, 401);
  const ana = await joined(at, "Ana");
  assert.equal((await call("POST", at + "/do", { do: "add", text: "x" }, ana)).status, 403);
  assert.equal((await call("POST", at + "/do", { do: "add", text: "x" }, pass)).status, 200);
  assert.equal((await call("POST", at + "/do", { do: "vote", card: "5" }, ana)).status, 200);
  assert.equal((await call("GET", at + "/view", undefined, ana)).body.plan.mine, "5");
  assert.equal((await call("GET", at, undefined, ana)).body.in, true);
  assert.equal((await call("GET", at + "/file", undefined, ana)).status, 409);   // not before it ends
});

test("a pass opens its own room and nothing else", async () => {
  const one = await make(), two = await make("levelup");
  const ana = await call("POST", one.at + "/join", { name: "Ana" });
  assert.match(ana.set, new RegExp(`Path=${one.at};`));
  assert.match(ana.set, /HttpOnly; SameSite=Strict/);
  assert.equal((await call("GET", two.at + "/view", undefined, ana.cookie)).status, 401);
  assert.equal((await call("GET", "/api/me", undefined, ana.cookie)).body.account, null);
});

test("its host, signed in on another machine, is the same person", async () => {
  const { at } = await make("levelup");
  const again = await call("POST", at + "/join", {}, admin);
  const v = (await call("GET", at + "/view", undefined, again.cookie)).body;
  assert.equal(v.host, true);
  assert.equal(v.people.length, 1);
});

test("everyone listening is told of a change", async () => {
  const { pass, at } = await make("levelup");
  const ana = await joined(at, "Ana"), stop = new AbortController();
  const r = await fetch(base + at + "/live", { headers: { Cookie: ana }, signal: stop.signal });
  assert.match(r.headers.get("content-type")!, /event-stream/);
  const reader = r.body!.getReader(), dec = new TextDecoder();
  let seen = "";
  await call("POST", at + "/do", { do: "title", text: "A new title" }, pass);
  while (!seen.includes("A new title")) seen += dec.decode((await reader.read()).value);
  await call("POST", at + "/do", { do: "remove", id: (await call("GET", at + "/view", undefined, ana)).body.you }, pass);
  while (!seen.includes("event: gone")) seen += dec.decode((await reader.read()).value);
  stop.abort();
  assert.equal((await call("GET", at + "/view", undefined, ana)).status, 401);
});

test("a room outlives a restart, with no pass that can be read back", async () => {
  const { code, pass, at } = await make("levelup");
  await call("POST", at + "/do", { do: "title", text: "Kept" }, pass);
  await new Promise((r) => setTimeout(r, 80));
  const again = new Play({ dir, now: () => clock });
  let got: any;
  again.route({ path: at + "/view", method: "GET", body: {}, account: null, client: "x", secure: "", headers: {}, cookie: () => pass.split("=")[1],
                json: (v: unknown) => { got = v; } } as any);
  again.close();
  assert.equal(got.title, "Kept");
  assert.ok(existsSync(join(dir, code + ".json")));
});

test("ended: downloaded, its file gone, and erased half an hour on; left alone, a day on", async () => {
  const { code, pass, at } = await make("levelup"), left = await make("levelup"), ana = await joined(at, "Ana");
  await call("POST", at + "/do", { do: "write", column: "keep", text: "a private thing" }, ana);
  await call("POST", at + "/do", { do: "end" }, pass);
  await new Promise((r) => setTimeout(r, 80));
  assert.ok(!readdirSync(dir).some((f) => f.startsWith(code)));
  for (const c of [pass, ana]) assert.match((await call("GET", at + "/file", undefined, c)).body, /a private thing/);
  clock += ENDED_MS + 1; play.sweep();
  assert.equal((await call("GET", at, undefined, pass)).status, 404);
  assert.equal((await call("GET", left.at, undefined, left.pass)).status, 200);
  clock += IDLE_MS + 1; play.sweep();
  assert.equal((await call("GET", left.at, undefined, left.pass)).status, 404);
  assert.deepEqual(readdirSync(dir), []);
  assert.ok(!logs.some((l) => l.includes("private") || l.includes(code)));
});

test("ten wrong codes and it waits; right ones are never counted; another site's page is refused", async () => {
  const { at } = await make();
  for (let i = 0; i < 25; i++) assert.equal((await call("GET", at)).status, 200);
  clock += 16 * 60_000;   // the wrong codes the tests before this one tried are past
  for (let i = 0; i < 10; i++) assert.equal((await call("GET", "/api/play/AAAAA" + "BCDEFGHJKM"[i])).status, 404);
  assert.equal((await call("GET", "/api/play/AAAAAN")).status, 429);
  const r = await fetch(base + at + "/join", { method: "POST", body: "{}", headers: { Origin: "https://example.test", "Content-Type": "application/json" } });
  assert.equal(r.status, 403);
});

test("Linear is the host's alone", async () => {
  clock += 16 * 60_000;
  const { at, pass } = await make(), ana = await joined(at, "Ana");
  assert.equal((await call("GET", "/api/play/linear")).status, 401);
  for (const c of [ana, pass]) assert.equal((await call("POST", at + "/linear", { do: "add", keys: ["ABC-1"] }, c)).status, 403);   // a room's pass is not a sign-in
  for (const p of ["teams", "find", "connect"]) assert.equal((await call("POST", "/api/play/linear/" + p, {}, ana)).status, 401);
  assert.deepEqual((await call("GET", "/api/play/linear", undefined, admin)).body, { set: true, who: null, remembered: {} });
});

test("what a host sends about Linear is never trusted", async () => {
  const { at, pass, code } = await make(), both = `${admin}; ${pass}`, lin = (b: unknown) => call("POST", at + "/linear", b, both);
  const p = (play as any).rooms.get(code).kept.plan;
  p.teams = { t1: { id: "t1", key: "A", name: "A", sizes: [1], cycles: [], next: null, cycle: null } };
  p.items = [{ id: "i1", title: "x", number: "1", hand: null, ticket: { id: "A-1", key: "A-1", title: "x", url: "", team: "t1" } }];
  for (const team of ["__proto__", "constructor", {}, null]) assert.equal((await lin({ do: "cycle", team })).status, 404);
  assert.equal(({} as any).cycle, undefined);
  for (const estimate of [{ toString: null }, [], "x", -1, null]) assert.equal((await lin({ do: "save", id: "i1", estimate })).status, 400);
  assert.equal((await lin({ do: "save", id: "i1" })).status, 200);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(p.items[0].saved.state, "failed");   // Linear is not connected: said, and the site still stands
  assert.equal((await call("GET", at)).status, 200);
});

test("the daemons' own retros: lane ops makes the room, any lane joins by its key, and neither reaches more", async () => {
  const as = async (key: string, method: string, path: string, body?: unknown, cookie = "") => {
    const r = await fetch(base + path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { "X-Redmine-Key": key, ...(cookie ? { Cookie: cookie } : {}) } });
    return { status: r.status, body: await r.json() as any, cookie: (r.headers.get("set-cookie") ?? "").split(";")[0] };
  };
  assert.equal((await as("no key", "POST", "/api/play", { kind: "levelup" })).status, 403);
  assert.equal((await as("key-art", "POST", "/api/play", { kind: "levelup" })).status, 403);
  assert.equal((await as("key-ops", "POST", "/api/play", { kind: "gameplan" })).status, 403);
  const made = await as("key-ops", "POST", "/api/play", { kind: "levelup", title: "Worlds", name: "THE METRONOME" }), at = `/api/play/${made.body.code}`;
  assert.equal(made.status, 201);
  const art = await as("key-art", "POST", at + "/join", { name: "INKLING" });
  assert.equal((await as("key-art", "POST", at + "/do", { do: "write", column: "keep", text: "The sheets" }, art.cookie)).status, 200);
  // T-801: its host is told who came in signed in and may start a session, so a stranger with the link is never made its runner
  const ana = await joined(at, "Ana");
  await call("POST", at + "/join", { name: "Coll" }, host);
  const signed = (people: { name: string; signed?: boolean }[]) => people.map((p) => [p.name, p.signed]);
  assert.deepEqual(signed((await as("key-ops", "GET", at + "/view", undefined, made.cookie)).body.people),
                   [["THE METRONOME", false], ["INKLING", false], ["Ana", false], ["Coll", true]]);
  assert.ok(signed((await call("GET", at + "/view", undefined, ana)).body.people).every(([, x]) => x === undefined));
  assert.equal((await as("key-ops", "POST", at + "/do", { do: "phase", to: "sort" }, made.cookie)).status, 200);
  assert.equal((await as("key-ops", "POST", at + "/linear", { do: "send" }, made.cookie)).status, 403);
  assert.equal((await as("key-ops", "GET", "/api/play/linear")).status, 401);
});
