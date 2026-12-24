// The daemon apps, stage 6.2: the COMMS app reaches Fields only through the site's /fields/ relay, with its own token.
// Fields is asked with a short cookie the site keeps for that token (never the token, never anything of the app's); a
// contributor's COMMS token never opens D-MAIL; another app's token opens nothing here; signing out ends the relay cookie.
import { useMoodWords } from "../src/mood_words.ts";
import { MOODS } from "./mood_words_fixture.ts";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { makeServer } from "../src/server.ts";
import { workFace } from "../src/fields.ts";

let site: Server, fields: Server, base = "", accounts: Accounts;
const PW = "a long enough password", ADMIN_PW = "the lead's own long password";
const asked: { path: string; cookie: string; auth: string | undefined }[] = [];

before(async () => {
  fields = createServer((req, res) => {   // a stand-in for Fields' own server: says who the cookie is
    const c = /eudaimonia=([^;]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "";
    asked.push({ path: req.url ?? "", cookie: decodeURIComponent(c), auth: req.headers.authorization });
    const w = accounts.who(decodeURIComponent(c), null);
    res.writeHead(w ? 200 : 401, { "content-type": "application/json" }).end(JSON.stringify(w ? { me: w.account.name } : { error: "who?" }));
  });
  await new Promise<void>((r) => fields.listen(0, "127.0.0.1", r));
  const dir = mkdtempSync(join(tmpdir(), "eudaimonia-comms-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  accounts = new Accounts(join(dir, "accounts.json"), 1 << 10);
  await accounts.open();
  await accounts.changePassword(accounts.byName("admin")!, "admin", ADMIN_PW);
  assert.equal(await accounts.register("rowan", PW), true);
  accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, "contributor");
  site = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"), log: () => {},
                      fieldsUrl: `http://127.0.0.1:${(fields.address() as AddressInfo).port}`,
                      laneMoods: () => new Map<string, Record<string, number>>([["game", { glad: 1, sad: 6 }], ["art", { glad: 2, mad: -1 }]]) });
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
});
after(() => Promise.all([site, fields].map((s) => new Promise<void>((r) => { s.closeAllConnections(); s.close(() => r()); }))));

async function call(method: string, path: string, bearer?: string, body?: unknown) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
  return { status: r.status, body: (r.headers.get("content-type") ?? "").includes("json") ? await r.json() : await r.text() };
}
const signIn = async (name: string, password: string, app: string) =>
  (await call("POST", "/api/apps/signin", undefined, { name, password, app })).body.token as string;

test("a COMMS token reaches Fields as its person, by a cookie the site keeps, never by the token", async () => {
  const t = await signIn("rowan", PW, "comms");
  asked.length = 0;
  const r = await call("GET", "/fields/api/me", t);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { me: "rowan" });
  assert.equal(asked.length, 1);
  assert.equal(asked[0].auth, undefined, "Fields never sees the app's token");
  assert.notEqual(asked[0].cookie, t);
  assert.ok(!asked[0].cookie.startsWith("eua_"));
  await call("GET", "/fields/api/roster", t);
  assert.equal(asked[1].cookie, asked[0].cookie, "the same cookie, while it lives");
  const post = await call("POST", "/fields/api/comms", t, { with: ["game"] });
  assert.equal(post.status, 200, "an app posts with no Origin: its token is no cookie a page could send");
});

test("a contributor's COMMS token never opens D-MAIL; the lead's does", async () => {
  const t = await signIn("rowan", PW, "comms");
  asked.length = 0;
  assert.equal((await call("GET", "/fields/api/dmail", t)).status, 403);
  assert.equal(asked.length, 0, "Fields is not even asked");
  const lead = await signIn("admin", ADMIN_PW, "comms");
  assert.equal((await call("GET", "/fields/api/dmail", lead)).status, 200);
});

test("another app's token opens nothing here, nor do Fields' pages or calls it does not make", async () => {
  const daebook = await signIn("rowan", PW, "daebook"), comms = await signIn("rowan", PW, "comms");
  assert.equal((await call("GET", "/fields/api/me", daebook)).status, 403);
  assert.equal((await call("GET", "/fields/", comms)).status, 403, "pages are the browser's");
  assert.equal((await call("GET", "/fields/api/secrets", comms)).status, 404);
  assert.equal((await call("GET", "/fields/api/me", "eua_madeup")).status, 403);
});

test("signing the app out ends its relay cookie too; the person's browser sessions never count it", async () => {
  const t = await signIn("rowan", PW, "comms");
  asked.length = 0;
  await call("GET", "/fields/api/me", t);
  const relay = asked[0].cookie;
  assert.ok(accounts.who(relay, null));
  assert.equal((await call("POST", "/api/apps/signout", t, {})).status, 200);
  assert.equal(accounts.who(relay, null), null);
  assert.equal((await call("GET", "/fields/api/me", t)).status, 403);
});

test("COMMS's faces are the site's own: only a strong feeling shows through the work mask, and Fields is not asked", async () => {
  const t = await signIn("rowan", PW, "comms");
  asked.length = 0;
  const r = await call("GET", "/fields/api/faces", t);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { faces: { game: "sad" }, feels: {} });   // no words read: the face alone
  useMoodWords(MOODS);
  try { assert.deepEqual((await call("GET", "/fields/api/faces", t)).body, { faces: { game: "sad" }, feels: { game: "sad" } }); } finally { useMoodWords(null); }
  assert.equal(asked.length, 0);
  assert.equal((await call("GET", "/fields/api/faces")).status, 401);
  assert.equal(workFace({ glad: 7, sad: 2 }), "glad");
  assert.equal(workFace({ companionship: 6 }), "love");
  assert.equal(workFace({ glad: -6 }), "sad");
  assert.equal(workFace({ excitement: -8 }), null);
  assert.equal(workFace({ afraid: 4 }), null);
});
