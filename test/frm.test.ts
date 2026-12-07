// E-27: the FRM's pages -- what is served and what never is, what a visitor sees, and what feedback becomes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Frm, type Run } from "../src/frm.ts";
import { makeServer } from "../src/server.ts";

function daemons() {
  const root = mkdtempSync(join(tmpdir(), "eud-frm-"));
  const put = (p: string, s: string) => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), s); };
  put("FRM/index.html", "<!doctype html><html><body>all</body></html>\n");
  put("FRM/grooming.html", "not this one");
  put("FRM/R1C1F Forward/demo.html", "<!doctype html><html><body><script>let a = 1;</script></body>\n</html>\n");
  put("FRM/R1C1F Forward/retro.html", "<html><body><script>bad()</script></body></html>\n");
  put("FRM/R1C1F Forward/T-604.mp3", "0123456789");
  put("FRM/R1C1F Forward/T-604.json", JSON.stringify({ name: "colour | by song", lane: "game", tickets: ["T-604", "T-605"] }));
  put("FRM/R1C1F Forward/C-510.json", JSON.stringify({ name: "a room", lane: "nobody", tickets: ["C-510"] }));
  put("gfx/daemons/bootrom_front.png", "png");
  put("qa/screenshots/2026-11-22/a picture.png", "png");
  put("qa/screenshots/private/secret.png", "secret");
  put("docs/private/HANDOFF.md", "secret");
  symlinkSync(join(root, "qa/screenshots/private/secret.png"), join(root, "qa/screenshots/2026-11-22/linked.png"));
  return root;
}

test("only the FRM's own pages, sounds and public pictures are found", () => {
  const f = new Frm({ root: daemons() });
  for (const p of ["FRM/index.html", "FRM/R1C1F%20Forward/demo.html", "FRM/R1C1F%20Forward/T-604.mp3", "gfx/daemons/bootrom_front.png", "qa/screenshots/2026-11-22/a%20picture.png"])
    assert.ok(f.find(p), p);
  for (const p of ["FRM/grooming.html", "FRM/R1C1F%20Forward/T-604.json", "qa/screenshots/private/secret.png", "qa/screenshots/2026-11-22/linked.png",
                   "qa/screenshots/2026-11-22/..%2Fprivate%2Fsecret.png", "docs/private/HANDOFF.md", "FRM/../docs/private/HANDOFF.md", "%", ""])
    assert.equal(f.find(p), null, p);
});

test("a demo's own script is allowed by its hash; a retro's is not", () => {
  const f = new Frm({ root: daemons() });
  const demo = f.html(f.find("FRM/R1C1F Forward/demo.html")!), retro = f.html(f.find("FRM/R1C1F Forward/retro.html")!);
  assert.match(demo.csp, /script-src 'self' 'sha256-[^']+'/);
  assert.match(demo.body, /src="\/frm\.js"/);
  assert.doesNotMatch(retro.csp, /sha256/);
  assert.doesNotMatch(retro.body, /frm\.js/);
});

test("settings that can't be read make everything private", () => {
  const root = daemons(), file = join(root, "frm.json"), f = new Frm({ root, file });
  assert.deepEqual(f.public(), { index: true, demo: true, retro: true });
  f.setPublic("demo", false);
  assert.deepEqual(new Frm({ root, file }).public(), { index: true, demo: false, retro: true });
  writeFileSync(file, "{");
  assert.deepEqual(f.public(), { index: false, demo: false, retro: false });
  assert.throws(() => f.setPublic("everything", true));
});

test("a change becomes a ticket for the feature's lane, related to its tickets; a thought becomes a note", async () => {
  const ran: string[][] = [];
  const run: Run = async (a) => { ran.push(a); return "T-900: opened, Backlog, for game  http://x/1\n"; };
  const f = new Frm({ root: daemons(), run, day: () => "2026-12-07" });
  assert.deepEqual(await f.submit("R1C1F", [{ feature: "T-604", wants: "change", text: "brighter\nplease | now" }, { feature: "C-510", wants: "note", text: "lovely" }]),
                   [{ feature: "T-604", ok: true, ticket: "T-900" }, { feature: "C-510", ok: true }]);
  assert.deepEqual(ran[0], ["new", "--lane=playground", "--to=game", "--project=daemons", "--title=R1C1F demo, colour / by song: brighter please / now",
    "--body=brighter please / now", "--where=T-604, T-605", "--from=the user, 2026-12-07, on the R1C1F demo", "--relate", "T-604", "T-605"]);
  assert.deepEqual(ran[1], ["note", "C-510", "--lane=playground", "--text=**Feedback** (*the user, 2026-12-07, on the R1C1F demo*): lovely"]);
});

