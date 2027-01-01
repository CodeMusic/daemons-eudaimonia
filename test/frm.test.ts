// E-27: the FRM's pages -- what is served and what never is, what a visitor sees, and what feedback becomes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { askAbout, askHow, bestSuited, type Feature, Frm, type Run } from "../src/frm.ts";
import { makeServer } from "../src/server.ts";
import { Speaker } from "../src/speak.ts";

function daemons() {
  const root = mkdtempSync(join(tmpdir(), "eud-frm-"));
  const put = (p: string, s: string) => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), s); };
  put("FRM/index.html", "<!doctype html><html><body>all</body></html>\n");
  put("FRM/refinement.html", "not this one");
  put("FRM/R1C1F Forward/demo.html", "<!doctype html><html><body><script>let a = 1;</script></body>\n</html>\n");
  put("FRM/R1C1F Forward/retro.html", "<html><body><script>bad()</script></body></html>\n");
  put("FRM/R1C1F Forward/T-604.mp3", "0123456789");
  put("FRM/R1C1F Forward/T-604.json", JSON.stringify({ name: "colour | by song", lane: "game", tickets: ["T-604", "T-605"] }));
  put("FRM/R1C1F Forward/C-510.json", JSON.stringify({ name: "a room", lane: "nobody", tickets: ["C-510"] }));
  put("FRM/R3L Latent/demo.html", "<!doctype html><html><body>latent</body></html>\n");
  put("FRM/R3L Latent/T-1.mp3", "0123456789");
  put("FRM/R3L Latent/retro.html", "<!doctype html><html><body>latent, looked back on</body></html>\n");
  put("FRM/R1C3H Horizon/demo.html", "<!doctype html><html><body>horizon</body></html>\n");
  put("FRM/R3L Forward/demo.html", "<!doctype html><html><body>wrong word</body></html>\n");
  put("FRM/R1C1F Horizon/demo.html", "<!doctype html><html><body>wrong word</body></html>\n");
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
  for (const p of ["FRM/refinement.html", "FRM/R1C1F%20Forward/T-604.json", "qa/screenshots/private/secret.png", "qa/screenshots/2026-11-22/linked.png",
                   "qa/screenshots/2026-11-22/..%2Fprivate%2Fsecret.png", "docs/private/HANDOFF.md", "FRM/../docs/private/HANDOFF.md", "%", ""])
    assert.equal(f.find(p), null, p);
});

