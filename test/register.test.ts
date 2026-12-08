// E-78: REGISTER, the levels on every route that changes something, and FIELDS and D-MAIL under /fields/.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, request, type IncomingHttpHeaders, type Server } from "node:http";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts, Refused, WAITING_MOST, WAITING_MS } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { makeServer } from "../src/server.ts";

const NAME = "dashboard.example.test", FRONT = "eudaimonia.example.test", PW = "a good long secret";
let t = Date.parse("2026-12-07T12:00:00Z");
let site: Server, fields: Server, port = 0, accounts: Accounts;
const cookies: Record<string, string> = {}, seen: { method: string; url: string; headers: IncomingHttpHeaders; body: string }[] = [];

type R = { status: number; body: any; headers: IncomingHttpHeaders };
function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<R> {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : JSON.stringify(body);
    const q = request({ host: "127.0.0.1", port, method, path, headers: { Host: NAME, Origin: `https://${NAME}`, "X-Forwarded-For": "203.0.113.7",
      ...headers, ...(data ? { "Content-Type": headers["Content-Type"] ?? "application/json", "Content-Length": String(Buffer.byteLength(data)) } : {}) } }, (res) => {
      let s = "";
      res.on("data", (c) => (s += c));
      res.on("end", () => { let b: any = s; try { b = JSON.parse(s); } catch { /* text */ } resolve({ status: res.statusCode!, body: b, headers: res.headers }); });
    });
    q.on("error", reject);
    q.end(data);
  });
}
const as = (who: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  call(method, path, body, { ...headers, Cookie: `other=1; eudaimonia=${encodeURIComponent(cookies[who] ?? "")}` });

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), "eudaimonia-register-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  accounts = new Accounts(null, 1 << 10, () => t);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  cookies.admin = (await accounts.changePassword(admin, "admin", PW)).session;
  for (const level of ["contributor", "observer", "host"]) {
    await accounts.register(`an-${level}`, PW);
    const a = accounts.approve(admin, accounts.waiting()[0].id, level === "host" ? "contributor" : level);
    if (level === "host") accounts.setLevel(admin, a.id, "host");
    cookies[level] = (await accounts.signIn(`an-${level}`, PW, false)).session;
  }
  const one = await accounts.make(admin, "once", "person");   // a one-time password: a limited session
  cookies.limited = (await accounts.signIn("once", one.secret, false)).session;
  fields = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => { seen.push({ method: req.method!, url: req.url!, headers: req.headers, body }); res.writeHead(200, { "Content-Type": "application/json", "Set-Cookie": "eudaimonia=stolen" }).end('{"ok":true}'); });
  });
  await new Promise<void>((r) => fields.listen(0, "127.0.0.1", r));
  site = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"), log: () => {}, now: () => t,
                      publicHosts: [NAME, FRONT], fieldsUrl: `http://127.0.0.1:${(fields.address() as AddressInfo).port}` });
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  port = (site.address() as AddressInfo).port;
});
after(async () => { for (const s of [site, fields]) { s.closeAllConnections(); await new Promise((r) => s.close(r)); } });

const admin = () => accounts.byName("admin")!;
const refused = (status: number) => (e: unknown) => e instanceof Refused && e.status === status;