test("one that fails is said and the rest are written; nonsense writes nothing", async () => {
  let ran = 0;
  const f = new Frm({ root: daemons(), run: async (a) => { ran++; if (a.includes("--project=daemons")) throw new Error("Redmine is unreachable"); return "C-900: opened"; } });
  const said = await f.submit("R1C1F", [{ feature: "T-604", wants: "change", text: "a" }, { feature: "C-510", wants: "change", text: "b" }]);
  assert.deepEqual(said.map((s) => s.ok), [false, true]);
  assert.match(said[0].error!, /unreachable/);
  ran = 0;
  for (const [c, items] of [["R9C9F", [{ feature: "T-604", wants: "note", text: "a" }]], ["../R1C1F", []], ["R1C1F", []], ["R1C1F", [null]],
                            ["R1C1F", [{ feature: "T-604", wants: "note", text: "ok" }, { feature: "T-999", wants: "note", text: "a" }]],
                            ["R1C1F", [{ feature: "T-604", wants: "note", text: "x".repeat(2001) }]]])
    await assert.rejects(f.submit(c, items));
  assert.equal(ran, 0);
});

test("over HTTP: a visitor reads, hears in parts and changes nothing; an admin shuts the door and gives feedback", async () => {
  const root = daemons(), web = mkdtempSync(join(tmpdir(), "eud-frm-web-"));
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), web), web, frm: new Frm({ root, file: join(web, "frm.json"), run: async () => "T-900: opened" }), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, demo = `${base}/frm/FRM/R1C1F%20Forward/demo.html`;
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const post = (path: string, body: unknown, cookie = "") => fetch(base + path, { method: "POST", headers: { "content-type": "application/json", origin: base, cookie }, body: JSON.stringify(body) });
  try {
    assert.equal((await fetch(base + "/frm/")).url, `${base}/frm/FRM/index.html`);
    assert.equal((await fetch(demo)).status, 200);
    const part = await fetch(`${base}/frm/FRM/R1C1F%20Forward/T-604.mp3`, { headers: { range: "bytes=2-4" } });
    assert.equal(part.status, 206);
    assert.equal(part.headers.get("content-range"), "bytes 2-4/10");
    assert.equal(await part.text(), "234");
    assert.equal((await fetch(`${base}/frm/FRM/R1C1F%20Forward/T-604.mp3`, { headers: { range: "bytes=50-" } })).status, 416);
    const items = [{ feature: "T-604", wants: "change", text: "more" }];
    assert.equal((await post("/api/frm", { kind: "demo", public: false })).status, 401);
    assert.equal((await post("/api/frm/feedback", { cycle: "R1C1F", items })).status, 401);
    const agent = await accounts.make(admin, "game", "agent", false, null);
    assert.equal((await fetch(base + "/api/frm", { headers: { authorization: `Bearer ${agent.secret}` } })).status, 403);

    const cookie = (await post("/api/signin", { name: "admin", password: "admin" })).headers.get("set-cookie")!.split(";")[0];
    assert.deepEqual((await (await post("/api/frm/feedback", { cycle: "R1C1F", items }, cookie)).json()).said, [{ feature: "T-604", ok: true, ticket: "T-900" }]);
    assert.equal((await post("/api/frm", { kind: "demo", public: false }, cookie)).status, 200);
    assert.equal((await fetch(demo, { redirect: "manual" })).status, 302);
    assert.equal((await fetch(`${base}/frm/FRM/R1C1F%20Forward/T-604.mp3`)).status, 404);
    assert.equal((await fetch(demo, { headers: { cookie } })).status, 200);
    assert.equal((await fetch(base + "/frm/FRM/index.html")).status, 200);
  } finally { server.close(); server.closeAllConnections(); }
});
