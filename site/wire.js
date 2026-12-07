// E-22: THE WIRE's host in the playground (DAEMONS docs/wire-spike.md 1). A person in the town says a line a mind wrote,
// when something outside the cartridge is listening; here the page listens. It does what DAEMONS' tools/wire_host.lua
// does in mGBA, in EmulatorJS's mGBA core:
//
//   - finds the game's EWRAM in the core's wasm heap (findEwram: the game's own heap begins EWRAM, and its first block's
//     header can be told from anything else);
//   - finds, in the ROM, where this build keeps the handshake and the line (findWire: they move with every build, and a
//     release has no symbols beside it);
//   - writes the heartbeat "WIRE" into gDaemonsWire.host while a line can be had, so the game knows someone is there;
//   - sees the game ask (state WIRE_ASKED), asks for the line (the page's server carries it to the household's hub, whose
//     mind writes it and whose checker wraps and encodes it), and writes the bytes into gStringVar4, then WIRE_ANSWERED;
//   - says WIRE_FAILED when no line came, so the person says the line written for them. Never a silence.
//
// The game asks only when the player has turned THE WIRE on (the lineman, or OPTIONS), so with it off this writes its
// heartbeat and nothing else. Whenever a line could not be had the heartbeat stops for a minute: the game then says its
// written line at once, as on a cartridge, and nobody waits on a hub that is away.
//
// No imports and no exports: the page loads this as a plain script, and the tests import it for what it leaves on
// globalThis.
(function (root) {
  "use strict";
  const MAGIC = 0x45524957;                    // "WIRE": include/daemons_wire.h
  const IDLE = 0, ASKED = 1, ANSWERED = 2, FAILED = 3;
  const EWRAM = 0x02000000, EWRAM_SIZE = 0x40000;
  const GAME_HEAP = 0x1C000, BLOCK = 16, BLOCK_MAGIC = 0xA3A3;   // src/malloc.c: gHeap is EWRAM's first 0x1C000 bytes
  const STR4_MOST = 999;                       // gStringVar4 is 1,000 bytes
  const NEAR = 96;                             // a function's literal pool, either side of the magic in it
  const QUIET_MS = 60000;

  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  const inEwram = (v) => v >= EWRAM && v < EWRAM + EWRAM_SIZE;

  // Where this ROM keeps the handshake, and where its line may go. The engine's two functions (src/daemons_wire.c) hold
  // WIRE_HOST_MAGIC in their literal pools, beside the addresses they use. gDaemonsWire is the one EWRAM address the ROM
  // names nowhere else. gStringVar4 is named by the asking function alone, as is who was last talked to: `maybe` holds
  // both, and the host tells them apart at the ask, when the game has just written EOS into the first.
  // null: a ROM with no WIRE in it (a release before it, or not DAEMONS), or one this cannot read with certainty.
  function findWire(rom) {
    const n = rom.length & ~3, magics = [];
    for (let o = 0; o < n; o += 4) if (rom[o] === 0x57 && u32(rom, o) === MAGIC) magics.push(o);
    if (!magics.length || magics.length > 8) return null;
    const seen = new Map();                    // an EWRAM address -> the magics it stands near
    magics.forEach((m, k) => {
      for (let o = Math.max(0, m - NEAR); o < Math.min(n, m + NEAR + 4); o += 4) {
        const v = u32(rom, o);
        if (inEwram(v)) seen.set(v, (seen.get(v) || new Set()).add(k));
      }
    });
    if (!seen.size) return null;
    const everywhere = new Map([...seen.keys()].map((v) => [v, 0]));
    for (let o = 0; o < n; o += 4) {
      if (rom[o + 3] !== 0x02) continue;
      const v = u32(rom, o);
      if (everywhere.has(v)) everywhere.set(v, everywhere.get(v) + 1);
    }
    const nearOnce = (v) => {                  // the windows can overlap: each word of the ROM counted once
      const at = new Set();
      for (const m of magics) for (let o = Math.max(0, m - NEAR); o < Math.min(n, m + NEAR + 4); o += 4) if (u32(rom, o) === v) at.add(o);
      return at.size;
    };
    const only = [...seen.keys()].filter((v) => everywhere.get(v) === nearOnce(v) && seen.get(v).size === magics.length);
    if (only.length !== 1) return null;
    const wire = only[0];
    if (wire % 4 || wire + 12 > EWRAM + EWRAM_SIZE) return null;
    const maybe = [...seen.keys()].filter((v) => v !== wire && seen.get(v).size === 1 && v + STR4_MOST + 1 <= EWRAM + EWRAM_SIZE
                                                 && (v + STR4_MOST < wire || v >= wire + 12));
    return maybe.length ? { wire, maybe } : null;
  }

  // Every place in the core's heap that is the game's EWRAM: where the game's own heap's first block begins (flag,
  // 0xA3A3, size, prev, next; prev is the heap's start, next the block after it or the start again), with room for all
  // 256 KB. One, once the game has started its heap; none before; more than one only while a copy is about (a save state
  // being written), and then the host waits.
  function findEwram(heap, most = 4) {
    const found = [], n = (heap.length - EWRAM_SIZE) & ~3;
    const words = heap.byteOffset % 4 === 0 ? new Uint32Array(heap.buffer, heap.byteOffset, heap.length >>> 2) : null;
    const word = words ? (o) => words[o >>> 2] : (o) => u32(heap, o);
    for (let o = 0; o <= n; o += 4) {
      const w = word(o);
      if ((w >>> 16) !== BLOCK_MAGIC || (w & 0xFFFF) > 1) continue;
      const size = word(o + 4), prev = word(o + 8), next = word(o + 12);
      if (prev !== EWRAM || size > GAME_HEAP - BLOCK || size % 4) continue;
      if (next === EWRAM) { if (size !== GAME_HEAP - BLOCK) continue; }
      else {
        if (next !== EWRAM + BLOCK + size || next + BLOCK > EWRAM + GAME_HEAP) continue;
        const second = o + (next - EWRAM), w2 = word(second);
        if ((w2 >>> 16) !== BLOCK_MAGIC || (w2 & 0xFFFF) > 1 || word(second + 8) !== EWRAM) continue;
      }
      found.push(o);
      if (found.length >= most) break;
    }
    return found;
  }

  // The player's name, out of the game's save (128 KB of flash: two slots of 14 sectors; SaveBlock2 is the sector whose
  // id is 0, its first 7 bytes the name, in the game's own bytes). The newer slot's. undefined for a game never saved.
  function playerName(save) {
    if (!save || save.length < 0x1000) return undefined;
    let best = -1, at = -1;
    for (let s = 0; s < 28 && (s + 1) * 0x1000 <= save.length; s++) {
      const f = s * 0x1000 + 0xFF4;
      if ((save[f] | (save[f + 1] << 8)) !== 0 || u32(save, f + 4) !== 0x08012025) continue;
      const counter = u32(save, f + 8);
      if (counter > best) { best = counter; at = s * 0x1000; }
    }
    if (at < 0) return undefined;
    let name = "";
    for (let i = 0; i < 7; i++) {
      const c = save[at + i];
      if (c === 0xFF) break;
      name += c >= 0xBB && c <= 0xD4 ? String.fromCharCode(65 + c - 0xBB) : c >= 0xD5 && c <= 0xEE ? String.fromCharCode(97 + c - 0xD5)
            : c >= 0xA1 && c <= 0xAA ? String.fromCharCode(48 + c - 0xA1) : c === 0 ? " " : "";
    }
    return name.trim() || undefined;
  }

  // A line as the hub sends it (hex, the game's bytes) made ready for gStringVar4: glyphs, a new line (FE), a new box
  // (FB) and a scroll (FA) only, so a line cannot play a sound, change a colour or expand a placeholder (as THE MAILBOX
  // refuses them, T-630). It ends at the first EOS. null when it is not that, is empty, or is too long.
  function lineBytes(hex) {
    if (typeof hex !== "string" || hex.length % 2 || !/^[0-9a-fA-F]*$/.test(hex)) return null;
    const out = [];
    for (let i = 0; i < hex.length; i += 2) {
      const b = parseInt(hex.slice(i, i + 2), 16);
      if (b === 0xFF) break;
      if (b >= 0xF7 && b !== 0xFA && b !== 0xFB && b !== 0xFE) return null;
      out.push(b);
    }
    return out.length && out.length <= STR4_MOST ? Uint8Array.from(out) : null;
  }

  // The host. heap() is the core's heap as it is now (it is asked for at every use: the heap moves when it grows);
  // where is findWire's answer; ask({ seq, speaker, mapGroup, mapNum }) resolves to { bytes: hex } for a line, to
  // { fail: true } when the mind's line was refused (the hub is there; the written line this once), and to anything
  // else, or rejects, when no line can be had (then the heartbeat rests). tick() is called many times a second.
  function wireHost({ heap, where, ask, log = () => {}, now = () => Date.now() }) {
    const h = { base: null, quietUntil: 0, asked: null, said: 0, failed: 0, looked: 0, lookAt: 0, seen: null, stopped: false };
    const at = (addr) => h.base + (addr - EWRAM);
    const put32 = (m, o, v) => { m[o] = v & 0xFF; m[o + 1] = (v >>> 8) & 0xFF; m[o + 2] = (v >>> 16) & 0xFF; m[o + 3] = v >>> 24; };

    function locate(m) {                        // sooner at first (the game starts its heap in its first frames), then rarely
      const t = now();
      if (t < h.lookAt) return;
      h.looked++;
      h.lookAt = t + Math.min(500 * 2 ** Math.min(h.looked - 1, 5), 15000);
      const found = findEwram(m);
      // twice running, in the same place (E-69): a save state being freed can look like the game's memory for a moment
      const one = found.length === 1 ? found[0] : null, again = one !== null && one === h.seen;
      h.seen = one;
      if (one !== null && !again) h.lookAt = t + 250;
      if (again) { h.base = one; h.seen = null; log(`the game's memory found, after ${h.looked} look${h.looked === 1 ? "" : "s"}`); }
    }
    function still(m) {                         // the heap's first block is still where it was found
      const o = h.base;
      return o + EWRAM_SIZE <= m.length && m[o + 2] === 0xA3 && m[o + 3] === 0xA3 && u32(m, o + 8) === EWRAM;
    }
    function finish(seq, state) {               // only into the ask it was for, and only while the game still waits
      const m = heap();
      if (h.stopped || !m || h.base === null || !still(m)) return false;
      const w = at(where.wire);
      if (m[w + 4] !== ASKED || (m[w + 8] | (m[w + 9] << 8)) !== seq) return false;
      m[w + 4] = state;
      return true;
    }
    function answer(seq, speaker, mapGroup, mapNum, str4) {
      const fail = (why, quiet) => {
        h.failed++;
        if (quiet) h.quietUntil = now() + QUIET_MS;
        finish(seq, FAILED);
        log(`ask ${seq}: the written line (${why})`);
      };
      let asking;
      try { asking = Promise.resolve(ask({ seq, speaker, mapGroup, mapNum })); } catch (e) { asking = Promise.reject(e); }
      asking.then((r) => {
        if (r && r.fail) return fail("the mind's line was refused", false);
        const bytes = r && lineBytes(r.bytes);
        if (!bytes) return fail("no line came", true);
        const m = heap();
        if (h.stopped || !m || h.base === null || !still(m)) return;
        const w = at(where.wire), s = at(str4);
        if (m[w + 4] !== ASKED || (m[w + 8] | (m[w + 9] << 8)) !== seq) return log(`ask ${seq}: its line came too late`);
        m.set(bytes, s);                        // the words first, then the state
        m[s + bytes.length] = 0xFF;
        m[w + 4] = ANSWERED;
        h.said++;
        log(`ask ${seq}: said (${bytes.length} bytes)`);
      }, (e) => fail(String((e && e.message) || e).slice(0, 80), true));
    }

    h.tick = () => {
      if (h.stopped) return;
      const m = heap();
      if (!m) return;
      if (h.base !== null && !still(m)) { h.base = null; h.asked = null; h.lookAt = 0; h.looked = 0; h.seen = null; }
      if (h.base === null) { locate(m); if (h.base === null) return; }
      const w = at(where.wire), quiet = now() < h.quietUntil;
      if (!quiet) put32(m, w, MAGIC);
      if (m[w + 4] !== ASKED) { h.asked = null; return; }
      const seq = m[w + 8] | (m[w + 9] << 8);
      if (h.asked === seq) return;
      h.asked = seq;
      const str4 = where.maybe.filter((a) => m[at(a)] === 0xFF);   // DaemonsWire_Ask has just ended it there
      if (quiet || str4.length !== 1) {
        h.failed++;
        m[w + 4] = FAILED;
        return log(`ask ${seq}: the written line (${quiet ? "resting" : "where its line goes is not certain"})`);
      }
      answer(seq, m[w + 5], m[w + 6], m[w + 7], str4[0]);
    };
    h.stop = () => { h.stopped = true; };
    return h;
  }

  root.DaemonsWire = { MAGIC, IDLE, ASKED, ANSWERED, FAILED, EWRAM, EWRAM_SIZE, QUIET_MS, findWire, findEwram, playerName, lineBytes, wireHost };
})(globalThis);
