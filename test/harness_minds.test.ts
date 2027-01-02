// THE GAME'S MINDS AS HARNESSES (E-193): the Tiiny, seer, and the mind hub that asks the hub which of them to use.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Fields, useFields } from "../src/company.ts";
import { askHub, resolveMind } from "../src/harness_minds.ts";
import { atHome, goesOut, type Harness, HarnessKeys, KINDS, readiness } from "../src/harnesses.ts";
import { makeServer } from "../src/server.ts";

const HUB_KEY = "hub-key-one", TIINY_KEY = "tiiny-key-one", SEER_KEY = "seer-key-one";
afterEach(() => useFields(new Fields()));

/** answers each path as told; what it was asked, with which key, is in `seen` */
async function serve(paths: Record<string, { status?: number; body: unknown; needs?: string | null }>) {
  const seen: string[] = [];
  const s = createServer((q, r) => {
    seen.push(`${q.url} ${q.headers.authorization ?? "-"}`);
    const p = paths[q.url ?? ""], ok = p && (!p.needs || q.headers.authorization === `Bearer ${p.needs}`);
    r.writeHead(!p ? 404 : ok ? p.status ?? 200 : 401, { "content-type": "application/json" });
    r.end(JSON.stringify(ok ? p.body : { error: "no" }));
  });
  await new Promise<void>((done) => s.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, seen, close: () => { s.close(); s.closeAllConnections(); } };
}
const hubSaying = (url: string, ok: boolean, needs: string | null = HUB_KEY) => ({ "/api/talk/settings": { needs, body: { tiiny: { url }, health: { tiiny: { ok } } } } });
const minds = (needs: string, models: string[]) => ({ "/v1/models": { needs, body: { data: models.map((id) => ({ id })) } } });
const row = (o: Partial<Harness>): Harness => ({ id: "provider-9", name: "x", kind: "openai", url: "", model: "", code: false, most: 0, price: null, tested: "", ...o });

test("the game's three minds are kinds, at home and free, but for seer's OpenRouter models", () => {
  assert.deepEqual(KINDS.filter((k) => ["mind", "tiiny", "seer"].includes(k.id)).map((k) => [k.id, k.keyed]), [["mind", false], ["tiiny", true], ["seer", true]]);
  assert.deepEqual(["http://openai.api.tiiny/v1", "http://roverbyteseer:4000/v1", "http://daemons-hearth:4730", "https://x.tiiny.example.com"].map(atHome), [true, true, true, false]);
  const seer = row({ kind: "seer", url: "http://roverbyteseer:4000/v1", model: "tiiny-35b", tested: "2027-01-02T10:00:00Z" });
  assert.deepEqual([goesOut(seer), readiness(seer, 0).runs], [false, true]);
  const routed = { ...seer, model: "or-muse-glimmer" };
  assert.equal(goesOut(routed), true, "an or-* model is OpenRouter's, through seer");
  assert.match(readiness(routed, 0).why, /prices are not known/);
});

test("the hub is asked which mind, with the key it paired for this site, and is believed only when it is well", async () => {
  const seerHub = await serve(hubSaying("http://roverbyteseer:4000/v1", true)), tiinyHub = await serve(hubSaying("http://openai.api.tiiny/v1", true));
  const ill = await serve(hubSaying("http://openai.api.tiiny/v1", false)), elsewhere = await serve(hubSaying("http://10.0.0.9:8080/v1", true));
  try {
    assert.equal((await askHub(seerHub.url, HUB_KEY)).mind, "seer");
    assert.equal((await askHub(tiinyHub.url, HUB_KEY)).mind, "tiiny");
    assert.deepEqual(await askHub(ill.url, HUB_KEY), { mind: null, lead: "The hub's mind is not well now." });
    assert.match((await askHub(elsewhere.url, HUB_KEY)).lead, /no harness here speaks to/);
    assert.match((await askHub(seerHub.url, "")).lead, /wants the key it paired/);
    assert.equal((await askHub("http://127.0.0.1:9", HUB_KEY)).lead, "The hub could not be asked which mind.");
  } finally { for (const s of [seerHub, tiinyHub, ill, elsewhere]) s.close(); }
});

