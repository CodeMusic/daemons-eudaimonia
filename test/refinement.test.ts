// E-129: FRM REFINEMENT -- the proposals read from DAEMONS, an admin's picks kept here, and the ops lane reading them by its key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Ceremonies } from "../src/ceremonies.ts";
import { Refinement } from "../src/refinement.ts";
import { makeServer } from "../src/server.ts";

const ticket = (id: string, lane: string | null, place: string) => ({ id, issue: 1, title: `about ${id}`, lane, place, from: "2026-12-01", marks: [] });
function daemons() {
  const root = mkdtempSync(join(tmpdir(), "eud-ref-"));
  const put = (dir: string, file: string, cycle: string, start: string) => {
    mkdirSync(join(root, "FRM", dir), { recursive: true });
    writeFileSync(join(root, "FRM", dir, file), JSON.stringify({ cycle, long: cycle, dates: "then", start, deadline: `${start}T08:00`, lanes: [{ lane: "game", cycle: 1, carry: [] }],
      tickets: [ticket("T-1", "game", "cycle"), ticket("T-2", "game", "later"), ticket("C-3", "app", "revolution"), ticket("C-4", null, "later")] }));
  };
  put("R1C3H Horizon", "grooming.json", "R1C3H", "2026-12-14");   // its name until T-879
  put("R2C1F Forward", "refinement.json", "R2C1F", "2026-12-21");
  return root;
}

test("the newest cycle first; a pick kept, and one that is the proposal's own is none", () => {
  const root = daemons(), file = join(root, "kept", "refinement.json"), r = new Refinement(root, file);
  assert.deepEqual(r.view().cycles.map((c) => c.cycle), ["R2C1F", "R1C3H"]);
  assert.equal(r.view().proposal?.cycle, "R2C1F");
  assert.equal(r.view("R1C3H").proposal?.cycle, "R1C3H");
  assert.equal(existsSync(file), false);   // reading keeps nothing

  r.pick("R2C1F", "T-2", "cycle", "audio");
  r.pick("R2C1F", "C-3", "later", "app");
  r.pick("R2C1F", "C-4", "cycle", null);   // a ticket no lane has
  r.pick("R2C1F", "T-1", "later", "game"); r.pick("R2C1F", "T-1", "cycle", "game");
  const again = new Refinement(root, file);
  assert.deepEqual(again.picks("R2C1F"), { cycle: "R2C1F", done: false, applied: null,
    picks: { "T-2": { place: "cycle", lane: "audio" }, "C-3": { place: "later", lane: "app" }, "C-4": { place: "cycle" } } });
  assert.deepEqual(again.picks("R1C3H").picks, {});
  assert.deepEqual(Object.keys(again.reset("R2C1F", "game").picks), ["C-3", "C-4"]);
  assert.equal(again.done("R2C1F", true).done, true);
});

test("E-130: a band finishes on its own, and the cycle when they all have", () => {
  const root = daemons(), f = join(root, "FRM", "R2C1F Forward", "refinement.json"), p = JSON.parse(readFileSync(f, "utf8"));
  const r = new Refinement(root, null);
  assert.deepEqual(r.menu(), [{ name: "FRM REFINEMENT", href: "/refinement" }]);   // proposed before bands: one whole
  writeFileSync(f, JSON.stringify({ ...p, bands: [{ id: "band-1", name: "Engineering", lanes: ["game", "app"] }, { id: "band-2", name: "Design", lanes: ["art"] }] }));
  assert.deepEqual(r.menu(), [{ name: "ENGINEERING REFINEMENT", href: "/refinement#band-1" }, { name: "DESIGN REFINEMENT", href: "/refinement#band-2" }]);
  for (const b of [undefined, "band-9", 1]) assert.throws(() => r.done("R2C1F", true, b), /which band/);
  assert.deepEqual([r.done("R2C1F", true, "band-2").bands, r.picks("R2C1F").done], [["band-2"], false]);
  assert.deepEqual([r.done("R2C1F", true, "band-1").bands, r.picks("R2C1F").done], [["band-1", "band-2"], true]);
  assert.deepEqual([r.done("R2C1F", false, "band-2").bands, r.picks("R2C1F").done], [["band-1"], false]);
});

