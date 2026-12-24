// THE FARM'S LOGO over HTTP (E-162): who draws, chooses and discards, what a visitor and a member are given, and the
// logo a ShowCase keeps when the farm's changes.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Fields } from "../src/company.ts";
import { CeremonyGuests } from "../src/ceremony_guests.ts";
import { Farm } from "../src/farm.ts";
import { FarmMarks } from "../src/farm_marks.ts";
import { Frm } from "../src/frm.ts";
import { writePng } from "../src/png.ts";
import { makeServer } from "../src/server.ts";
import { barn } from "./barn_sheet.ts";

const WEB = join(import.meta.dirname, "..", "web");
async function site(o: Record<string, unknown> = {}) {
  const root = mkdtempSync(join(tmpdir(), "frm-")), page = "<!doctype html><html><head><title>t</title></head><body><main>words</main></body>\n</html>\n";
  const showcase = (c: string) => { const d = join(root, "FRM", `${c} Forward`); mkdirSync(d, { recursive: true }); writeFileSync(join(d, "demo.html"), page); writeFileSync(join(d, "retro.html"), page); };
  showcase("R1C1F");
  const accounts = new Accounts(null, 1 << 10), farmMarks = new FarmMarks(), farm = new Farm(null, (id) => farmMarks.has(id)), asks: string[] = [];
  const draws = async (w: string, as?: (w: string) => string) => { asks.push(as!(w)); if (w === "fail please") throw new Error("it said 500"); return writePng(barn()); };
  const frm = new Frm({ root, file: join(root, "frm.json") } as any);
  const server = makeServer({ accounts, avatars: new Avatars("/nowhere", "/nowhere"), web: WEB, engine: "t", log: () => {}, fields: new Fields(), farm, farmMarks, frm, draws, ...o } as any);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, jar: Record<string, string> = {};
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", origin: base, ...(jar[who] ? { cookie: jar[who] } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const c = r.headers.get("set-cookie"); if (c) jar[who] = c.split(";")[0];
    const t = await r.text(); return { status: r.status, type: r.headers.get("content-type"), cache: r.headers.get("cache-control"), text: t, body: t.startsWith("{") ? JSON.parse(t) : null };
  };
  await accounts.open();
  await call("admin", "POST", "/api/signin", { name: "admin", password: "admin" }); await call("admin", "POST", "/api/password", { old: "admin", new: "a-long-one-for-tests" });
  const made = await call("admin", "POST", "/api/accounts", { name: "wren", kind: "person" });
  await call("wren", "POST", "/api/signin", { name: "wren", password: made.body.secret }); await call("wren", "POST", "/api/password", { old: made.body.secret, new: "another-long-one-here" });
  const draw = async (words: string) => { const s = await call("admin", "POST", "/api/farm-marks", { do: "draw", words }); assert.equal(s.status, 202); for (;;) { const j = (await call("admin", "GET", `/api/farm-marks/job/${s.body.job}`)).body; if (j.state !== "thinking") return j; await new Promise((r) => setTimeout(r, 5)); } };
  const use = (mark: string) => call("admin", "POST", "/api/company", { farm: { mark } });
  return { call, draw, use, asks, showcase, farm, frm, server };
}

test("only an admin draws, chooses and discards; everyone is given the logo in use, and no other, nor its words", async () => {
  const { call, draw, use, asks, server } = await site();
  try {
    for (const p of ["/farm-mark", "/farm-mark-quiet"]) assert.equal((await call("nobody", "GET", p)).status, 404, "none yet");
    const j = await draw("a secret red barn"); assert.equal(j.state, "done"); const id = j.result.id; assert.match(asks[0], /logo of a secret red barn/);
    assert.match((await draw("fail please")).error, /did not answer/);
    for (const who of ["nobody", "wren"]) {
      const no = who === "wren" ? 403 : 401;
      assert.equal((await call(who, "GET", "/api/farm-marks")).status, no);
      for (const b of [{ do: "draw", words: "a fox" }, { do: "discard", id }]) assert.equal((await call(who, "POST", "/api/farm-marks", b)).status, no);
      assert.equal((await call(who, "POST", "/api/company", { farm: { mark: id } })).status, no);
      assert.equal((await call(who, "GET", `/farm-mark?id=${id}`)).status, 404, "one not in use");
    }
    assert.equal((await call("admin", "GET", `/farm-mark?id=${id}`)).type, "image/png");
    assert.equal((await use("0123456789abcdef")).status, 404); assert.equal((await use(id)).body.farm.mark, id);
    for (const who of ["nobody", "wren", "admin"]) {
      const full = await call(who, "GET", "/farm-mark"); assert.deepEqual([full.status, full.type, full.cache], [200, "image/png", "no-cache"]);
      assert.equal((await call(who, "GET", "/farm-mark-quiet")).status, 200); assert.match((await call(who, "GET", "/farm.css")).text, /farm-mark-quiet/);
    }
    for (const who of ["nobody", "wren"]) for (const p of ["/farm.css", "/api/me", "/api/company", "/api/farm-marks", "/frm/FRM/R1C1F%20Forward/demo.html"]) assert.doesNotMatch((await call(who, "GET", p)).text, /secret red barn/, p);
    assert.equal((await call("admin", "POST", "/api/farm-marks", { do: "discard", id })).status, 409);
    await use("sprout"); assert.equal((await call("nobody", "GET", "/farm-mark")).type, "image/svg+xml");
    const list = (await call("admin", "POST", "/api/farm-marks", { do: "discard", id })).body; assert.deepEqual(list.marks.map((m: any) => m.id), ["sprout"]);
    for (const b of [{}, { do: "wear" }, { do: "discard", id: ["sprout"] }, { do: "discard", id: "sprout" }, { do: "draw", words: "<b>" }]) assert.ok((await call("admin", "POST", "/api/farm-marks", b)).status >= 400, JSON.stringify(b));
    for (const q of ["id=../accounts", "cycle=../x", "cycle=constructor", "id=__proto__"]) assert.ok([200, 404].includes((await call("nobody", "GET", `/farm-mark?${q}`)).status), q);
  } finally { server.close(); }
});

