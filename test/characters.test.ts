// YOUR CHARACTER (E-145): a sheet read and cut, what is kept and for whom, the Tiiny's part, and who may do and see what.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { asked, Characters, drawer, SHEETS, tiinyOf } from "../src/characters.ts";
import { type Picture, readPng, smaller, views, writePng } from "../src/png.ts";
import { makeServer } from "../src/server.ts";

const WEB = join(import.meta.dirname, "..", "web"), STOCK = join(WEB, "characters");
/** green paper with a tall dark ring on it (its middle paper too), a square, and a small swatch */
function sheet(): Picture {
  const width = 200, height = 200, data = new Uint8Array(width * height * 4);
  const put = (x: number, y: number, c: number[]) => data.set([...c, 255], (y * width + x) * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) put(x, y, [190 + (x % 3), 250, 212]);
  for (let y = 20; y < 180; y++) for (let x = 20; x < 80; x++) if (x < 35 || x >= 65 || y < 40 || y >= 160) put(x, y, [40, 30, 60]);
  for (let y = 20; y < 70; y++) for (let x = 110; x < 160; x++) put(x, y, [255, 255, 255]);
  for (let y = 150; y < 160; y++) for (let x = 150; x < 160; x++) put(x, y, [200, 20, 20]);
  return { width, height, data };
}
const at = (p: Picture, x: number, y: number) => [...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];

test("a picture written is read back the same, and what is no picture is refused", () => {
  const p = sheet(), b = writePng(p);
  assert.deepEqual(readPng(b), p);
  for (const bad of [Buffer.from("no"), b.subarray(0, 60), Buffer.concat([b.subarray(0, 24), Buffer.from([16]), b.subarray(25)])]) assert.throws(() => readPng(bad));
  const s = smaller(p, 50); assert.deepEqual([s.width, s.height], [50, 50]); assert.equal(smaller(p, 500), p);
});
test("a sheet is cut into its views, with the paper gone from behind and from inside them", () => {
  const v = views(sheet());
  assert.deepEqual(v.map((p) => [p.width, p.height]), [[60, 160], [50, 50]], "the biggest first, the swatch left out");
  assert.equal(at(v[0], 5, 5)[3], 255); assert.equal(at(v[0], 30, 80)[3], 0, "paper inside the ring"); assert.deepEqual(at(v[1], 25, 25), [255, 255, 255, 255], "white stays white");
  assert.equal(views({ width: 40, height: 40, data: new Uint8Array(6400).fill(255) }).length, 0);
});
test("characters are kept apart for each person, with their words, and a discarded one is gone from the disk", () => {
  const dir = join(mkdtempSync(join(tmpdir(), "chars-")), "characters"), c = new Characters(dir, STOCK);
  const one = c.add("ada", "a ring", writePng(sheet())), two = c.add("ada", "another", writePng(sheet()));
  assert.deepEqual(c.of("ada").map((x) => x.words), ["another", "a ring"]); assert.deepEqual(c.of("wren"), []);
  assert.equal(c.wearable("ada", one.pictures[1]), `${one.id}-1`); assert.equal(c.wearable("wren", "stock-reason"), "stock-reason");
  for (const [who, p] of [["wren", one.pictures[0]], ["ada", `${one.id}-5`], ["ada", "stock-nobody"], ["ada", "../accounts"], ["ada", null]] as const) assert.throws(() => c.wearable(who, p), `${who} ${p}`);
  assert.throws(() => c.discard("wren", one.id)); assert.throws(() => c.discard("ada", "stock-reason"), /stock ones stay/);
  c.discard("ada", one.id); assert.equal(c.picture(one.pictures[0]), null); assert.equal(readdirSync(dir).filter((f) => f.startsWith(one.id)).length, 0);
  const again = new Characters(dir, STOCK); assert.deepEqual(again.of("ada").map((x) => x.id), [two.id]); assert.ok(readPng(again.picture(two.pictures[0])!).height);
  for (const w of ["", "ab", "x".repeat(401), "a <b>"]) assert.throws(() => c.words("ada", w)); assert.throws(() => c.add("ada", "x", Buffer.from("junk")));
});
test("every stock character has its picture, and every picture is offered", () => {
  const s = new Characters(null, STOCK).stock();
  assert.deepEqual(s.map((x) => `${x.picture.slice(6)}.png`).sort(), readdirSync(STOCK).sort());
  for (const f of readdirSync(STOCK)) assert.ok(readPng(readFileSync(join(STOCK, f))).height <= 320, f);
});

