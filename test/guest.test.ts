// E-127: GUEST ACCESS -- off until an admin says, read-only, open to its areas and nothing else that needs a sign-in; and REMOVE.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { AREAS, Guest } from "../src/guest.ts";
import { Ceremonies } from "../src/ceremonies.ts";
import { Dials } from "../src/dials.ts";
import { Latent } from "../src/latent.ts";
import { makeServer } from "../src/server.ts";
import { Sight } from "../src/sight.ts";
import { Stops } from "../src/stop.ts";

const PW = "a good long secret";
let site: Server, base = "", accounts: Accounts, file = "", t = Date.parse("2026-12-17T12:00:00Z");
const cookies: Record<string, string> = {};
async function call(who: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(base + path, { method, redirect: "manual", headers: { Origin: base, ...(who ? { Cookie: `a=1; eudaimonia=${encodeURIComponent(cookies[who] ?? "")}; b=2` } : {}),
    ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const s = await r.text();
  let b: any = s; try { b = JSON.parse(s); } catch { /* a page */ }
  return { status: r.status, body: b, cookie: /eudaimonia=([^;]+)/.exec(r.headers.get("set-cookie") ?? "")?.[1] };
}
const signIn = async (password: string) => {
  const r = await call(null, "POST", "/api/signin", { name: "guest", password });
  if (r.cookie) cookies.guest = decodeURIComponent(r.cookie);
  return r.status;
};

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), "eudaimonia-guest-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  file = join(dir, "guest.json");
  accounts = new Accounts(null, 1 << 10, () => t);
  await accounts.open();
  cookies.admin = (await accounts.changePassword(accounts.byName("admin")!, "admin", PW)).session;
  for (const level of ["contributor", "observer"]) {
    await accounts.register(`an-${level}`, PW);
    accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, level);
    cookies[level] = (await accounts.signIn(`an-${level}`, PW, false)).session;
  }
  writeFileSync(join(dir, "list.json"), JSON.stringify({ dials: [{ id: "pace", name: "PACE", group: "THE WORK", when: "cycle", kind: "choice", start: "slow", choices: [["slow", "SLOW"], ["fast", "FAST"]] }] }));
  writeFileSync(join(dir, "turns.json"), JSON.stringify({ turns: [{ dial: "pace", from: "slow", to: "fast", by: "boss-name", why: "a private reason", at: "2026-12-16T12:00:00Z" }] }));
  const latent = new Latent(null, () => t); latent.call("boss-name", "a private reason");
  const sight = new Sight(null); sight.set("observers");
  site = makeServer({ accounts, guest: new Guest(file), sight, stops: new Stops(dir), latent, dials: new Dials(join(dir, "list.json"), join(dir, "turns.json")), ceremonies: new Ceremonies({ root: dir }), avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"), log: () => {}, now: () => t });
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
});
after(async () => { site.closeAllConnections(); await new Promise((r) => site.close(r)); });

test("off at first: nobody signs in as guest, and only an admin sees or sets it", async () => {
  assert.equal(await signIn("guest"), 401);
  for (const who of ["contributor", "observer"]) for (const m of ["GET", "POST"])
    assert.equal((await call(who, m, "/api/guest", m === "POST" ? { on: true } : undefined)).status, 403, `${who} ${m}`);
  assert.equal((await call(null, "GET", "/api/guest")).status, 401);
  const v = (await call("admin", "GET", "/api/guest")).body;
  assert.deepEqual([v.on, v.firstPassword, v.areas.find((a: any) => a.id === "social").on], [false, true, false]);
});

test("on: guest / guest signs in, and reads the areas that are ticked", async () => {
  assert.equal((await call("admin", "POST", "/api/guest", { on: true })).status, 200);
  assert.equal(await signIn("guest"), 200);
  const me = (await call("guest", "GET", "/api/me")).body;
  assert.deepEqual([me.account.name, me.account.level, me.account.admin, me.limited], ["guest", "guest", false, false]);
  assert.deepEqual(me.guest, ["ceremonies", "resonance", "dials", "routes"]);
  assert.equal((await call("guest", "GET", "/api/stop")).status, 200);
  assert.equal((await call("admin", "POST", "/api/guest", { areas: ["ceremonies"] })).status, 200);
  assert.equal((await call("guest", "GET", "/api/stop")).status, 401);   // at once, for those already in
  assert.equal((await call("admin", "POST", "/api/guest", { areas: ["everything"] })).status, 400);
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { on: true, areas: ["ceremonies"] });
  assert.deepEqual([...new Guest(file).areas], ["ceremonies"]);
  await call("admin", "POST", "/api/guest", { areas: AREAS.map((a) => a.id) });
});

test("with every area ticked, all else that needs a sign-in is shut to a guest", async () => {
  for (const p of ["/api/accounts", "/api/guest", "/api/addresses", "/api/addresses/resolve?address=x", "/api/waiting", "/api/types", "/api/tenancies", "/api/company", "/api/company/log",
    "/api/company/available", "/api/oneone/R1C3H/ops-art", "/api/ceremonies/oneones", "/api/parallax/changes", "/api/workspace/home", "/api/workspace/search?q=a", "/api/workspace/docs",
    "/api/workspace/sharing", "/api/workspace/sheets", "/api/workspace/decks", "/api/workspace/drive", "/api/workspace/calendar", "/api/commons", "/api/copilot/talks", "/api/notices", "/api/private-merges",
    "/api/metronome", "/api/commands", "/api/sight", "/api/hours", "/api/egg", "/api/frm", "/api/social/voice/00000000-0000-0000-0000-000000000000.mp3", "/fields/api/comms", "/fields/api/dmail"])
    assert.equal((await call("guest", "GET", p)).status, 401, p);
  for (const p of ["/workspace/", "/fields/", "/downdrift/"]) assert.equal((await call("guest", "GET", p)).status, 302, p);
});

