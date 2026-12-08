// C-767: the project lead by text -- the key, from this machine, for the short list and nothing else.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Accounts } from "../src/accounts.ts";
import { Answers } from "../src/answers.ts";
import { Avatars } from "../src/avatars.ts";
import { byText, mayByText } from "../src/bytext.ts";
import { CompanyLog } from "../src/company_log.ts";
import { Notices } from "../src/notices.ts";
import { px, type Db } from "../src/praxis.ts";
import { makeServer } from "../src/server.ts";
import { Stops } from "../src/stop.ts";

const KEY = "k".repeat(40);
async function rig(t: any) {
  const dir = mkdtempSync(join(tmpdir(), "bytext-")), file = join(dir, "key.json");
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const ann = await accounts.make(admin, "ann", "person");
  const put = (account: string, key = KEY, mode = 0o600) => { writeFileSync(file, JSON.stringify({ key, account })); chmodSync(file, mode); };
  put("admin");
  mkdirSync(join(dir, "metronome"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const log = new CompanyLog(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
  const s = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, log: () => {}, companyLog: log, notices: new Notices({ log }), stops: new Stops(dir), textKey: file }).listen(0, "127.0.0.1");
  await new Promise((r) => s.once("listening", r));
  t.after(() => { s.close(); rmSync(dir, { recursive: true }); });
  const base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = { "x-text-key": KEY }) => {
    const r = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, j: (await r.json().catch(() => ({}))) as any };
  };
  return { accounts, admin, ann, file, put, log, call };
}

test("the key stands for the admin it names, who rules time off and feats and pauses one lane", async (t) => {
  const { call, log } = await rig(t);
  assert.equal((await call("GET", "/api/me")).j.account.name, "admin");
  log.askTimeOff("art", "2026-12-24", "2026-12-26", "rest"); log.proposeFeat("art", "A door", "it opens");
  for (const n of (await call("GET", "/api/notices")).j.standing) assert.equal((await call("POST", "/api/company/log", n.rulings[0].send)).status, 200);
  assert.deepEqual((await call("GET", "/api/notices")).j.standing, []);
  assert.ok((await call("POST", "/api/stop", { which: "art", on: true })).j.lanes.art);
  assert.deepEqual((await call("POST", "/api/stop", { which: "art", on: false })).j.lanes, {});
});

test("nothing else is done by text", async (t) => {
  const { call, log } = await rig(t);
  log.requestRung("art", "open-tickets", "please");
  for (const [p, b] of [["/api/stop", { which: "all", on: true }], ["/api/company/log", { do: "rule-rung", lane: "art", rung: "open-tickets", to: "granted" }],
                        ["/api/company/log", { do: "role", lane: "art", role: "x" }], ["/api/accounts", { name: "x", kind: "person" }], ["/api/dials", {}], ["/api/metronome", {}], ["/api/egg", {}], ["/api/password", {}], ["/api/spaces", {}]] as const)
    assert.equal((await call("POST", p, b)).status, 403, p);
  assert.ok((await call("GET", "/api/accounts")).status >= 400);
  assert.equal(mayByText("GET", "/api/mind/art", {}), false);
  assert.equal(mayByText("GET", "/api/lane/art", {}), false);
  assert.equal(mayByText("POST", "/api/ticket/T-1/answer", {}), true);
  assert.equal(mayByText("PUT", "/api/stop", { which: "art" }), false);
});

test("a wrong key, another machine, a proxy, a file others may read, an account not an admin's: nothing", async (t) => {
  const { call, put, accounts, file } = await rig(t);
  assert.equal((await call("GET", "/api/me", undefined, { "x-text-key": "x" })).status, 401);
  assert.equal((await call("GET", "/api/me", undefined, { "x-text-key": "" })).status, 401);
  assert.equal((await call("GET", "/api/me", undefined, { "x-text-key": KEY, "x-forwarded-for": "1.2.3.4" })).status, 401);
  assert.throws(() => byText(file, KEY, "192.168.1.9", {}, accounts), /opens nothing/);
  assert.throws(() => byText(null, KEY, "127.0.0.1", {}, accounts), /opens nothing/);
  for (const p of [() => put("ann"), () => put("nobody"), () => put("admin", "short"), () => put("admin", KEY, 0o644), () => rmSync(file)]) { p(); assert.equal((await call("GET", "/api/me")).status, 401); }
  assert.equal((await call("POST", "/api/stop", { which: "art", on: true }, {})).status, 403, "and no key is as it was");
});

test("an answer says it came by text", () => {
  const a = new Answers("http://x", "k");
  assert.match(a.note({ text: "go", choice: null, keep: false, where: "by text" }, "2026-12-07"), /the user, 2026-12-07, by text\*\): go/);
  assert.match(a.note({ text: "go", choice: null, keep: false }, "2026-12-07"), /on THE DASHBOARD/);
});