test("a LATENT cycle's ShowCase is served", () => {
  const f = new Frm({ root: daemons() });
  const page = f.find("FRM/R3L%20Latent/demo.html");
  assert.deepEqual([page?.kind, page?.page, page?.cycle], ["demo", true, "R3L"]);
  assert.equal(f.find("FRM/R3L%20Latent/T-1.mp3")?.cycle, "R3L");
  assert.equal(f.find("FRM/R3L%20Forward/demo.html"), null);      // a cycle's folder says its own kind
  assert.equal(f.find("FRM/R1C1F%20Horizon/demo.html"), null);
  assert.ok(f.shown().includes("R3L"));
  assert.match(f.words("demo", "R3L") ?? "", /latent/);
  const retro = f.find("FRM/R3L%20Latent/retro.html");
  assert.deepEqual([retro?.kind, retro?.page, retro?.cycle], ["retro", true, "R3L"]);
  const horizon = f.find("FRM/R1C3H%20Horizon/demo.html");
  assert.deepEqual([horizon?.kind, horizon?.page, horizon?.cycle], ["demo", true, "R1C3H"]);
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

test("sent again with the same id, it is answered and not written twice", async () => {
  let ran = 0;
  const f = new Frm({ root: daemons(), run: async () => { ran++; return "T-900: opened"; } }), item = { feature: "T-604", wants: "change", text: "a", id: "one" };
  assert.deepEqual(await f.submit("R1C1F", [item]), await f.submit("R1C1F", [item]));
  await f.submit("R1C1F", [{ ...item, id: "two" }]);
  assert.equal(ran, 2);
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

const FEATURE: Feature = { name: "two ways of speaking", lane: "story", lead: "ALPHA", tickets: ["T-657"], with: [{ daemon: "BRAVO", lane: "pi-zero" }],
  lines: [{ speaker: "ALPHA", text: "The mainland speaks in words." }, { speaker: "BRAVO", text: "The islands speak with emoji pictures." }] };

test("E-28: the daemon named, the lane named, the one whose words it was, or else the lead", () => {
  const who = (q: string) => bestSuited(FEATURE, q).daemon;
  assert.equal(who("Bravo, why?"), "BRAVO");
  assert.equal(who("what did the Pi Zero lane do?"), "BRAVO");
  assert.equal(who("which islands have emoji?"), "BRAVO");
  assert.equal(who("why on the mainland?"), "ALPHA");
  assert.equal(who("?"), "ALPHA");
});

test("E-28: what it is told fits what the hub takes", () => {
  assert.ok(askHow("ALPHA", "story", "n".repeat(120)).length < 2000);
  const t = { id: "T-657", project: "daemons", title: "t", status: "Closed", lane: "story", order: 1, updated: "", closed: null, description: "long ".repeat(9000), fields: [], notes: [{ at: "", by: "x", text: "a note" }] };
  const about = askAbout(FEATURE, [t]);
  assert.ok(about.length <= 8000);
  assert.match(about, /BRAVO: The islands/);
  assert.match(about, /T-657 \(Closed\).*a note/);
});

test("E-28 over HTTP: anyone who can read the demo asks; its answer comes with a voice; a shut demo answers nobody outside", async () => {
  const root = daemons(), web = mkdtempSync(join(tmpdir(), "eud-ask-"));
  writeFileSync(join(root, "FRM/R1C1F Forward/T-604.json"), JSON.stringify({ name: "colour by song", lane: "game", lead: "BOOTROM", with: [], tickets: ["T-604"], lines: [] }));
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: { 7: { name: "BOOTROM", number: "007", types: ["A"], category: "x", art: { front: "gfx/daemons/bootrom_front.png" } } } }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const asked: any[] = [];
  let up = true;
  const speaker = new Speaker({ hub: null, lane: async () => null, waiting: async () => [], daemon: () => null, ask: async (_m, path, body) => {
    asked.push({ path, ...JSON.parse(body) });
    if (!up) throw new Error("away");
    return new Response(JSON.stringify(path === "/api/ai/say" ? { answer: "It **colours** in." } : { audioBase64: Buffer.from("ID3").toString("base64") }));
  } });
  const frm = new Frm({ root, file: join(web, "frm.json") });
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), root), web, frm, speaker, log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const ask = (b: object) => fetch(base + "/api/frm/ask", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ cycle: "R1C1F", feature: "T-604", ...b }) });
  try {
    const r = await (await ask({ question: "How?", voice: true, history: [{ said: "a", answer: "b" }, { said: 1 }, null] })).json();
    assert.equal(r.text, "It colours in.");
    assert.equal(r.daemon, "BOOTROM");
    assert.equal(asked[0].species, 7);
    assert.equal(asked[0].ask, "How?");
    assert.deepEqual(asked[0].history, [{ said: "a", answer: "b" }]);
    await new Promise((ok) => setTimeout(ok, 30));
    assert.equal(await (await fetch(`${base}/api/speak/${r.id}/voice`)).text(), "ID3");
    const muted = await (await ask({ question: "How?" })).json();
    assert.equal(muted.voice, "none");
    assert.equal(asked.filter((a) => a.path === "/api/ai/speak").length, 1, "muted, no voice is made");
    for (const [b, status] of [[{ question: " " }, 400], [{ question: "x".repeat(601) }, 400], [{ question: "a", feature: "T-9" }, 404], [{ question: "a", cycle: "../x" }, 404]] as const)
      assert.equal((await ask(b)).status, status);
    up = false;
    assert.equal((await ask({ question: "How?" })).status, 503);
    up = true;
    frm.setPublic("demo", false);
    assert.equal((await ask({ question: "How?" })).status, 401);
    frm.setPublic("demo", true);
    for (let i = 0; i < 7; i++) await ask({ question: "Again?" });
    assert.equal((await ask({ question: "Again?" })).status, 429);
  } finally { server.close(); server.closeAllConnections(); }
});
