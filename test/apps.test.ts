// The daemon apps, stage 1 (DAEMONS plan 2026-12-14-daemon-apps-suite.md, 1.5): one account for every app. An app signs
// in with the site's own account and is given a token that opens its own part of the site and nothing else; signing out
// ends that token alone; a password still to be changed is changed on the site first.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { appMay, APPS } from "../src/apps.ts";
import { makeServer } from "../src/server.ts";

let server: Server, base = "", accountsRef: Accounts;
const PW = "a long enough password";

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), "eudaimonia-apps-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(join(dir, "accounts.json"), 1 << 10);
  await accounts.open();
  accountsRef = accounts;
  assert.equal(await accounts.register("rowan", PW), true);
  accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, "contributor");
  server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()); }));

async function call(method: string, path: string, body?: unknown, bearer?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, cookie: r.headers.get("set-cookie"), body: (r.headers.get("content-type") ?? "").includes("json") ? await r.json() : await r.text() };
}

test("each app's paths, and nothing of PRAXIS's before the cut-over (card F)", () => {
  assert.equal(appMay("callow", "/api/school/courses"), true);
  assert.equal(appMay("callow", "/api/daebook/feed"), false);
  assert.equal(appMay("comms", "/fields/api/comms"), true);
  assert.equal(appMay("comms", "/api/company/log"), false);
  assert.equal(appMay("praxis", "/api/spaces"), false);
  assert.equal(appMay("nonsense", "/api/apps/me"), true, "me and sign out are every token's own");
  assert.equal(appMay("nonsense", "/api/school/x"), false);
  assert.deepEqual(Object.keys(APPS), ["daebook", "callow", "comms", "praxis"]);
});

test("an app signs in with the site's account: a token in the answer, never a cookie, and no Origin needed", async () => {
  const r = await call("POST", "/api/apps/signin", { name: "rowan", password: PW, app: "callow" });
  assert.equal(r.status, 200);
  assert.equal(r.cookie, null);
  assert.match(r.body.token, /^eua_/);
  assert.equal(r.body.account.name, "rowan");
  assert.equal(r.body.app, "callow");
  assert.ok(r.body.apps.some((a: { id: string }) => a.id === "daebook"), "for MORE DAEMONS APPS");
  const me = await call("GET", "/api/apps/me", undefined, r.body.token);
  assert.equal(me.status, 200);
  assert.equal(me.body.account.name, "rowan");
});

test("a token opens its app's part of the site and nothing else", async () => {
  const { body } = await call("POST", "/api/apps/signin", { name: "rowan", password: PW, app: "callow" });
  for (const path of ["/api/me", "/api/company/log", "/api/daebook/feed", "/fields/api/me", "/api/spaces"]) {
    const r = await call("GET", path, undefined, body.token);
    // the Fields relay answers before the rest, and asks for the site's own cookie: either way it opens nothing
    assert.ok([401, 403].includes(r.status), `${path}: ${r.status}`);
  }
  assert.equal((await call("POST", "/api/signout", {}, body.token)).status, 403, "the site's own sign out is not the app's");
});

test("the wrong password, or no such app, opens nothing", async () => {
  assert.equal((await call("POST", "/api/apps/signin", { name: "rowan", password: "not it at all", app: "callow" })).status, 401);
  assert.equal((await call("POST", "/api/apps/signin", { name: "rowan", password: PW, app: "solitaire" })).status, 404);
  assert.equal((await call("GET", "/api/apps/me", undefined, "eua_madeup")).status, 401);
});

test("an admin's first password is changed on the site before any app may use it", async () => {
  const r = await call("POST", "/api/apps/signin", { name: "admin", password: "admin", app: "comms" });
  assert.equal(r.status, 403);
  assert.match(r.body.error ?? JSON.stringify(r.body), /on the site first/);
});

test("signing out ends that token, and only it", async () => {
  const a = (await call("POST", "/api/apps/signin", { name: "rowan", password: PW, app: "callow" })).body.token;
  const b = (await call("POST", "/api/apps/signin", { name: "rowan", password: PW, app: "daebook" })).body.token;
  assert.equal((await call("POST", "/api/apps/signout", {}, a)).status, 200);
  assert.equal((await call("GET", "/api/apps/me", undefined, a)).status, 401);
  assert.equal((await call("GET", "/api/apps/me", undefined, b)).status, 200);
});

test("a second app trades the first app's token for its own (one sign-in), and only with a live app token", async () => {
  const a = (await call("POST", "/api/apps/signin", { name: "rowan", password: PW, app: "daebook" })).body.token;
  const r = await call("POST", "/api/apps/handoff", { app: "callow" }, a);
  assert.equal(r.status, 200);
  assert.equal(r.body.app, "callow");
  assert.notEqual(r.body.token, a);
  const me = await call("GET", "/api/apps/me", undefined, r.body.token);
  assert.equal(me.body.app, "callow");
  assert.equal(me.body.account.name, "rowan");
  assert.equal((await call("GET", "/api/apps/me", undefined, a)).body.app, "daebook", "the first token stays its own app's");
  assert.equal((await call("POST", "/api/apps/handoff", { app: "solitaire" }, a)).status, 404);
  // no token: a browser's POST without the site's Origin is refused first (403), and with no account it would be 401
  assert.ok([401, 403].includes((await call("POST", "/api/apps/handoff", { app: "callow" })).status), "no token, no hand-off");
  await call("POST", "/api/apps/signout", {}, a);
  assert.equal((await call("POST", "/api/apps/handoff", { app: "comms" }, a)).status, 401, "a dead token hands nothing on");
});

test("DAEBOOK's own token reaches DAEBOOK, the bare /api/daebook included; another app's does not", async () => {
  const d = (await call("POST", "/api/apps/signin", { name: "rowan", password: PW, app: "daebook" })).body.token;
  const c = (await call("POST", "/api/apps/signin", { name: "rowan", password: PW, app: "callow" })).body.token;
  for (const path of ["/api/daebook", "/api/daebook/feed"]) {
    assert.notEqual((await call("GET", path, undefined, d)).status, 403, `${path}: DAEBOOK's token is let through`);
    assert.equal((await call("GET", path, undefined, c)).status, 403, `${path}: CALLOW's token is not`);
  }
});

test("a member deletes their own account from an app, with their password again; the lead's is never deleted so", async () => {
  assert.equal(await accountsRef.register("ash", PW), true);
  accountsRef.approve(accountsRef.byName("admin")!, accountsRef.waiting()[0].id, "contributor");
  const t = (await call("POST", "/api/apps/signin", { name: "ash", password: PW, app: "daebook" })).body.token;
  assert.equal((await call("POST", "/api/apps/delete-account", { password: "not the password" }, t)).status, 401);
  assert.ok(accountsRef.byName("ash"));
  assert.equal((await call("POST", "/api/apps/delete-account", { password: PW }, t)).status, 200);
  assert.equal(accountsRef.byName("ash"), null);
  assert.equal((await call("GET", "/api/apps/me", undefined, t)).status, 401, "its tokens end with it");
  assert.equal((await call("POST", "/api/apps/signin", { name: "ash", password: PW, app: "daebook" })).status, 401);
  assert.equal((await call("POST", "/api/apps/delete-account", { password: PW })).status === 200, false, "no token, nothing deleted");
});