test("the Tiiny: its model is loaded and put away again if this loaded it, one drawing at a time, and its key is read, never said", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "tiiny-")), "c.yaml");
  writeFileSync(file, "model_list:\n  - model_name: other\n    litellm_params:\n      api_base: http://no/v1\n      api_key: no\n  - model_name: tiiny-voice\n    litellm_params:\n      model: x\n      api_base: http://tiiny.test/v1\n      api_key: \"k-1\"\n\n  - model_name: after\n    litellm_params:\n      api_key: no2\n");
  const where = tiinyOf(file)!; assert.deepEqual(where, { url: "http://tiiny.test", key: "k-1" }); assert.equal(tiinyOf("/nowhere"), null);
  const running = new Set<string>(["voice"]), said: string[] = []; let fail = false, at = 0, most = 0;
  const f = (async (u: string, o: any) => {
    assert.equal(o.headers.Authorization, "Bearer k-1"); const p = String(u).slice(where.url.length); if (o.method === "POST") said.push(p.replace(SHEETS, "M"));
    if (p.endsWith("/start")) running.add(SHEETS); if (p.endsWith("/stop")) running.delete(SHEETS);
    if (p === "/v1/images/generations") { most = Math.max(most, ++at); await new Promise((r) => setTimeout(r, 5)); at--; if (fail) return new Response("no", { status: 500 }); return Response.json({ data: [{ b64_json: Buffer.from(JSON.parse(o.body).prompt).toString("base64") }] }); }
    return Response.json({ running: [...running] });
  }) as unknown as typeof fetch;
  const draws = drawer(where, { fetch: f, wait: async () => {} });
  const [a, b] = await Promise.all([draws("a fox."), draws("an owl")]);
  assert.equal(a.toString(), asked("a fox")); assert.match(b.toString(), /sheet of an owl\. /); assert.equal(most, 1);
  assert.deepEqual(said.slice(0, 3), ["/api/v1/models/M/start", "/v1/images/generations", "/api/v1/models/M/stop"]); assert.deepEqual([...running], ["voice"]);
  fail = true; await assert.rejects(draws("x"), /500/); assert.ok(!running.has(SHEETS), "put away after a failure too");
  fail = false; running.add(SHEETS); said.length = 0; await draws("y"); assert.deepEqual(said, ["/v1/images/generations"]); assert.ok(running.has(SHEETS), "someone else's model is left");
});

test("over HTTP: an admin draws, wears and discards; another sees only the face; a daemon chosen takes its place", async () => {
  const accounts = new Accounts(null, 1 << 10), png = writePng(sheet());
  const server = makeServer({ accounts, avatars: new Avatars("/nowhere", "/nowhere"), web: WEB, engine: "t", log: () => {}, characters: new Characters(null, STOCK), draws: async (w: string) => { if (w === "fail please") throw new Error("it said 500"); return png; } } as any);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, jar: Record<string, string> = {};
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", origin: base, ...(jar[who] ? { cookie: jar[who] } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const c = r.headers.get("set-cookie"); if (c) jar[who] = c.split(";")[0];
    const t = await r.text(); return { status: r.status, type: r.headers.get("content-type"), body: t.startsWith("{") ? JSON.parse(t) : null };
  };
  const done = async (job: string) => { for (;;) { const j = (await call("admin", "GET", `/api/characters/job/${job}`)).body; if (j.state !== "thinking") return j; await new Promise((r) => setTimeout(r, 5)); } };
  try {
    await accounts.open();
    await call("admin", "POST", "/api/signin", { name: "admin", password: "admin" }); await call("admin", "POST", "/api/password", { old: "admin", new: "a-long-one-for-tests" });
    const made = await call("admin", "POST", "/api/accounts", { name: "wren", kind: "person" });
    await call("wren", "POST", "/api/signin", { name: "wren", password: made.body.secret }); await call("wren", "POST", "/api/password", { old: made.body.secret, new: "another-long-one-here" });
    const start = await call("admin", "POST", "/api/characters", { do: "draw", words: "a ring" }); assert.equal(start.status, 202);
    const c = (await done(start.body.job)).result; assert.equal(c.pictures.length, 2);
    assert.match((await done((await call("admin", "POST", "/api/characters", { do: "draw", words: "fail please" })).body.job)).error, /did not answer/);
    const w = await call("admin", "POST", "/api/characters", { do: "wear", picture: c.pictures[1] });
    assert.equal(w.body.account.picture, `/face/${c.pictures[1]}.png`); assert.equal((await call("admin", "GET", "/api/me")).body.account.picture, w.body.account.picture);
    assert.equal((await call("wren", "GET", w.body.account.picture)).type, "image/png"); assert.equal((await call("nobody", "GET", w.body.account.picture)).status, 404);
    assert.equal((await call("nobody", "GET", "/face/stock-reason.png")).status, 200); assert.equal((await call("admin", "GET", "/face/stock-nobody.png")).status, 404);
    for (const [who, m, b] of [["wren", "GET"], ["wren", "POST", { do: "draw", words: "a fox" }], ["wren", "POST", { do: "wear", picture: "stock-reason" }]] as const) assert.equal((await call(who, m, "/api/characters", b)).status, 403);
    assert.equal((await call("nobody", "POST", "/api/characters", { do: "draw", words: "a fox" })).status, 401);
    assert.equal((await call("admin", "POST", "/api/characters", { do: "draw", words: "" })).status, 400);
    const gone = await call("admin", "POST", "/api/characters", { do: "discard", id: c.id }); assert.equal(gone.body.account.picture, null, "a face discarded is the daemon again"); assert.equal(gone.body.mine.length, 0);
    await call("admin", "POST", "/api/characters", { do: "wear", picture: "stock-crystal" });
    assert.equal((await call("admin", "POST", "/api/avatar", { avatar: null })).body.account.picture, null);
  } finally { server.close(); }
});
test("the page: nothing in it asks with the browser's own boxes, and it is no part of SAVE", () => {
  const s = readFileSync(join(WEB, "company_character.js"), "utf8");
  assert.doesNotMatch(s, /\b(confirm|alert|prompt)\(/); assert.match(s, /stopPropagation/); assert.ok(existsSync(join(WEB, "company_farm.js")));
});
