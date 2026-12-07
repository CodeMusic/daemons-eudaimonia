// E-22: THE WIRE's host in the playground (site/wire.js; DAEMONS docs/wire-spike.md 1) -- where a ROM keeps the handshake,
// where the game's memory is in the emulator's, the handshake itself against a game played by hand here, and the
// server's half: the page's ask made into the hub's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

await import("../site/wire.js");
// deno-lint-ignore no-explicit-any
const W = (globalThis as any).DaemonsWire;

const EWRAM = 0x02000000, WIRE = 0x0203aab8, STR4 = 0x02021d18, RESULT = 0x020371c4, TALKED = 0x020371c6;
const put32 = (b: Uint8Array, o: number, v: number) => new DataView(b.buffer, b.byteOffset).setUint32(o, v, true);
const get32 = (b: Uint8Array, o: number) => new DataView(b.buffer, b.byteOffset).getUint32(o, true);

// a ROM with the engine's two functions' literal pools in it, as agbcc lays them out (read from v11.423.2's CONTENT)
function rom({ wire = WIRE, elsewhere = [[RESULT, 200], [STR4, 420], [TALKED, 16]] as [number, number][] } = {}): Uint8Array {
  const b = new Uint8Array(1 << 20);
  for (const m of [0x80a64, 0x80af0]) { put32(b, m - 4, wire); put32(b, m, W.MAGIC); }
  put32(b, 0x80a64 + 76, RESULT);                      // the waiting task's pool
  put32(b, 0x80af0 - 64, RESULT); put32(b, 0x80af0 + 8, RESULT);
  put32(b, 0x80af0 + 72, STR4); put32(b, 0x80af0 + 76, TALKED);   // the asking function's
  let o = 0x1000;
  for (const [v, n] of elsewhere) for (let i = 0; i < n; i++, o += 8) put32(b, o, v);
  return b;
}

test("a ROM says where its handshake is, and where its line may go", () => {
  assert.deepEqual(W.findWire(rom()), { wire: WIRE, maybe: [STR4, TALKED] });
});

test("a ROM with no WIRE in it, or one that cannot be read with certainty, has no host", () => {
  assert.equal(W.findWire(new Uint8Array(1 << 20)), null, "no magic");
  const named = rom(); put32(named, 0x2000, WIRE);     // the handshake's address named somewhere else too
  assert.equal(W.findWire(named), null, "not the one address named nowhere else");
  const alone = new Uint8Array(1 << 20); put32(alone, 0x500, W.MAGIC);
  assert.equal(W.findWire(alone), null, "the magic with no address beside it");
});