test("someone registers, can do nothing, is approved with a level, and then signs in with their own password", async () => {
  const r = await call("POST", "/api/register", { name: "Ana", password: PW });
  assert.deepEqual([r.status, r.body], [202, { waiting: true }]);
  assert.equal(r.headers["set-cookie"], undefined);
  const before = await call("POST", "/api/signin", { name: "ana", password: PW });
  assert.equal(before.status, 403);
  assert.match(before.body.error, /hasn't approved/);
  assert.equal((await call("POST", "/api/signin", { name: "ana", password: "wrong wrong" }, { "X-Forwarded-For": "203.0.113.50" })).status, 401);
  assert.equal((await as("admin", "GET", "/api/me")).body.waiting, 1);
  assert.equal((await as("contributor", "GET", "/api/me")).body.waiting, undefined);
  const { waiting } = (await as("admin", "GET", "/api/accounts")).body;
  assert.deepEqual(Object.keys(waiting[0]).sort(), ["at", "id", "name"]);   // never a hash
  const at = `/api/accounts/waiting/${waiting[0].id}`;
  for (const level of [undefined, "", "host", "owner", ["admin"]]) assert.equal((await as("admin", "POST", at, { do: "approve", level })).status, 400, String(level));
  for (const who of ["contributor", "observer", "nobody"]) assert.ok([401, 403].includes((await as(who, "POST", at, { do: "approve", level: "admin" })).status), who);
  const ok = await as("admin", "POST", at, { do: "approve", level: "contributor" });
  assert.equal(ok.body.account.level, "contributor");
  assert.equal(ok.body.account.mustChange, false);
  assert.equal((await call("POST", "/api/signin", { name: "ana", password: PW })).status, 200);
  assert.equal((await as("admin", "POST", at, { do: "approve", level: "admin" })).status, 404);   // once
});

test("a name that is taken, waiting or a lane's is answered as a free one is, and not kept", async () => {
  const n = accounts.waiting().length;
  for (const [i, name] of ["admin", "an-observer", "game"].entries()) {
    const r = await call("POST", "/api/register", { name, password: "another long secret" }, { "X-Forwarded-For": `203.0.113.2${i}` });
    assert.deepEqual([r.status, r.body], [202, { waiting: true }], name);
  }
  assert.equal(accounts.waiting().length, n);
});

test("refused: gone, and the name is free again", async () => {
  await accounts.register("bea", PW);
  const id = accounts.waiting().find((w) => w.name === "bea")!.id;
  assert.equal((await as("admin", "POST", `/api/accounts/waiting/${id}`, { do: "refuse" })).status, 200);
  await assert.rejects(accounts.signIn("bea", PW, true), refused(401));
  assert.equal(await accounts.register("bea", PW), true);
  accounts.refuse(admin(), accounts.waiting().find((w) => w.name === "bea")!.id);
});

test("so many an hour from one address, so many waiting, and nothing waits for ever", async () => {
  t += 2 * 3600_000;
  let last = 0;
  for (let i = 0; i < 6; i++) last = (await call("POST", "/api/register", { name: "x", password: "short" }, { "X-Forwarded-For": "198.51.100.9" })).status;
  assert.equal(last, 429);
  assert.equal((await call("POST", "/api/register", { name: "x", password: "short" }, { "X-Forwarded-For": "198.51.100.10" })).status, 400);
  for (let i = 0; i < 60; i++) last = (await call("POST", "/api/register", { name: "x", password: "short" }, { "X-Forwarded-For": `198.51.100.${20 + i}` })).status;
  assert.equal(last, 400);   // junk shuts nobody else out
  for (let i = 0; i < 40; i++) last = (await call("POST", "/api/register", { name: "admin", password: "long enough!!" }, { "X-Forwarded-For": `192.0.2.${i}` })).status;
  assert.equal(last, 429);   // from everywhere
  const a = new Accounts(null, 1 << 8, () => t);
  for (let i = 0; i < WAITING_MOST; i++) await a.register(`p${i}x`, PW);
  await assert.rejects(a.register("one-more", PW), refused(429));
  t += WAITING_MS + 1;
  assert.equal(a.waiting().length, 0);
  assert.equal(await a.register("one-more", PW), true);
  t -= WAITING_MS + 1;
});

test("another site's page cannot register anyone", async () => {
  assert.equal((await call("POST", "/api/register", { name: "eve", password: PW }, { Origin: "https://evil.example.test" })).status, 403);
});

test("an observer changes nothing; everyone but an admin is kept from what is an admin's", async () => {
  const id = accounts.byName("an-contributor")!.id, uuid = "00000000-0000-0000-0000-000000000000";
  const changes = ["/api/avatar", "/api/player", "/api/spaces", "/api/space/T", "/api/space/T/items", "/api/item/T-1", "/api/types", "/api/tenancies", `/api/tenancy/${uuid}/levels`,
    `/api/tenancy/${uuid}/words`, "/api/company/log", "/api/hr", "/api/company", "/api/notices", "/api/accounts", `/api/accounts/${id}`, `/api/accounts/waiting/${uuid}`, "/api/ticket/T-1/answer",
    "/api/metronome", "/api/stop", "/api/frm", "/api/frm/feedback", "/api/egg", "/api/play"];
  for (const p of changes) {
    const r = await as("observer", "POST", p, { action: "admin" });
    assert.deepEqual([r.status, r.body.error], [403, "An observer looks, and changes nothing."], p);
  }
  for (const m of ["PUT", "DELETE", "PATCH"]) assert.equal((await as("observer", m, "/api/spaces", {})).status, 403, m);
  for (const who of ["contributor", "host", "observer"])
    for (const [p, b] of [["/api/accounts", { name: "mine", kind: "person", level: "admin" }], [`/api/accounts/${id}`, { action: "level", level: "admin" }], [`/api/accounts/${id}`, { action: "admin" }]] as const)
      assert.ok([401, 403].includes((await as(who, "POST", p, b)).status), `${who} ${p}`);
  assert.equal(accounts.byName("an-contributor")!.admin, false);
  assert.equal((await as("contributor", "POST", "/api/avatar", { avatar: null })).status, 200);
  assert.equal((await as("observer", "GET", "/api/me")).body.account.level, "observer");
});

test("tries at once are still counted, a waiting name's too, and many at once from everywhere leave room for home", async () => {
  const tries = (name: string, password: string, from: string) => Promise.all(Array.from({ length: 30 }, () => call("POST", "/api/signin", { name, password }, { "X-Forwarded-For": from }).then((r) => r.status)));
  const wrong = await tries("admin", "not it at all", "192.0.2.200");
  assert.ok(wrong.filter((s) => s === 401).length <= 8);
  await accounts.register("cleo", PW);
  const waiting: number[] = [];
  for (let i = 0; i < 12; i++) waiting.push((await call("POST", "/api/signin", { name: "cleo", password: PW }, { "X-Forwarded-For": "192.0.2.201" })).status);
  assert.deepEqual([waiting[0], waiting.at(-1)], [403, 429]);
  for (let i = 0; i < 12; i++) assert.equal((await call("POST", "/api/signin", { name: "admin", password: PW }, { "X-Forwarded-For": "192.0.2.202" })).status, 200);   // right ones are not
  let last = 0;
  for (let i = 0; i < 20; i++) last = (await call("POST", "/api/signin", { name: "admin", password: PW }, { "X-Forwarded-For": "192.0.2.202" })).status;
  assert.equal(last, 429);   // but not without end
  const flood = Array.from({ length: 40 }, () => accounts.signIn("admin", "no no no no", false).catch((e) => e.status));
  const mine = accounts.signIn("admin", PW, true);
  assert.equal((await mine).account.name, "admin");
  const statuses = await Promise.all(flood);
  assert.ok(statuses.includes(503) && statuses.includes(401));
  cookies.admin = (await accounts.signIn("admin", PW, false)).session;
});

test("an account closed while its request is still arriving does nothing", async () => {
  const bad = await accounts.make(admin(), "mallory", "person", true), id = bad.account.id;
  const first = await accounts.signIn("mallory", bad.secret, false);
  const c = (await accounts.changePassword(accounts.get(id)!, bad.secret, PW)).session;
  assert.ok(first);
  const data = JSON.stringify({ name: "backdoor", kind: "person", level: "admin" });
  const status = await new Promise<number>((resolve, reject) => {
    const q = request({ host: "127.0.0.1", port, method: "POST", path: "/api/accounts", headers: { Host: NAME, Origin: `https://${NAME}`, "X-Forwarded-For": "203.0.113.9", "Content-Type": "application/json",
      "Content-Length": String(data.length), Cookie: `eudaimonia=${encodeURIComponent(c)}` } }, (res) => { res.resume(); resolve(res.statusCode!); });
    q.on("error", reject);
    q.write(data.slice(0, 10));
    setTimeout(() => { accounts.setDisabled(admin(), id, true); q.end(data.slice(10)); }, 60);
  });
  assert.equal(status, 401);
  assert.equal(accounts.byName("backdoor"), null);
});

test("what was the house's alone stays an admin's", async () => {
  for (const who of ["contributor", "observer"]) {
    assert.equal((await as(who, "GET", "/api/types")).status, 403, who);
    assert.equal((await as(who, "GET", "/api/tenancies")).status, 403, who);
    assert.equal((await as(who, "GET", "/downdrift/hub/api/drifts")).status, 401, who);
    for (const p of ["/api/spaces", "/api/space/HOME", "/api/types", "/api/tenancies"]) assert.equal((await as(who, "POST", p, {})).status, 403, `${who} ${p}`);
  }
});

test("an old password is not guessed without end", async () => {
  let last = 0;
  for (let i = 0; i < 31; i++) last = (await as("observer", "POST", "/api/password", { old: "no", new: "x" }, { "X-Forwarded-For": "192.0.2.203" })).status;
  assert.equal(last, 429);
});

test("an observer's own password is theirs to change", async () => {
  const r = await as("observer", "POST", "/api/password", { old: PW, new: "a newer long secret" });
  assert.equal(r.status, 200);
  assert.match(String(r.headers["set-cookie"]), /; Secure/);
  cookies.observer = decodeURIComponent(/eudaimonia=([^;]+)/.exec(String(r.headers["set-cookie"]))![1]);
});

test("a level changes at once, never your own, and there is always an admin", async () => {
  const a = accounts.byName("an-contributor")!;
  accounts.setLevel(admin(), a.id, "observer");
  assert.equal((await as("contributor", "POST", "/api/avatar", { avatar: null })).status, 403);
  accounts.setLevel(admin(), a.id, "admin");
  assert.deepEqual([a.admin, a.observer], [true, undefined]);
  accounts.setLevel(admin(), a.id, "contributor");
  assert.throws(() => accounts.setLevel(admin(), admin().id, "observer"), refused(400));
  assert.throws(() => accounts.setLevel(a, admin().id, "observer"), refused(403));
});

test("FIELDS: signed out, a host and an unfinished sign-in reach neither its pages nor its calls", async () => {
  seen.length = 0;
  for (const who of ["nobody", "host", "limited"]) {
    for (const p of ["/fields", "/fields/", "/fields/app.js", "/fields/dmail.html"]) assert.equal((await as(who, "GET", p)).status, 302, `${who} ${p}`);
    for (const p of ["me", "roster", "comms", "dmail"]) assert.equal((await as(who, "GET", `/fields/api/${p}`)).status, 401, `${who} ${p}`);
    assert.equal((await as(who, "POST", "/fields/api/comms", {})).status, 401, who);
  }
  assert.equal(seen.length, 0);
});

test("FIELDS: a lane's key or an agent's is no way in, and is never passed on", async () => {
  seen.length = 0;
  const { secret } = await accounts.make(admin(), "robot", "agent");
  for (const h of [{ "X-Redmine-Key": "k" }, { Authorization: `Bearer ${secret}` }] as Record<string, string>[])
    for (const m of ["GET", "POST"]) assert.equal((await call(m, "/fields/api/dmail", m === "POST" ? {} : undefined, h)).status, 401);
  assert.equal(seen.length, 0);
  assert.equal((await as("admin", "GET", "/fields/api/dmail", undefined, { "X-Redmine-Key": "k", Authorization: "x" })).status, 200);
  assert.equal(seen[0].headers["x-redmine-key"], undefined);
  assert.equal(seen[0].headers.authorization, undefined);
  assert.equal(seen[0].headers["x-forwarded-for"], undefined);
  assert.equal(seen[0].headers.cookie, `eudaimonia=${encodeURIComponent(cookies.admin)}`);   // theirs, and no other cookie
});

test("FIELDS: each level has what is its own", async () => {
  const id = "00000000-0000-0000-0000-000000000000", went = async (who: string, m: string, p: string) => (await as(who, m, p, m === "POST" ? { text: "x" } : undefined)).status;
  for (const who of ["admin", "contributor"]) {
    assert.equal(await went(who, "POST", `/fields/api/comms/${id}/messages`), 200, who);
    assert.equal(await went(who, "POST", "/fields/api/comms"), 200, who);
  }
  for (const who of ["admin", "contributor", "observer"])
    for (const p of ["/fields/", "/fields/ui.js", "/fields/api/me", "/fields/api/roster", "/fields/api/comms", `/fields/api/comms/${id}/messages?after=3`]) assert.equal(await went(who, "GET", p), 200, `${who} ${p}`);
  for (const p of ["/fields/api/comms", `/fields/api/comms/${id}/messages`, `/fields/api/comms/${id}/drafts/1`, "/fields/api/dmail"]) assert.equal(await went("observer", "POST", p), 403, p);
  for (const who of ["contributor", "observer"]) for (const m of ["GET", "POST"]) assert.equal(await went(who, m, "/fields/api/dmail"), 403, `${who} ${m}`);
  assert.equal(await went("admin", "POST", "/fields/api/dmail"), 200);
});

test("FIELDS: only what its pages ask for is asked, from this site's page, and its cookies are not passed back", async () => {
  seen.length = 0;
  for (const p of ["/fields/api/other", "/fields/api/comms/../../x", "/fields/../api/me/x", "/fields/package.json", "/fields//evil.test/", "/fields/api/comms%2f..", "/fields/sprite/1.png"])
    assert.ok([404].includes((await as("admin", "GET", p)).status), p);
  assert.equal((await as("admin", "DELETE", "/fields/api/comms")).status, 404);
  assert.equal((await as("admin", "POST", "/fields/api/comms", {}, { Origin: "https://evil.example.test" })).status, 403);
  assert.equal((await as("admin", "POST", "/fields/api/comms", {}, { "Content-Type": "text/plain" })).status, 415);
  assert.equal(seen.length, 0);
  const r = await as("admin", "GET", "/fields/api/comms?after=3%26x&z=1");
  assert.equal(seen[0].url, "/api/comms");
  assert.equal(r.headers["set-cookie"], undefined);
  assert.equal(r.headers["cache-control"], "no-store");
  assert.match(String(r.headers["content-security-policy"]), /frame-ancestors 'none'/);
});

test("an account is made with a level that is one, and one name is made once", async () => {
  const make = (body: object) => as("admin", "POST", "/api/accounts", { kind: "person", ...body });
  assert.equal((await make({ name: "odd-level", level: "observr" })).status, 400);
  assert.equal(accounts.byName("odd-level") ?? null, null);
  assert.equal((await make({ name: "both-said", admin: true, level: "observer" })).body.account.level, "observer");
  const two = await Promise.all([make({ name: "twice", level: "observer" }), make({ name: "twice", level: "observer" })]);
  assert.deepEqual(two.map((r) => r.status).sort(), [201, 409]);
});

test("E-67: the front page is for someone not signed in; a session, or the dashboard's own name, goes to /dashboard", async () => {
  const at = { Host: FRONT, Origin: `https://${FRONT}` };
  const front = await call("GET", "/", undefined, at);
  assert.equal(front.status, 200);
  assert.match(String(front.body), /front\.js/);
  const back = await as("observer", "GET", "/", undefined, at), dash = await call("GET", "/");
  assert.deepEqual([back.status, back.headers.location], [302, "/home"]);      // E-82
  assert.deepEqual([dash.status, dash.headers.location], [302, "/dashboard"]);
  assert.match(String((await call("GET", "/home", undefined, at)).body), /home\.js/);
});