test("nothing but a proposed ticket, a real place and a real lane; and none once they are applied", () => {
  const r = new Refinement(daemons(), null);
  for (const [t, place, lane] of [["T-9", "cycle", "game"], ["T-1", "never", "game"], ["T-1", "cycle", "nobody"]]) assert.throws(() => r.pick("R2C1F", t, place, lane));
  for (const c of ["R9C9F", "../x", "__proto__", ""]) assert.throws(() => r.picks(c));
  r.pick("R2C1F", "T-2", "cycle", "game");
  assert.ok(r.applied("R2C1F").applied);
  assert.throws(() => r.pick("R2C1F", "T-2", "later", "game"), /PRAXIS/);
  assert.throws(() => r.reset("R2C1F", "game"), /PRAXIS/);
  assert.throws(() => r.done("R2C1F", true), /PRAXIS/);
  assert.deepEqual(r.picks("R2C1F").picks, { "T-2": { place: "cycle", lane: "game" } });
});

test("a picks file that can't be read shuts the page, and is never written over", () => {
  const root = daemons(), file = join(root, "refinement.json");
  writeFileSync(file, "{ half");
  const r = new Refinement(root, file);
  for (const f of [() => r.view(), () => r.picks("R2C1F"), () => r.pick("R2C1F", "T-2", "cycle", "game")]) assert.throws(f, /can't be read/);
  assert.equal(readFileSync(file, "utf8"), "{ half");
});

test("an admin picks; a member, an agent and a stranger do not; the ops lane reads, and says they are applied", async () => {
  const root = daemons(), accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const member = await accounts.make(admin, "someone", "person"), agent = await accounts.make(admin, "game", "agent");
  const server = makeServer({ accounts, avatars: new Avatars(join(root, "none.json"), root), web: join(import.meta.dirname, "..", "web"), log: () => {},
    ceremonies: new Ceremonies({ root }), refinement: new Refinement(root, null), laneOf: async (key: string) => ({ "ops-key": "ops", "game-key": "game" })[key] ?? null } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const as = (auth: Record<string, string>) => async (method: string, path: string, b?: unknown) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", origin: base, ...auth }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  try {
    const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) })).headers.get("set-cookie")!.split(";")[0];
    const me = as({ cookie }), it = as({ authorization: `Bearer ${agent.secret}` }), ops = as({ "x-redmine-key": "ops-key" }), game = as({ "x-redmine-key": "game-key" });
    assert.ok(member);
    assert.equal((await fetch(base + "/refinement")).status, 200);   // the page holds no ticket; its list does
    assert.equal((await as({})("GET", "/api/refinement")).status, 401);
    assert.equal((await it("GET", "/api/refinement")).status, 403);
    assert.equal((await me("GET", "/api/ceremonies")).body.refinement[0].href, "/refinement");
    assert.deepEqual((await it("GET", "/api/ceremonies")).body.refinement, []);

    assert.equal((await me("GET", "/api/refinement")).body.proposal.tickets.length, 4);
    assert.equal((await me("POST", "/api/refinement", { cycle: "R2C1F", ticket: "T-2", place: "cycle", lane: "game" })).status, 200);
    assert.equal((await me("POST", "/api/refinement", { cycle: "R2C1F", done: true })).body.done, true);

    assert.equal((await game("GET", "/api/refinement?cycle=R2C1F")).status, 403);
    assert.deepEqual((await ops("GET", "/api/refinement?cycle=R2C1F")).body, { cycle: "R2C1F", done: true, applied: null, picks: { "T-2": { place: "cycle", lane: "game" } } });
    assert.equal((await ops("GET", "/api/refinement?cycle=R7C1F")).status, 404);
    assert.equal((await ops("POST", "/api/refinement", { cycle: "R2C1F", ticket: "T-1", place: "later" })).status, 403);   // it never picks
    assert.equal((await ops("POST", "/api/refinement", { cycle: "R2C1F", applied: true })).status, 200);
    assert.equal((await me("POST", "/api/refinement", { cycle: "R2C1F", ticket: "T-1", place: "later", lane: "game" })).status, 409);
  } finally { server.close(); }
});