test("the releases beside this repository each have a wire", { skip: !existsSync(releases()) }, () => {
  const groups = readdirSync(releases()).filter((n) => /^v\d/.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const group = join(releases(), groups.at(-1)!);
  const made = readdirSync(group).filter((n) => /^v\d/.test(n) && existsSync(join(group, n, "daemonsContent.gba")))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const roms = made.length ? ["daemonsContent.gba", "daemonsContext.gba"].map((f) => join(group, made.at(-1)!, f)) : [];
  for (const f of roms.filter(existsSync)) {
    const where = W.findWire(new Uint8Array(readFileSync(f)));
    assert.ok(where && where.maybe.length >= 1 && where.maybe.length <= 4, f);
  }
});
function releases() { return join(process.env.DAEMONS_ROOT ?? fileURLToPath(new URL("../../DAEMONS", import.meta.url)), "ROM RELEASE"); }

// the emulator's heap with the game's EWRAM somewhere in it, the game's own heap started (src/malloc.c)
function heapWith(at = 0x12344, split = 0): { heap: Uint8Array; at: number } {
  const heap = new Uint8Array(0x80000);
  put32(heap, at, 0xa3a30000 | (split ? 1 : 0));
  put32(heap, at + 4, split || 0x1c000 - 16);
  put32(heap, at + 8, EWRAM);
  put32(heap, at + 12, split ? EWRAM + 16 + split : EWRAM);
  if (split) { put32(heap, at + 16 + split, 0xa3a30000); put32(heap, at + 16 + split + 4, 0x1c000 - 32 - split);
               put32(heap, at + 16 + split + 8, EWRAM); put32(heap, at + 16 + split + 12, EWRAM); }
  return { heap, at };
}

test("the game's memory is found in the emulator's by its own heap's first block", () => {
  assert.deepEqual(W.findEwram(new Uint8Array(0x80000)), [], "before the game has started its heap");
  assert.deepEqual(W.findEwram(heapWith().heap), [0x12344]);
  assert.deepEqual(W.findEwram(heapWith(0x20000, 0x400).heap), [0x20000], "with something allocated");
  const { heap } = heapWith();
  put32(heap, 0x12344 + 8, EWRAM + 4);
  assert.deepEqual(W.findEwram(heap), [], "a block that is not the heap's first");
  assert.deepEqual(W.findEwram(heapWith(0x80000 - 0x40000 + 4).heap), [], "no room for 256 KB after it: not EWRAM");
  const copy = heapWith(0x1000).heap; copy.copyWithin(0x40000, 0x1000, 0x1010);
  assert.deepEqual(W.findEwram(copy), [0x1000, 0x40000], "a copy is seen too, and the host waits rather than choose");
});

test("a line is glyphs, new lines and new boxes, and nothing that does anything else", () => {
  assert.deepEqual([...W.lineBytes("bbd5fee7fbff")], [0xbb, 0xd5, 0xfe, 0xe7, 0xfb]);
  assert.deepEqual([...W.lineBytes("bbffd5")], [0xbb], "it ends at EOS");
  assert.equal(W.lineBytes("bbfc0102"), null, "a control code");
  assert.equal(W.lineBytes("bbfd01"), null, "a placeholder");
  assert.equal(W.lineBytes(""), null);
  assert.equal(W.lineBytes("ff"), null, "nothing said");
  assert.equal(W.lineBytes("zz"), null);
  assert.equal(W.lineBytes("bb".repeat(1000)), null, "longer than gStringVar4");
  assert.equal(W.lineBytes(undefined), null);
});

test("the player's name is read from the newer slot of the game's save", () => {
  const save = new Uint8Array(131072).fill(0xff);
  assert.equal(W.playerName(save), undefined, "a game never saved");
  const sector = (n: number, id: number, counter: number, name: number[]) => {
    const o = n * 0x1000; save.fill(0, o, o + 0x1000); save.set(name, o);
    save[o + 0xff4] = id; save[o + 0xff5] = 0; put32(save, o + 0xff8, 0x08012025); put32(save, o + 0xffc, counter);
  };
  sector(3, 0, 7, [0xcc, 0xbf, 0xbe, 0xff]);            // RED, slot A
  sector(4, 1, 7, [0xbb, 0xbb, 0xff]);
  assert.equal(W.playerName(save), "RED");
  sector(20, 0, 8, [0xc6, 0xd9, 0xd5, 0xda, 0xff]);     // Leaf, slot B, saved later
  assert.equal(W.playerName(save), "Leaf");
});

// ---- the handshake: the game's half played by hand, as src/daemons_wire.c plays it ------------------------------------
function played(answer: (a: Record<string, number>) => unknown) {
  const { heap, at } = heapWith();
  const o = (addr: number) => at + (addr - EWRAM);
  let clock = 1000;
  const asks: Record<string, number>[] = [], said: string[] = [];
  const host = W.wireHost({ heap: () => heap, where: { wire: WIRE, maybe: [STR4, TALKED] }, now: () => clock,
                            ask: (a: Record<string, number>) => { asks.push(a); return answer(a); }, log: (s: string) => said.push(s) });
  const game = {
    host: () => get32(heap, o(WIRE)), state: () => heap[o(WIRE) + 4],
    clearHost: () => put32(heap, o(WIRE), 0),
    ask(seq: number, speaker = 2) {                    // DaemonsWire_Ask
      heap[o(STR4)] = 0xff; heap[o(TALKED)] = speaker; heap[o(WIRE) + 5] = speaker; heap[o(WIRE) + 6] = 3; heap[o(WIRE) + 7] = 0;
      heap[o(WIRE) + 8] = seq & 0xff; heap[o(WIRE) + 9] = seq >> 8; put32(heap, o(WIRE), 0); heap[o(WIRE) + 4] = W.ASKED;
    },
    giveUp: () => { heap[o(WIRE) + 4] = W.IDLE; },
    line: () => { const b = []; for (let i = o(STR4); heap[i] !== 0xff; i++) b.push(heap[i]); return b; },
  };
  host.tick(); clock += 1000;                          // E-69: the first of the two looks that must agree
  return { host, game, heap, asks, said, tick: () => host.tick(), later: (ms: number) => { clock += ms; }, settle: () => new Promise((r) => setTimeout(r, 0)) };
}

test("the heartbeat is written once the game's memory is found, and comes back when the game clears it", () => {
  const p = played(() => ({ fail: true }));
  p.tick();
  assert.equal(p.game.host(), W.MAGIC);
  p.game.clearHost(); p.tick();
  assert.equal(p.game.host(), W.MAGIC);
  assert.equal(p.asks.length, 0, "nobody asked");
});

test("an ask is answered: who and where go out, the line goes into gStringVar4, then the state", async () => {
  const p = played(() => Promise.resolve({ text: "A a", bytes: "bb00d5ff" }));
  p.tick(); p.game.ask(1); p.tick(); p.tick();
  assert.deepEqual(p.asks, [{ seq: 1, speaker: 2, mapGroup: 3, mapNum: 0 }], "asked once, however many frames pass");
  assert.equal(p.game.state(), W.ASKED, "still waiting while the mind thinks");
  await p.settle();
  assert.equal(p.game.state(), W.ANSWERED);
  assert.deepEqual(p.game.line(), [0xbb, 0x00, 0xd5]);
  p.game.giveUp(); p.tick(); p.game.ask(2); p.tick(); await p.settle();
  assert.equal(p.asks.length, 2, "and the next ask is its own");
  assert.equal(p.host.said, 2);
});

test("a line the checker refused is the written line this once, and the heartbeat goes on", async () => {
  const p = played(() => ({ fail: true, tries: [] }));
  p.tick(); p.game.ask(1); p.tick(); await p.settle();
  assert.equal(p.game.state(), W.FAILED);
  p.game.giveUp(); p.game.clearHost(); p.tick();
  assert.equal(p.game.host(), W.MAGIC);
});

test("with no line to be had the heartbeat rests a minute, so nobody waits on a hub that is away", async () => {
  for (const none of [() => null, () => Promise.reject(new Error("the hub did not answer")), () => { throw new Error("no"); },
                      () => ({ bytes: "bbfc01" })]) {
    const p = played(none);
    p.tick(); p.game.ask(1); p.tick(); await p.settle();
    assert.equal(p.game.state(), W.FAILED);
    p.game.giveUp(); p.game.clearHost(); p.tick();
    assert.equal(p.game.host(), 0, "resting");
    p.later(W.QUIET_MS + 1); p.tick();
    assert.equal(p.game.host(), W.MAGIC, "and back");
  }
});

test("a line that comes after the game gave up is not written over whatever is said next", async () => {
  let give: (v: unknown) => void = () => {};
  const p = played(() => new Promise((r) => { give = r; }));
  p.tick(); p.game.ask(1); p.tick();
  p.game.giveUp();
  p.heap[0x12344 + (STR4 - EWRAM)] = 0xc8;               // the game is saying something else through gStringVar4 by now
  give({ bytes: "bbbbbbff" }); await p.settle();
  assert.equal(p.heap[0x12344 + (STR4 - EWRAM)], 0xc8);
  assert.equal(p.game.state(), W.IDLE);
  assert.equal(p.host.said, 0);
});

test("when it is not certain where the line goes, nothing is written and nobody is asked", async () => {
  const p = played(() => ({ bytes: "bbff" }));
  p.tick(); p.game.ask(1, 0xff);                         // both candidates begin 0xFF
  p.tick(); await p.settle();
  assert.equal(p.game.state(), W.FAILED);
  assert.equal(p.asks.length, 0);
});

test("a stopped host writes nothing more", () => {
  const p = played(() => null);
  p.tick(); p.host.stop(); p.game.clearHost(); p.tick();
  assert.equal(p.game.host(), 0);
});

// ---- the server's half: the page's ask made into the hub's ------------------------------------------------------------
test("the server names the map as the hub wants it, and refuses an ask that is not one", () => {
  const root = mkdtempSync(join(tmpdir(), "e22-"));
  const gba = join(root, "engineGba");
  mkdirSync(join(gba, "data/maps/PalletTown"), { recursive: true });
  mkdirSync(join(gba, "data/maps/Route1"), { recursive: true });
  mkdirSync(join(gba, "src/data/region_map"), { recursive: true });
  writeFileSync(join(gba, "data/maps/map_groups.json"), JSON.stringify({ group_order: ["gA", "gB"], gA: ["Somewhere"], gB: ["PalletTown", "Route1"] }));
  writeFileSync(join(gba, "data/maps/PalletTown/map.json"), JSON.stringify({ region_map_section: "MAPSEC_PALLET_TOWN" }));
  writeFileSync(join(gba, "data/maps/Route1/map.json"), JSON.stringify({ region_map_section: "MAPSEC_ROUTE_1" }));
  writeFileSync(join(gba, "src/data/region_map/region_map_sections.json"),
                JSON.stringify({ map_sections: [{ id: "MAPSEC_PALLET_TOWN", name: "BLANCHE TOWN" }, { id: "MAPSEC_ROUTE_1" }] }));
  const asks = [{ mapGroup: 1, mapNum: 0, localId: 2, name: "RED", edition: "context" }, { mapGroup: 1, mapNum: 1, localId: 0, name: "<b>" },
                { mapGroup: 0, mapNum: 0, localId: 5 }, { mapGroup: 9, mapNum: 0, localId: 2 }, { mapGroup: 1, mapNum: 0, localId: 256 },
                { mapGroup: "x" }, "PalletTown"];
  const py = "import json,sys; sys.path.insert(0, sys.argv[1]); import playground as p; "
           + "print(json.dumps([p.wire_ask(a, p.wire_maps(sys.argv[2])) for a in json.loads(sys.argv[3])]))";
  const out = JSON.parse(execFileSync("python3", ["-c", py, fileURLToPath(new URL("../server", import.meta.url)), root, JSON.stringify(asks)],
                                      { encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } }));
  assert.deepEqual(out[0], { map: "PalletTown", localId: 2, edition: "CONTEXT", town: "BLANCHE TOWN", name: "RED" });
  assert.deepEqual(out[1], { map: "Route1", localId: 0, edition: "CONTENT" }, "no town's name, and a name that is not one left out");
  assert.deepEqual(out[2], { map: "Somewhere", localId: 5, edition: "CONTENT" }, "a map with no map.json");
  for (const refused of out.slice(3)) assert.equal(typeof refused, "string");
});

test("E-69: the game's memory is taken only when two looks running agree where it is", () => {
  const a = heapWith(0x20000), b = heapWith(0x30000);
  let heap = a.heap, clock = 1000;
  const host = W.wireHost({ heap: () => heap, where: { wire: WIRE, maybe: [STR4, TALKED] }, now: () => clock, ask: () => ({ fail: true }) });
  host.tick();
  assert.equal(host.base, null, "once is not enough");
  heap = b.heap; clock += 1000; host.tick();
  assert.equal(host.base, null, "somewhere else");
  clock += 1000; host.tick();
  assert.equal(host.base, 0x30000);
});