test("a ShowCase keeps the logo and the colours it was made with, though nobody had opened it", async () => {
  const { call, draw, use, showcase, server } = await site(), at = (c: string, k = "demo") => call("nobody", "GET", `/frm/FRM/${c}%20Forward/${k}.html`);
  try {
    await use("sprout");   // the first: R1C1F was there before there was a logo
    assert.doesNotMatch((await at("R1C1F")).text, /farm-mark/); assert.equal((await call("nobody", "GET", "/farm-mark?cycle=R1C1F")).status, 404);
    assert.match((await at("R1C1F", "retro")).text, /url\("\/farm-mark-quiet"\)/, "a retro is one of the ceremonies: today's logo");
    showcase("R1C2F"); assert.match((await at("R1C2F")).text, /url\("\/farm-mark-quiet\?cycle=R1C2F"\)/);
    await call("admin", "POST", "/api/company", { farm: { colours: { accent: "#a8d8ff" } } });   // nobody opened it
    assert.match((await call("nobody", "GET", "/farm-mark?cycle=R1C2F")).text, /#e9c46a/); assert.match((await call("nobody", "GET", "/farm-mark")).text, /#a8d8ff/);
    showcase("R1C3F"); const id = (await draw("a barn")).result.id; await use(id); await use("");
    assert.match((await call("nobody", "GET", "/farm-mark?cycle=R1C3F")).text, /#a8d8ff/); assert.equal((await call("nobody", "GET", "/farm-mark")).status, 404);
    showcase("R1C4F"); await use(id); showcase("R1C5F"); await use("sprout");
    assert.equal((await call("nobody", "GET", "/farm-mark?cycle=R1C4F")).status, 404); assert.equal((await call("nobody", "GET", "/farm-mark?cycle=R1C5F")).type, "image/png");
    assert.match((await call("admin", "POST", "/api/farm-marks", { do: "discard", id })).body.error, /ShowCase/);
    assert.equal((await use("nope")).status, 404); showcase("R1C6F");
    await call("admin", "POST", "/api/company", { farm: { name: "Orchard" } }); assert.match((await at("R1C6F")).text, /cycle=R1C6F/, "a name is no change of the logo");
  } finally { server.close(); }
});

test("a visitor is not told that a ShowCase they can't open keeps a logo: it answers as a cycle with none does", async () => {
  const ceremonyGuests = new CeremonyGuests(null), { call, use, showcase, frm, server } = await site({ ceremonyGuests }), blue = { farm: { colours: { accent: "#a8d8ff" } } };
  const get = async (who: string, c: string, q = "") => { const r = await call(who, "GET", `/farm-mark${q}?cycle=${c}`); return [r.status, r.type, r.text]; };
  try {
    await use("sprout"); showcase("R1C2F"); await call("admin", "POST", "/api/company", blue);
    const none = await get("nobody", "R9C9F"); assert.match(String(none[2]), /#a8d8ff/); assert.match(String((await get("nobody", "R1C2F"))[2]), /#e9c46a/, "open: its own");
    const shutTo = async () => { for (const q of ["", "-quiet"]) for (const c of ["R1C1F", "R1C2F"]) assert.deepEqual(await get("nobody", c, q), await get("nobody", "R9C9F", q), c + q); assert.match(String((await get("wren", "R1C2F"))[2]), /#e9c46a/, "a member still sees its own"); };
    ceremonyGuests.lock("showcases:R1C2F", "game", true); ceremonyGuests.lock("showcases:R1C1F", "game", true); await shutTo();
    ceremonyGuests.lock("showcases:R1C2F", "game", false); assert.match(String((await get("nobody", "R1C2F"))[2]), /#e9c46a/);
    frm.setPublic("demo", false); await shutTo();
  } finally { server.close(); }
});

test("with no Tiiny the stock logo still works, and a site that keeps no logos is as it was", async () => {
  const a = await site({ draws: null }); try {
    const v = (await a.call("admin", "GET", "/api/farm-marks")).body; assert.equal(v.draws, false); assert.equal((await a.call("admin", "POST", "/api/farm-marks", { do: "draw", words: "a fox" })).status, 503); assert.equal((await a.use("sprout")).status, 200);
  } finally { a.server.close(); }
  const b = await site({ farmMarks: null }); try { assert.equal((await b.call("nobody", "GET", "/farm-mark")).status, 404); assert.equal((await b.call("nobody", "GET", "/farm.css")).text, ""); assert.equal((await b.call("nobody", "GET", "/frm/FRM/R1C1F%20Forward/demo.html")).status, 200); } finally { b.server.close(); }
});

test("the pages that carry the quiet logo say so, and its part of SETTINGS never asks with the browser's own boxes", () => {
  for (const p of ["web/workspace.html", "web/workspace_guest.html", "web/ceremonies.html", "fields/web/index.html", "fields/web/dmail.html"]) assert.match(readFileSync(join(WEB, "..", p), "utf8"), /<body class="[^"]*\bmarked\b/, p);
  assert.doesNotMatch(readFileSync(join(WEB, "company_mark.js"), "utf8"), /\b(confirm|alert|prompt)\(/);
});
