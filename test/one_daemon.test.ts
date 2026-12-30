// ONE DAEMON, ONE CHARACTER (E-36): no two agents hold one daemon, wherever it is given; a person may upload a picture,
// made into a sprite at the daemons' size, and nothing else of it is kept.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Accounts, Refused } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Characters, UPLOADED } from "../src/characters.ts";
import { type Picture, readPng, sprite, writePng } from "../src/png.ts";
import { makeServer } from "../src/server.ts";

const CHEAP = 1 << 10, WEB = join(import.meta.dirname, "..", "web");
const fresh = async () => { const a = new Accounts(null, CHEAP); await a.open(); return a; };
const held = (e: unknown) => e instanceof Refused && e.status === 409 && /held by/.test(e.message);

test("no two agents hold one daemon, however it is given; a person's face is anyone's", async () => {
  const a = await fresh(), admin = a.byName("admin")!;
  const art = (await a.make(admin, "art", "agent", false, 7)).account;
  await assert.rejects(a.make(admin, "audio", "agent", false, 7), held);
  const audio = (await a.make(admin, "audio", "agent", false, 8)).account;
  assert.throws(() => a.adminAvatar(admin, audio.id, 7), held);
  assert.equal(a.adminAvatar(admin, art.id, 7).avatar, 7, "its own daemon again is no clash");
  const wren = (await a.make(admin, "wren", "person", false, 7)).account;
  assert.equal(wren.avatar, 7, "a person may wear a daemon an agent holds");
  assert.equal(a.holder(7)?.name, "art");
  assert.deepEqual([...a.holders()], [[7, "art"], [8, "audio"]]);
  // a lane's daemon from the tracker, and a daemon that registers itself
  await assert.rejects(a.laneDaemon("game", 7), held);
  assert.equal(await a.laneDaemon("game", 9), "made");
  assert.throws(() => a.registerDaemon("skylark", 9), (e: unknown) => held(e) && !/game/.test((e as Error).message), "never named to someone not signed in");
  assert.equal(a.registerDaemon("skylark", 10).kept, true);
  // taken by another while it waited: the admin is told, and nothing is made
  const [w] = a.waiting();
  a.adminAvatar(admin, audio.id, 10);
  assert.throws(() => a.approve(admin, w.id, "contributor"), held);
  a.adminAvatar(admin, audio.id, 11);
  assert.equal(a.approve(admin, w.id, "contributor").avatar, 10);
  assert.throws(() => a.adminAvatar(admin, audio.id, 10), held, "a registered daemon counts as an agent");
});

/** a picture wider than it is tall: a red middle, blue sides, a gradient of many colours along its foot */
function photo(): Picture {
  const width = 300, height = 200, data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const c = y >= 180 ? [x % 256, (x * 7) % 256, (y * 13) % 256] : x >= 50 && x < 250 ? [220, 30, 30] : [20, 40, 220];
    data.set([...c, 255], (y * width + x) * 4);
  }
  return { width, height, data };
}

test("a picture made a sprite: its middle square, 64 across, sixteen colours at most", () => {
  const s = sprite(photo());
  assert.equal(s.width, 64); assert.equal(s.height, 64);
  const colours = new Set<string>();
  for (let i = 0; i < s.data.length; i += 4) colours.add(s.data.slice(i, i + 4).join());
  assert.ok(colours.size <= 16, `${colours.size} colours`);
  assert.deepEqual([...s.data.subarray(0, 4)], [221, 34, 34, 255], "the blue sides are cut away");
  const tiny = sprite({ width: 2, height: 2, data: new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 0, 0, 0, 0]) });
  assert.equal(tiny.width, 64, "a small one is made big");
  assert.equal(tiny.data[(63 * 64 + 63) * 4 + 3], 0, "what was not seen stays unseen");
});

test("an upload is kept as its sprite alone, as a character to wear", async () => {
  const dir = mkdtempSync(join(tmpdir(), "e36-")), cards = join(dir, "cards.json");
  writeFileSync(cards, JSON.stringify({ type_colours: { MEMORY: "#123456" }, cards: Object.fromEntries([7, 8].map((n) => [n, { number: `00${n}`, name: `D${n}`, types: ["MEMORY"], category: "X", art: { front: `gfx/daemons/d${n}_front.png` } }])) }));
  const accounts = new Accounts(null, CHEAP), characters = new Characters(null, join(WEB, "characters"));
  const server = makeServer({ accounts, avatars: new Avatars(cards, dir), web: WEB, engine: "t", log: () => {}, characters } as any);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, jar: Record<string, string> = {};
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", origin: base, ...(jar[who] ? { cookie: jar[who] } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const c = r.headers.get("set-cookie"); if (c) jar[who] = c.split(";")[0];
    const t = await r.text(); return { status: r.status, body: t.startsWith("{") ? JSON.parse(t) : null, bytes: t };
  };
  try {
    await accounts.open();
    await call("admin", "POST", "/api/signin", { name: "admin", password: "admin" }); await call("admin", "POST", "/api/password", { old: "admin", new: "a-long-one-for-tests" });
    // the picker's greys: every daemon an agent holds, its holder only to the signed in
    await call("admin", "POST", "/api/accounts", { name: "art", kind: "agent", avatar: 7 });
    assert.equal((await call("admin", "POST", "/api/accounts", { name: "audio", kind: "agent", avatar: 7 })).status, 409);
    assert.deepEqual((await call("admin", "GET", "/api/avatars")).body.held, [{ id: 7, by: "art" }]);
    assert.deepEqual((await call("nobody", "GET", "/api/avatars")).body.held, [{ id: 7, by: null }]);
    // the upload
    const png = writePng(photo()).toString("base64");
    const up = await call("admin", "POST", "/api/characters", { do: "upload", png: `data:image/png;base64,${png}` });
    assert.equal(up.status, 200, JSON.stringify(up.body));
    assert.equal(up.body.made.words, UPLOADED); assert.equal(up.body.made.pictures.length, 1);
    const kept = characters.picture(up.body.made.pictures[0])!, p = readPng(kept);
    assert.equal(p.width, 64); assert.equal(p.height, 64);
    assert.equal((await call("admin", "POST", "/api/characters", { do: "wear", picture: up.body.made.pictures[0] })).status, 200);
    assert.equal((await call("admin", "POST", "/api/characters", { do: "upload", png: "not a picture" })).status, 400);
    assert.equal((await call("admin", "POST", "/api/characters", { do: "upload", png: Buffer.from("GIF89a").toString("base64") })).status, 400);
  } finally { server.close(); }
});
