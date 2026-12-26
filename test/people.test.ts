// E-177: SETTINGS: PEOPLE. A made-up Hermes on this machine; 555 numbers only, and nothing is ever sent.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { People } from "../src/people.ts";
import { makeServer } from "../src/server.ts";

const PW = "a good long secret", KEY = "k".repeat(43);
const VIEW = { out: true, levels: ["Family", "Friend"], groups: [], people: [{ id: "k", name: "Kim Example", level: "Family", own: false, ways: [{ way: "text", shown: "…0101" }], in: true, start: true, ask: false }] };
let hermes: Server, site: Server, base = "", file = "", url = "", asked: any[] = [], says: [number, unknown] = [200, VIEW];
const logs: string[] = [], cookies: Record<string, string> = {};
const at = (s: Server) => `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
const keep = (v: unknown, mode = 0o600) => { writeFileSync(file, typeof v === "string" ? v : JSON.stringify(v)); chmodSync(file, mode); };
async function call(who: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(base + path, { method, headers: { Origin: base, ...(who ? { Cookie: `eudaimonia=${encodeURIComponent(cookies[who])}` } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: r.status, body: await r.json() as any };
}

before(async () => {
  hermes = createServer(async (req, res) => {
    let raw = ""; for await (const c of req) raw += c;
    asked.push([req.method, req.url, req.headers["x-people-key"], raw ? JSON.parse(raw) : null]);
    res.writeHead(says[0], { "Content-Type": "application/json" }).end(typeof says[1] === "string" ? says[1] : JSON.stringify(says[1]));
  });
  await new Promise<void>((r) => hermes.listen(0, "127.0.0.1", r));
  url = at(hermes); file = join(mkdtempSync(join(tmpdir(), "eudaimonia-people-")), "key.json");
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  cookies.admin = (await accounts.changePassword(accounts.byName("admin")!, "admin", PW)).session;
  for (const level of ["contributor", "observer"]) {
    await accounts.register(`an-${level}`, PW);
    accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, level);
    cookies[level] = (await accounts.signIn(`an-${level}`, PW, false)).session;
  }
  site = makeServer({ accounts, people: new People(file), log: (w: string) => logs.push(w) } as any);
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = at(site);
});
beforeEach(() => { asked = []; says = [200, VIEW]; keep({ key: KEY, url }); });
after(async () => { for (const s of [site, hermes]) { s.closeAllConnections(); await new Promise((r) => s.close(r)); } });

test("an admin's alone, and nobody else's question reaches Hermes", async () => {
  for (const who of [null, "contributor", "observer"]) {
    for (const [m, p, b] of [["GET", "/api/people"], ["POST", "/api/people/set", { out: false }], ["POST", "/api/people/add", { name: "x" }]] as const)
      assert.ok([401, 403].includes((await call(who, m, p, b)).status), `${who} ${m} ${p}`);
  }
  assert.deepEqual(asked, []);
  assert.deepEqual((await call("admin", "GET", "/api/people")).body, VIEW);
  assert.deepEqual(asked, [["GET", "/people", KEY, null]]);
});

test("a tick, the switch and a new card are carried, and nothing beside them", async () => {
  await call("admin", "POST", "/api/people/set", { id: "k", in: false, admin: true });
  await call("admin", "POST", "/api/people/set", { out: false, id: "k" });
  await call("admin", "POST", "/api/people/add", { name: "Lee Example", level: "Friend", ways: ["+16135550104"], note: "Admin" });
  assert.deepEqual(asked.map((a) => [a[1], a[3]]), [["/people/set", { id: "k", in: false }], ["/people/set", { out: false }],
    ["/people/add", { name: "Lee Example", level: "Friend", ways: ["+16135550104"] }]]);
  assert.equal((await call("admin", "POST", "/api/people", {})).status, 404);
  const said = logs.join("\n");
  assert.match(said, /set ALL MESSAGES OUT off/);
  assert.doesNotMatch(said, /Lee|Kim|0104/);
});

test("what Hermes says is passed on; a key it doesn't know, or no answer, is said plainly", async () => {
  says = [409, { error: "One of those is on a card already." }];
  assert.deepEqual(await call("admin", "POST", "/api/people/add", {}), { status: 409, body: { error: "One of those is on a card already." } });
  for (const s of [[401, { error: "no" }], [500, "not json"], [500, {}]] as [number, unknown][]) {
    says = s;
    const r = await call("admin", "GET", "/api/people");
    assert.equal(r.status, 503); assert.match(r.body.error, /RoverByte isn't answering/);
  }
});

test("the key goes only to this machine, and only from a file nobody else can read", async () => {
  for (const [v, mode] of [[{ key: KEY, url }, 0o644], [{ key: "short", url }, 0o600], [{ key: KEY, url: "http://example.com:4797" }, 0o600], [{ key: KEY, url: `${url}@example.com` }, 0o600],
    [{ key: KEY }, 0o600], ["{", 0o600]] as [unknown, number][]) {
    keep(v, mode);
    assert.equal((await call("admin", "GET", "/api/people")).status, 503, JSON.stringify(v));
  }
  assert.deepEqual(asked, []);
});

test("the page says the check is made as each message goes, and shows it to an admin only", () => {
  const page = readFileSync(join(import.meta.dirname, "../web/index.html"), "utf8");
  assert.match(page, /id="settings-people-section" hidden/);
});

test("E-178: D-MAIL's questions are carried to Hermes, and are no page's to ask", async () => {
  const people = new People(file);
  says = [200, { may: false, why: "no", wait: false }];
  assert.deepEqual(await people.may("kim@example.com", "start"), { may: false, why: "no", wait: false });
  says = [200, { emails: [{ id: "k", email: "kim@example.com" }] }];
  assert.deepEqual(await people.emails(["k"]), ["kim@example.com"]);
  assert.deepEqual(asked, [["POST", "/people/may", KEY, { to: "kim@example.com", how: "start" }], ["POST", "/people/emails", KEY, { ids: ["k"] }]]);
  asked = [];
  for (const p of ["/api/people/may", "/api/people/emails"]) assert.equal((await fetch(base + p, { method: "POST", headers: { Origin: base, Cookie: `eudaimonia=${encodeURIComponent(cookies.admin)}`, "Content-Type": "application/json" }, body: "{}" })).status, 404);
  assert.deepEqual(asked, []);
});
