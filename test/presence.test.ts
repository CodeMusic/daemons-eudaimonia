// E-48: PRESENCE -- a lane is at its keyboard only on a live heartbeat; then idle, away, offline, each with when it was
// last seen; the beats come as the lane itself, with its own Redmine key.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { PRESENCE, Presences, stateOf } from "../src/presence.ts";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { makeServer } from "../src/server.ts";

const servers: Server[] = [];
after(() => { for (const s of servers) { s.close(); s.closeAllConnections(); } });
const MIN = 60_000;

test("never seen is offline; a beat is working, then idle, away and offline as it ages", () => {
  const T = 1_000_000_000_000;
  assert.deepEqual(stateOf([], T), { state: "offline", seen: null, sessions: 0 });
  const s = [{ at: T, beat: "working" as const }];
  assert.equal(stateOf(s, T + 1 * MIN).state, "working");
  assert.equal(stateOf(s, T + 1 * MIN).sessions, 1);
  assert.equal(stateOf(s, T + PRESENCE.workingMs).state, "idle");
  assert.equal(stateOf(s, T + PRESENCE.idleMs).state, "away");
  assert.equal(stateOf(s, T + PRESENCE.awayMs).state, "offline");
  assert.equal(stateOf(s, T + PRESENCE.awayMs).seen, new Date(T).toISOString(), "last seen, however long ago");
});

test("a session that ends its turn, or ends, is not working, even a moment later", () => {
  const T = 1_000_000_000_000;
  assert.equal(stateOf([{ at: T, beat: "waiting" }], T + 1000).state, "idle");
  assert.equal(stateOf([{ at: T, beat: "ended" }], T + 1000).state, "idle");
  assert.equal(stateOf([{ at: T, beat: "ended" }, { at: T - MIN, beat: "working" }], T + 1000).state, "working",
               "another session of the lane still at work");
});

test("the lanes' presence is kept, each its own, and read again after a restart", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-presence-")), file = join(dir, "presence.json");
  let now = 1_000_000_000_000;
  const p = new Presences({ file, now: () => now });
  assert.equal(p.of("game").state, "offline");
  assert.equal(p.beat("game", "sess-1", "working").state, "working");
  assert.equal(p.of("docs").state, "offline", "each lane its own");
  now += 10 * MIN;
  assert.equal(p.of("game").state, "idle");
  await new Promise((r) => setTimeout(r, 2200));   // saved two seconds after a beat
  const again = new Presences({ file, now: () => now });
  assert.equal(again.of("game").state, "idle");
  assert.equal(again.of("game").seen, new Date(now - 10 * MIN).toISOString());
  writeFileSync(file, "not json");
  assert.equal(new Presences({ file }).of("game").state, "offline", "a broken file knows nothing, which is honest");
});

test("the API: only the lane itself beats, with its own key; the board says where each lane is", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-presence-api-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const presence = new Presences();
  const APP = "k".repeat(40), GAME = "g".repeat(40);
  const lane = (n: string) => ({ lane: n, working: [], next: [], done: [], open: 0, last: null });
  const redmine = { board: async () => ({ at: new Date().toISOString(), stale: false, projects: [], lanes: [lane("app"), lane("game")], waiting: [] }) };
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"),
                              log: () => {}, presence, redmine: redmine as never,
                              laneOf: async (k) => (k === APP ? "app" : k === GAME ? "game" : null) });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const as = (key: string) => ({ "X-Redmine-Key": key, "Content-Type": "application/json" });

  const r = await fetch(base + "/api/presence/app", { method: "POST", headers: as(APP), body: JSON.stringify({ session: "abc", beat: "working" }) });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).presence.state, "working");
  assert.equal((await fetch(base + "/api/presence/app", { method: "POST", headers: as(GAME), body: "{}" })).status, 403, "another lane");
  assert.equal((await fetch(base + "/api/presence/app", { method: "POST", body: "{}" })).status, 403, "no key");
  const board = (await (await fetch(base + "/api/board")).json()).board;
  assert.deepEqual(board.lanes.map((l: { lane: string; presence: { state: string } }) => [l.lane, l.presence.state]),
                   [["app", "working"], ["game", "offline"]]);
  const waits = await (await fetch(base + "/api/presence/app", { method: "POST", headers: as(APP), body: JSON.stringify({ session: "abc", beat: "waiting" }) })).json();
  assert.equal(waits.presence.state, "idle", "its turn ended: waiting on the user, not working");
});

test("a session's page: said once by its hook, kept for the session, never another site's, gone when it ends", async () => {
  const { Presences } = await import("../src/presence.ts");
  let t = 1_000_000; const p = new Presences({ now: () => t });
  p.beat("hub", "s1", "working", "https://claude.ai/code/session_01abc");
  p.beat("hub", "s1", "working");
  assert.equal(p.link("hub"), "https://claude.ai/code/session_01abc");
  p.beat("hub", "s2", "working", "https://evil.example/claude.ai/code/x");
  assert.equal(p.link("hub"), "https://claude.ai/code/session_01abc");
  p.beat("hub", "s1", "ended");
  assert.equal(p.link("hub"), null);
  assert.equal(p.link("game"), null);
});
