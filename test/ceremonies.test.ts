// E-90: CEREMONIES' lists -- the rows read from DAEMONS' FRM folders, newest first; NEW kept for each account alone; signed in only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Ceremonies, covers } from "../src/ceremonies.ts";
import { Seen } from "../src/seen.ts";
import { makeServer } from "../src/server.ts";

function daemons() {
  const root = mkdtempSync(join(tmpdir(), "eud-cer-"));
  const put = (p: string, s: string) => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), s); };
  put("FRM/R1C1F Forward/demo.html", "<html></html>");
  put("FRM/R1C1F Forward/T-604.json", JSON.stringify({ name: "colour by song", lane: "game", lead: "BOOTROM", tickets: ["T-604", "T-605"] }));
  put("FRM/R1C1F Forward/C-510.json", JSON.stringify({ name: "a room", lane: "app", lead: "ROVERCUB", tickets: ["C-510"] }));
  put("FRM/R1C1F Forward/retro.html", "<html></html>");
  put("FRM/R1C3H Horizon/demo.html", "<html></html>");
  put("FRM/R1C3H Horizon/grooming.json", JSON.stringify({ long: "Revolution 1, Cycle 3 (Horizon)", dates: "14-20 December 2026" }));
  put("FRM/R1C2F Forward/grooming.json", "{}");   // groomed, not yet shown: no row
  put("FRM/R1C10F Forward/demo.html", "<html></html>");
  put("FRM/notes/demo.html", "not a cycle");
  return root;
}

test("a ShowCase a cycle, newest first, with its HEADING and what it covered; a Feedback Loop a retro", () => {
  const c = new Ceremonies({ root: daemons() }), s = c.rows("showcases");
  assert.deepEqual(s.map((r) => r.cycle), ["R1C10F", "R1C3H", "R1C1F"]);
  assert.deepEqual(s.map((r) => r.heading), ["FORWARD", "HORIZON", "FORWARD"]);
  assert.equal(s[1].long, "Revolution 1, Cycle 3");
  assert.equal(s[1].dates, "14-20 December 2026");
  assert.equal(s[2].covers, "3 tickets: a room, colour by song");
  assert.equal(s[2].href, "/frm/FRM/R1C1F%20Forward/demo.html");
  assert.deepEqual(c.rows("feedback").map((r) => [r.id, r.href]), [["feedback:R1C1F", "/frm/FRM/R1C1F%20Forward/retro.html"]]);
  for (const k of ["syncups", "oneones", "parallax", "adhoc"] as const) assert.deepEqual(c.rows(k), []);
  assert.deepEqual(new Ceremonies({ root: join(tmpdir(), "no-such-daemons") }).rows("showcases"), []);
});

test("what a ShowCase covered stays one short line", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ name: `feature number ${i}`, tickets: [`T-${i}`] }));
  const line = covers(many);
  assert.ok(line.startsWith("30 tickets: feature number 0, "));
  assert.match(line, /, and \d+ more$/);
  assert.ok(line.length < 160);
  assert.equal(covers([]), "");
});

test("NEW is kept for each account, survives a restart, and refuses what is not a row", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-seen-")), "seen.json"), s = new Seen(file);
  assert.equal(s.mark("ann", ["showcases:R1C1F"]), 1);
  assert.equal(s.mark("ann", ["showcases:R1C1F"]), 0);
  assert.deepEqual([...new Seen(file).of("ann")], ["showcases:R1C1F"]);
  assert.deepEqual([...s.of("bob")], []);
  for (const bad of [[], "showcases:R1C1F", [1], ["../x"], Array(101).fill("a:b")]) assert.throws(() => s.mark("ann", bad));
  writeFileSync(file, "{");
  assert.deepEqual([...new Seen(file).of("ann")], []);
});

test("over HTTP: signed out is refused; NEW is yours alone; a 1:1 is an admin's", async () => {
  const root = daemons(), web = mkdtempSync(join(tmpdir(), "eud-cer-web-"));
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const seenFile = join(web, "seen.json");
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), web), web, ceremonies: new Ceremonies({ root }), seen: new Seen(seenFile), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent");
  const as = (auth: Record<string, string>) => ({
    get: (p: string) => fetch(base + p, { headers: auth }),
    post: (p: string, b: unknown) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", origin: base, ...auth }, body: JSON.stringify(b) }),
  });
  try {
    assert.equal((await fetch(base + "/api/ceremonies")).status, 401);
    assert.equal((await fetch(base + "/api/ceremonies/showcases")).status, 401);
    const cookie = (await as({}).post("/api/signin", { name: "admin", password: "admin" })).headers.get("set-cookie")!.split(";")[0];
    const me = as({ cookie }), it = as({ authorization: `Bearer ${agent.secret}` });

    const all = await (await me.get("/api/ceremonies")).json();
    assert.deepEqual(all.items.map((i: { kind: string }) => i.kind), ["syncups", "showcases", "feedback", "oneones", "parallax", "adhoc"]);
    const sc = all.items.find((i: { kind: string }) => i.kind === "showcases");
    assert.equal(sc.name, "SHOWCASES"); assert.equal(sc.count, 3); assert.equal(sc.fresh.length, 3);

    assert.equal((await me.post("/api/ceremonies/seen", { ids: ["showcases:R1C1F"] })).status, 200);
    const mine = (await (await me.get("/api/ceremonies/showcases")).json()).rows;
    assert.deepEqual(mine.map((r: { fresh: boolean }) => r.fresh), [true, true, false]);
    const its = (await (await it.get("/api/ceremonies/showcases")).json()).rows;
    assert.deepEqual(its.map((r: { fresh: boolean }) => r.fresh), [true, true, true]);
    assert.doesNotMatch(readFileSync(seenFile, "utf8"), /game/);   // kept by id, never by name

    assert.equal((await it.get("/api/ceremonies/oneones")).status, 404);
    assert.ok(!(await (await it.get("/api/ceremonies")).json()).items.some((i: { kind: string }) => i.kind === "oneones"));
    assert.equal((await me.get("/api/ceremonies/oneones")).status, 200);
    assert.equal((await me.get("/api/ceremonies/nothing")).status, 404);
    assert.equal((await me.post("/api/ceremonies/seen", { ids: "everything" })).status, 400);
  } finally { server.close(); }
});
