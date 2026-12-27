// E-184: TEXTS TO ME. A made-up RoverByte on this machine, 555 numbers only: nothing is ever sent.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { People, type Waits } from "../src/people.ts";
import { makeServer } from "../src/server.ts";
import { TextMe } from "../src/textme.ts";
import { Letters, type Daemon } from "../fields/src/dmail/letters.ts";
import { LetterReader } from "../fields/src/dmail/reader.ts";

const PW = "a good long secret", KEY = "k".repeat(43);
const VIEW = { on: { letters: false, questions: false }, off: [], quiet: [21, 8], most: 5, today: 0, last: null, ways: [{ id: "a1", way: "text", shown: "…0100", picked: false }] };
let hermes: Server, site: Server, base = "", asked: any[] = [], says: [number, unknown] = [200, VIEW];
const logs: string[] = [], cookies: Record<string, string> = {};
const at = (s: Server) => `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
async function call(who: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(base + path, { method, headers: { Origin: base, ...(who ? { Cookie: `eudaimonia=${encodeURIComponent(cookies[who])}` } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: r.status, body: await r.json().catch(() => null) as any };
}

before(async () => {
  hermes = createServer(async (req, res) => {
    let raw = ""; for await (const c of req) raw += c;
    asked.push([req.method, req.url, req.headers["x-people-key"], raw ? JSON.parse(raw) : null]);
    res.writeHead(says[0], { "Content-Type": "application/json" }).end(JSON.stringify(says[1]));
  });
  await new Promise<void>((r) => hermes.listen(0, "127.0.0.1", r));
  const file = join(mkdtempSync(join(tmpdir(), "eudaimonia-textme-")), "key.json");
  writeFileSync(file, JSON.stringify({ key: KEY, url: at(hermes) })); chmodSync(file, 0o600);
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  cookies.admin = (await accounts.changePassword(accounts.byName("admin")!, "admin", PW)).session;
  for (const level of ["contributor", "observer"]) {
    await accounts.register(`an-${level}`, PW);
    accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, level);
    cookies[level] = (await accounts.signIn(`an-${level}`, PW, false)).session;
  }
  accounts.agents = () => new Map([["art", 1], ["ops", 2], ["body", null]]) as any;
  site = makeServer({ accounts, people: new People(file), avatars: { daemon: (id: number) => ({ id, name: id === 1 ? "ARTSAI" : "UPTIME" }) }, log: (w: string) => logs.push(w) } as any);
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = at(site);
});
beforeEach(() => { asked = []; says = [200, VIEW]; });
after(async () => { for (const s of [site, hermes]) { s.closeAllConnections(); await new Promise((r) => s.close(r)); } });

test("the settings are an admin's alone, and nobody else's question reaches RoverByte", async () => {
  for (const who of [null, "contributor", "observer"]) for (const [m, p, b] of [["GET", "/api/textme"], ["POST", "/api/textme/set", { kind: "letters", on: true }]] as const)
    assert.ok([401, 403].includes((await call(who, m, p, b)).status), `${who} ${m} ${p}`);
  assert.deepEqual(asked, []);
  const got = await call("admin", "GET", "/api/textme");
  assert.deepEqual(got.body, { ...VIEW, daemons: [{ lane: "art", name: "ARTSAI" }, { lane: "ops", name: "UPTIME" }] });
});

test("one setting is carried at a time, and what waits is no page's to say", async () => {
  for (const [b, want] of [[{ kind: "letters", on: true, to: "x" }, { kind: "letters", on: true }], [{ lane: "art", on: false }, { lane: "art", on: false }], [{ quiet: [22, 7] }, { quiet: [22, 7] }],
    [{ most: 3 }, { most: 3 }], [{ hush: false, to: "a1" }, { hush: false }], [{ to: "a1", handle: "+16135550101" }, { to: "a1" }]] as const) {
    asked = [];
    assert.equal((await call("admin", "POST", "/api/textme/set", b)).status, 200);
    assert.deepEqual(asked, [["POST", "/notices/set", KEY, want]]);
  }
  asked = [];
  for (const p of ["/api/textme/tell", "/api/textme"]) assert.notEqual((await call("admin", "POST", p, { items: [] })).status, 200);
  assert.deepEqual(asked, []);
  assert.match(logs.join("\n"), /changed TEXTS TO ME/);
  assert.doesNotMatch(logs.join("\n"), /0101|a1\b/);
  says = [409, { error: "There is no number or email on your own card." }];
  assert.deepEqual(await call("admin", "POST", "/api/textme/set", { kind: "letters", on: true }), { status: 409, body: { error: "There is no number or email on your own card." } });
});

test("a letter that reached the user and is not read: who and its subject, never its words, and never a person's email", () => {
  const file = join(mkdtempSync(join(tmpdir(), "textme-letters-")), "fields.db");
  const org: Daemon[] = [{ lane: "art", role: "resolution-conductor", field: "A" }, { lane: "ops", role: "engineer", field: "P" }];
  let now = Date.parse("2026-06-10T12:00:00Z");
  const l = new Letters(file, () => now), reader = new LetterReader(file);
  l.setCap(1);
  const send = (lane: string, subject: string) => l.send(org, lane, { kind: "request", subject, body: "the private words" });
  send("art", "Three ways the pier could look"); now += 1000;
  send("ops", "Past the week's cap");
  const got = reader.unread()!;
  assert.deepEqual(got.map((x) => [x.from, x.subject, x.at]), [["art", "Three ways the pier could look", "2026-06-10T12:00:00.000Z"]]);
  assert.ok(!JSON.stringify(got).includes("private words"));
  l.seen(got[0].id);
  assert.deepEqual(reader.unread(), []);
  assert.equal(new LetterReader(join(file, "nowhere")).unread(), null);
});

const note = (at: string, text: string) => ({ at, text });
const ASK = "Requesting Feedback From: @admin\n\nClear the old backups now, or wait?\n\nChoices:\n- Now\n- Wait";
const tickets: Record<string, any> = {
  "T-912": { description: "", notes: [note("2026-06-10T13:00:00Z", "a plain note after it"), note("2026-06-10T12:00:00Z", ASK)] },
  "T-913": { description: "", notes: [note("2026-06-10T12:00:00Z", "waiting for a part")] },          // blocked on the user: no question
  "T-914": { description: "", notes: [note("2026-06-10T12:00:00Z", "Requesting Feedback From: @lane-audio\nWhich key?")] },
};
const sources = (over = {}) => ({ letters: { unread: () => [{ id: 7, from: "art", subject: "The pier", at: "2026-06-10T14:00:00Z" }] }, waiting: async () => Object.keys(tickets).map((id) => ({ id, lane: "ops" })),
  ticket: async (id: string) => tickets[id] ?? null, name: (l: string) => (l === "ops" ? "UPTIME" : null), ...over });

test("a ticket's question to the user, with its choices, once for each time it is asked", async () => {
  const told: Waits[][] = [], t = new TextMe({ tell: async (x) => { told.push(x); return { sent: true }; } }, sources());
  await t.tick();
  assert.deepEqual(told[0], [
    { key: "question:T-912:2026-06-10T12:00:00Z", kind: "questions", lane: "ops", name: "UPTIME", ticket: "T-912", words: "Clear the old backups now, or wait?", choices: ["Now", "Wait"], at: Date.parse("2026-06-10T12:00:00Z") },
    { key: "letter:7", kind: "letters", lane: "art", name: "art", words: "The pier", at: Date.parse("2026-06-10T14:00:00Z") }]);
  const none = new TextMe({ tell: async () => ({ sent: false }) }, sources({ letters: { unread: () => null }, waiting: async () => [{ id: "T-912", lane: null }, { id: "T-1", lane: "ops" }] }));
  assert.deepEqual(await none.waits(), []);
});

test("RoverByte away is said once, and one asking waits for the one before", async () => {
  const said: string[] = [];
  let up = false, going = 0, most = 0;
  const t = new TextMe({ tell: async () => { most = Math.max(most, ++going); await new Promise((r) => setTimeout(r, 5)); going--; if (!up) throw new Error("away"); return { sent: false }; } }, sources(), (l) => said.push(l));
  await t.tick(); await t.tick();
  assert.equal(said.length, 1);
  assert.doesNotMatch(said[0], /pier|backups/);
  up = true; await t.tick(); up = false; await t.tick();
  assert.equal(said.length, 2);
  await Promise.all([t.tick(), t.tick(), t.tick()]);
  assert.equal(most, 1);
});

test("the section is hidden until an admin is shown it", () => {
  assert.match(readFileSync(join(import.meta.dirname, "../web/index.html"), "utf8"), /id="settings-texts-section" hidden/);
});
