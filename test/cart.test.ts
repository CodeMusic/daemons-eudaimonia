// E-46: the playground sends no game -- what a player's file is to the build they chose, and what the server gives out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cartFit, daemonsBuild } from "../site/cart.js";
import { crc32Hex } from "../web/bps.js";

const gba = (title: string) => { const b = new Uint8Array(1 << 20); b.set(new TextEncoder().encode(title), 0xa0); return b; };

test("a DAEMONS file is known by its header, and only plays as itself", () => {
  assert.equal(daemonsBuild(gba("CONTENT")), "content");
  assert.equal(daemonsBuild(gba("CONTEXT DBG")), "context_debug");
  assert.equal(daemonsBuild(gba("POKEMON FIRE")), null);
  assert.equal(daemonsBuild(new Uint8Array(8)), null);
  assert.deepEqual(cartFit(gba("CONTENT DBG"), "content_debug", [], crc32Hex), { ready: true, release: false });
  const own = gba("CONTENT"), patch = { edition: "content", file: "x.bps", fits: "FireRed 1.0", source: "0", target: crc32Hex(own) };
  assert.deepEqual(cartFit(own, "content", [patch], crc32Hex), { ready: true, release: true });
  assert.match(cartFit(gba("CONTENT DBG"), "content", [], crc32Hex).no!, /CONTENT DEBUG, and this is CONTENT/);
});

test("a cart is taken by the patch made for it, and nothing else is", () => {
  const cart = gba("POKEMON FIRE"), patch = { edition: "content", file: "x.bps", fits: "FireRed Rev 1", source: crc32Hex(cart), target: "0" };
  assert.equal(cartFit(cart, "content", [patch], crc32Hex).patch, patch);
  const changed = cart.slice(); changed[9] = 1;
  assert.match(cartFit(changed, "content", [patch], crc32Hex).no!, /FireRed Rev 1/);
  assert.match(cartFit(cart, "content_debug", [patch], crc32Hex).no!, /can't be made from a cart/);
  assert.match(cartFit(cart, "content", [], crc32Hex).no!, /no patch/);
  assert.match(cartFit(new Uint8Array(100), "content", [patch], crc32Hex).no!, /isn't a Game Boy Advance game/);
});

test("the playground gives out the newest release's patches, and no ROM", async () => {
  const root = mkdtempSync(join(tmpdir(), "playground-")), rel = join(root, "v1.2.x", "v1.2.3"), older = join(root, "v1.1.x");
  for (const d of [join(rel, "PATCHES"), join(older, "PATCHES")]) mkdirSync(d, { recursive: true });
  writeFileSync(join(rel, "daemonsContent.gba"), "a game");
  writeFileSync(join(rel, "PATCHES", "daemonsContent.gba"), "a game");
  const bps = Buffer.alloc(20); bps.write("BPS1"); bps.writeUInt32LE(0xdeadbeef, 8); bps.writeUInt32LE(1, 12);
  for (const f of ["DAEMONS CONTENT for FireRed Rev 1.bps", "DAEMONS.CONTEXT.for.LeafGreen.1.0.bps"]) {
    writeFileSync(join(rel, "PATCHES", f), bps); writeFileSync(join(older, "PATCHES", f), bps);
  }
  const port: number = await new Promise((ok) => { const s = createServer().listen(0, "0.0.0.0", () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });
  const child = spawn("python3", ["server/playground.py", "--port", String(port), "--releases", root, "--companion", "http://localhost:1/",
                                  "--no-companion", "--no-inplay", "--no-wire"], { stdio: "ignore" });
  try {
    const at = `http://127.0.0.1:${port}/`;
    let info: any;
    for (let i = 0; i < 100 && !info; i++) info = await fetch(at + "info.json").then((r) => r.json(), () => new Promise((ok) => setTimeout(ok, 100)));
    assert.equal(info.release, "v1.2.3");
    assert.deepEqual(info.patches.map((p: any) => [p.edition, p.fits, p.source]), [["content", "FireRed Rev 1", "DEADBEEF"], ["context", "LeafGreen 1.0", "DEADBEEF"]]);
    const status = async (path: string) => (await fetch(at + path)).status;
    assert.equal(await status("patch/v1.2.3/DAEMONS%20CONTENT%20for%20FireRed%20Rev%201.bps"), 200);
    for (const no of ["rom/v1.2.3/daemonsContent.gba", "rom/x/daemonsContent_debug.gba", "patch/v1.2.3/daemonsContent.gba", "patch/v1.2.3/..%2fdaemonsContent.gba",
                      "patch/v1.2.3/..%2f..%2fv1.1.x%2fPATCHES%2fDAEMONS%20CONTENT%20for%20FireRed%20Rev%201.bps",
                      "patch/v1.1.x/DAEMONS%20CONTENT%20for%20FireRed%20Rev%201.bps"]) assert.equal(await status(no), 404, no);
    assert.equal(await status("bps.js"), 200);
    assert.equal(await status("cart.js"), 200);
  } finally { child.kill(); rmSync(root, { recursive: true, force: true }); }
});