test("the mind hub speaks through the mind the hub names, else the Tiiny, then seer, and never OpenRouter", async () => {
  const tiiny = await serve(minds(TIINY_KEY, ["Qwen/Qwen3.6-35B-A3B"])), seer = await serve(minds(SEER_KEY, ["tiiny-35b", "or-muse-glimmer"]));
  const hub = await serve(hubSaying("http://roverbyteseer:4000/v1", true)), ill = await serve(hubSaying("http://openai.api.tiiny/v1", false, null));
  const T = row({ id: "provider-1", name: "Desk Tiiny", kind: "tiiny", url: `${tiiny.url}/v1`, model: "Qwen/Qwen3.6-35B-A3B" });
  const S = row({ id: "provider-2", name: "Seer", kind: "seer", url: `${seer.url}/v1`, model: "tiiny-35b" });
  const keys: Record<string, string> = { "provider-1": TIINY_KEY, "provider-2": SEER_KEY }, key = (h: Harness) => keys[h.id] ?? "";
  const mind = row({ id: "provider-3", name: "Mind", kind: "mind", url: hub.url, code: true, most: 0, tested: "2027-01-02T10:00:00Z" });
  const ask = (m: Harness, harnesses: Harness[], hubKey = HUB_KEY) => resolveMind(m, { hub: { url: hub.url, key: hubKey }, harnesses, key });
  try {
    const bySeer = await ask(mind, [T, S]);
    assert.equal(bySeer.words, "The hub's mind is the Tiiny through seer, and it is well. Seer answered, with tiiny-35b.");
    assert.deepEqual([bySeer.ok, bySeer.stand?.kind, bySeer.stand?.url, bySeer.stand?.id, bySeer.stand?.code, bySeer.key], [true, "seer", S.url, "provider-3", true, SEER_KEY], "it stays the mind hub, spoken through seer");
    assert.deepEqual(hub.seen, [`/api/talk/settings Bearer ${HUB_KEY}`]);

    const unasked = await ask({ ...mind, url: ill.url }, [S, T]);
    assert.equal(unasked.words, "The hub's mind is not well now. Desk Tiiny answered, with Qwen/Qwen3.6-35B-A3B.");
    assert.deepEqual(ill.seen, ["/api/talk/settings -"], "the site's hub key goes only to the hub it was paired with");

    const noTiiny = await ask({ ...mind, url: ill.url }, [{ ...T, url: "http://127.0.0.1:9/v1" }, S]);
    assert.equal(noTiiny.words, "The hub's mind is not well now. So seer answered in its place. Seer answered, with tiiny-35b.");

    const routed = await ask({ ...mind, model: "or-muse-glimmer" }, [S]);
    assert.equal(routed.ok, false);
    assert.match(routed.words, /one of OpenRouter's, which the mind hub never uses/);
    assert.deepEqual(seer.seen.filter((s) => s.includes("or-")), [], "nothing is asked of it");

    assert.match((await ask(mind, [])).words, /no Tiiny or seer harness/);
    assert.match((await ask(mind, [{ ...T, model: "" }])).words, /Desk Tiiny has no model/);
    const none = await ask(mind, [{ ...T, url: "http://127.0.0.1:9/v1" }]);
    assert.match(none.words, /^The hub's mind is the Tiiny through seer, and it is well\. Nothing answered: Desk Tiiny: Nothing answers there\.$/);
  } finally { for (const s of [tiiny, seer, hub, ill]) s.close(); }
});

test("over HTTP: TEST of a mind hub names the mind that answered, and never a key", async () => {
  const at = mkdtempSync(join(tmpdir(), "eud-minds-")), tiiny = await serve(minds(TIINY_KEY, ["Qwen/Qwen3.5-9B"])), hub = await serve(hubSaying("http://openai.api.tiiny/v1", true));
  writeFileSync(join(at, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10), fields = new Fields(join(at, "fields.json")), harnessKeys = new HarnessKeys(join(at, "keys.json"));
  await accounts.open(); useFields(fields);
  const server = makeServer({ accounts, avatars: new Avatars(join(at, "cards.json"), at), web: at, fields, harnessKeys, hub: { url: hub.url, key: HUB_KEY }, log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  try {
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = signin.headers.get("set-cookie")!.split(";")[0], all: string[] = [];
    const post = async (path: string, b: object) => { const r = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json", origin: base, cookie }, body: JSON.stringify(b) }), t = await r.text(); all.push(t); return JSON.parse(t) as any; };
    await post("/api/company", { do: "provider-add", name: "Desk Tiiny", kind: "tiiny", url: `${tiiny.url}/v1`, model: "Qwen/Qwen3.5-9B", key: TIINY_KEY });
    const org = await post("/api/company", { do: "provider-add", name: "Mind", kind: "mind", url: hub.url, model: "" });
    assert.deepEqual(org.org.providers.map((p: any) => [p.kind, p.keyed, p.runs || p.why]), [["tiiny", true, "its TEST has not passed yet"], ["mind", false, "its TEST has not passed yet"]]);
    const t = await post("/api/company/harness", { provider: "provider-2" });
    assert.deepEqual(t, { ok: true, words: "The hub's mind is the Tiiny, and it is well. Desk Tiiny answered, with Qwen/Qwen3.5-9B.", models: ["Qwen/Qwen3.5-9B"] });
    assert.notEqual(fields.providers()[1].tested, "", "a mind hub whose TEST passed may be woken");
    assert.ok(all.every((x) => !x.includes(TIINY_KEY) && !x.includes(HUB_KEY)), "no key in any answer");
  } finally { server.close(); server.closeAllConnections(); tiiny.close(); hub.close(); }
});