test("a visitor is told the guest's door is open only while guest / guest opens it (E-160)", async () => {
  const told = async (who: string | null) => (await call(who, "GET", "/api/me")).body.guestDoor;
  await call("admin", "POST", "/api/guest", { on: true });
  assert.equal(await told(null), true);
  assert.equal(await told("contributor"), undefined);
  assert.equal(await told("guest"), undefined);
  await call("admin", "POST", "/api/guest", { on: false });
  assert.equal(await told(null), undefined);
  await call("admin", "POST", "/api/guest", { on: true });
  assert.equal(await signIn("guest"), 200);
});

test("a guest isn't told a person's sign-in name, nor the reasons they gave", async () => {
  for (const p of ["/api/dials", "/api/latent"]) {
    const full = JSON.stringify((await call("admin", "GET", p)).body), g = await call("guest", "GET", p), seen = JSON.stringify(g.body);
    assert.ok(full.includes("boss-name"), p);
    assert.equal(g.status, 200, p);
    assert.ok(!seen.includes("boss-name") && !seen.includes("a private reason"), p);
  }
});

test("a guest changes nothing", async () => {
  for (const p of ["/api/password", "/api/avatar", "/api/player", "/api/social", "/api/spaces", "/api/item/T-1", "/api/stop", "/api/duty", "/api/dials", "/api/guest", "/api/ceremonies/seen",
    "/api/syncup/ask", "/api/syncup/park", "/api/adhoc/call", "/api/parallax/plan", "/api/latent/call", "/api/accounts", "/api/ticket/T-1/answer", "/api/workspace/docs", "/api/daebook", "/api/school", "/fields/api/comms"]) {
    const r = await call("guest", "POST", p, { old: "guest", new: PW });
    assert.deepEqual([r.status, r.body.error], [403, "A guest looks, and changes nothing."], p);
  }
  for (const m of ["PUT", "DELETE", "PATCH"]) assert.equal((await call("guest", m, "/api/daebook/me")).status, 403, m);
  const app = await call(null, "POST", "/api/apps/signin", { name: "guest", password: "guest", app: "comms" });
  assert.equal(app.status, 403);
  assert.equal(app.body.token, undefined);
});

test("the guest is SETTINGS' alone: ACCOUNTS can't raise, reset or remove it, and nobody registers its name", async () => {
  const id = accounts.byName("guest")!.id;
  for (const b of [{ action: "level", level: "admin" }, { action: "admin" }, { action: "host" }, { action: "reset" }, { action: "disable" }, { action: "remove" }])
    assert.equal((await call("admin", "POST", `/api/accounts/${id}`, b)).status, 409, b.action);
  assert.deepEqual([accounts.byName("guest")!.admin, accounts.byName("guest")!.disabled], [false, false]);
  assert.equal(await accounts.register("guest", PW), false);
});

test("a new password, or off, signs every guest out; the session lasts a day", async () => {
  assert.equal((await call("admin", "POST", "/api/guest", { password: "abc" })).status, 400);
  assert.equal((await call("admin", "POST", "/api/guest", { password: "come in" })).body.firstPassword, false);
  assert.equal((await call("guest", "GET", "/api/me")).body.account, null);
  assert.equal(await signIn("guest"), 401);
  assert.equal(await signIn("come in"), 200);
  assert.equal((await call(null, "GET", "/api/me")).body.guestDoor, undefined);   // E-160: a password of its own is not hinted at
  t += 25 * 60 * 60 * 1000;
  assert.equal((await call("guest", "GET", "/api/me")).body.account, null);
  assert.equal(await signIn("come in"), 200);
  assert.equal((await call("admin", "POST", "/api/guest", { on: false })).body.on, false);
  assert.equal((await call("guest", "GET", "/api/me")).body.account, null);
  assert.equal(await signIn("come in"), 401);
});

test("signing out as a guest ends that one session", async () => {
  await call("admin", "POST", "/api/guest", { on: true });
  await signIn("come in"); const first = cookies.guest;
  await signIn("come in");
  assert.equal((await call("guest", "POST", "/api/signout", {})).status, 200);
  assert.equal((await call("guest", "GET", "/api/me")).body.account, null);
  cookies.guest = first;
  assert.equal((await call("guest", "GET", "/api/me")).body.account.name, "guest");
});

test("an account is removed only by an admin, and only once closed", async () => {
  const at = `/api/accounts/${accounts.byName("an-contributor")!.id}`;
  assert.equal((await call("observer", "POST", at, { action: "remove" })).status, 403);
  assert.equal((await call("admin", "POST", at, { action: "remove" })).status, 409);
  await call("admin", "POST", at, { action: "disable" });
  assert.deepEqual((await call("admin", "POST", at, { action: "remove" })).body, { removed: "an-contributor" });
  assert.equal(accounts.byName("an-contributor"), null);
  assert.equal((await call("contributor", "GET", "/api/me")).body.account, null);
  assert.equal((await call("admin", "POST", `/api/accounts/${accounts.byName("admin")!.id}`, { action: "remove" })).status, 409);
});
