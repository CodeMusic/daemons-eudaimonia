// HARNESSES (E-150): the kinds, a key kept apart and never sent back, and TEST.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Fields, useFields } from "../src/company.ts";
import { endpoints, HarnessKeys, keyOf, tryHarness } from "../src/harnesses.ts";
import { makeServer } from "../src/server.ts";

const dir = () => mkdtempSync(join(tmpdir(), "eud-harness-")), KEY = "test-key-one";
afterEach(() => useFields(new Fields()));

test("each kind says where its models and its chat are", () => {
  assert.deepEqual(endpoints("openrouter", "https://openrouter.ai/api/v1/"), { models: "https://openrouter.ai/api/v1/models", chat: "https://openrouter.ai/api/v1/chat/completions", key: "https://openrouter.ai/api/v1/key" });
  assert.deepEqual(endpoints("ollama", "http://localhost:11434"), { models: "http://localhost:11434/api/tags", chat: "http://localhost:11434/v1/chat/completions" });
  assert.deepEqual(endpoints("ollama", "http://localhost:11434/v1"), endpoints("ollama", "http://localhost:11434/"));
  assert.equal(endpoints("lmstudio", "http://localhost:1234/v1").models, "http://localhost:1234/v1/models");
});

test("a harness has a kind and a symbol, and one kept before either is an OpenAI-compatible one", () => {
  const file = join(dir(), "fields.json"), f = new Fields(file), last = () => new Fields(file).providers().at(-1)!;
  f.act({ do: "provider-add", name: "Llama", url: "http://localhost:11434", model: "x", kind: "ollama" });
  assert.deepEqual([last().kind, last().icon, last().id], ["ollama", "🦙", "provider-1"]);
  f.act({ do: "provider-edit", provider: "provider-1", name: "Llama", url: "http://localhost:11434", model: "y", icon: "🐑" });
  assert.deepEqual([last().kind, last().icon, last().model], ["ollama", "🐑", "y"]);
  f.act({ do: "provider-edit", provider: "provider-1", name: "Llama", url: "http://localhost:11434", model: "y" });
  assert.equal(last().icon, "🐑", "a symbol not sent is kept");
  for (const b of [{ kind: "nope" }, { icon: "no" }]) assert.throws(() => f.act({ do: "provider-add", name: "Z", url: "https://example.com", ...b }), /kind of harness|one emoji/);
  const old = JSON.parse(readFileSync(file, "utf8")); delete old.providers[0].kind; delete old.providers[0].icon; writeFileSync(file, JSON.stringify(old));
  assert.deepEqual([last().kind, last().icon], ["openai", "🔌"]);
  assert.ok(f.workers().every((w) => w.icon));
});

test("a key is in its own file for this account alone, and belongs to the address it was given for", () => {
  const file = join(dir(), "deep", "keys.json"), k = new HarnessKeys(file);
  k.set("provider-1", "https://a.example/v1", "");
  assert.equal(existsSync(file), false, "nothing to forget writes nothing");
  k.set("provider-1", "https://a.example/v1", KEY);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  const again = new HarnessKeys(file);
  assert.deepEqual([again.get("provider-1", "https://a.example/v2"), again.get("provider-1", "https://b.example/v1"), again.get("provider-1", "http://a.example/v1"), again.has("provider-2", "https://a.example/v1"), again.has("toString", "")], [KEY, "", "", false, false]);
  again.set("provider-1", "", "");
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), {});
  assert.deepEqual([keyOf(undefined), keyOf(null), keyOf("  k1 ")], ["", "", "k1"]);
  for (const bad of ["two words", 5, "x".repeat(501), "a\nb"]) assert.throws(() => keyOf(bad), /one word/);
});

/** something that answers as a harness does; what it was asked and with which key is in `seen` */
async function fake(models: unknown, o: { needs?: string; status?: number; to?: string } = {}) {
  const seen: string[] = [];
  const s = createServer((q, r) => {
    seen.push(`${q.url} ${q.headers.authorization ?? "-"}`);
    if (o.to) { r.writeHead(302, { location: o.to }); return void r.end(); }
    const ok = !o.needs || q.headers.authorization === `Bearer ${o.needs}`;
    r.writeHead(o.status ?? (ok ? 200 : 401), { "content-type": "application/json" });
    r.end(typeof models === "string" ? models : JSON.stringify(ok ? models : { error: "a secret word" }));
  });
  await new Promise<void>((done) => s.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, seen, close: () => { s.close(); s.closeAllConnections(); } };
}

test("TEST says whether it answers, takes the key and has the model, and never what it said", async () => {
  const list = { data: [{ id: "b" }, { id: "a" }, { id: 4 }, null] }, openai = await fake(list, { needs: KEY }), ollama = await fake({ models: [{ name: "llama3:latest" }] });
  const page = await fake("<html>"), odd = await fake({ hello: 1 }), lost = await fake({}, { status: 404 }), other = await fake(list), sends = await fake(list, { to: other.url });
  const ask = (url: string, x: object = {}) => tryHarness({ kind: "openai", url, model: "", key: "", ...x });
  try {
    assert.deepEqual(await ask(`${openai.url}/v1`, { key: KEY }), { ok: true, words: "It answers, with 2 models.", models: ["a", "b"] });
    assert.deepEqual(await ask(`${openai.url}/v1`, { key: KEY, model: "a" }), { ok: true, words: "It answers, with a.", models: ["a", "b"] });
    assert.match((await ask(`${openai.url}/v1`, { key: KEY, model: "z" })).words, /none is called z/);
    assert.equal((await ask(`${openai.url}/v1`)).words, "It answers, and wants a key.");
    assert.equal((await ask(`${openai.url}/v1`, { key: "wrong" })).words, "It answers, and refuses the key.");
    assert.equal((await ask(ollama.url, { kind: "ollama", model: "llama3" })).ok, true);
    assert.deepEqual(ollama.seen, ["/api/tags -"]);
    assert.match((await ask(page.url)).words, /not with a list/);
    assert.match((await ask(odd.url)).words, /not with a list/);
    assert.match((await ask(lost.url)).words, /404/);
    assert.match((await ask(sends.url, { key: KEY })).words, /another address/);
    assert.deepEqual(other.seen, [], "a key follows no redirect");
    assert.equal((await ask("http://127.0.0.1:9")).words, "Nothing answers there.");
    assert.equal((await tryHarness({ kind: "openrouter", url: `${openai.url}/v1`, model: "", key: "wrong" })).words, "It answers, and refuses the key.");
    assert.equal((await tryHarness({ kind: "openrouter", url: `${openai.url}/v1`, model: "", key: "" })).words, "It needs a key.");
    assert.equal((await tryHarness({ kind: "openrouter", url: `${openai.url}/v1`, model: "a", key: KEY })).ok, true);
    const slow = (_: unknown, i?: RequestInit) => new Promise<Response>((_ok, no) => i!.signal!.addEventListener("abort", () => no(i!.signal!.reason)));
    assert.match((await tryHarness({ kind: "openai", url: "https://x.example", model: "", key: "" }, slow as typeof fetch, 20)).words, /in time/);
  } finally { for (const s of [openai, ollama, page, odd, lost, other, sends]) s.close(); }
});

test("over HTTP: a key is taken and never given back, moves with nothing, and goes with its harness", async () => {
  const at = dir(), file = join(at, "keys.json");
  writeFileSync(join(at, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10), fields = new Fields(join(at, "fields.json")), harnessKeys = new HarnessKeys(file), said: string[] = [], there = await fake({ data: [{ id: "a" }] }, { needs: KEY }), elsewhere = await fake({ data: [] });
  await accounts.open(); useFields(fields);
  const server = makeServer({ accounts, avatars: new Avatars(join(at, "cards.json"), at), web: at, fields, harnessKeys, log: (x: string) => { said.push(x); } });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", false, null);
  try {
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = signin.headers.get("set-cookie")!.split(";")[0], all: string[] = [];
    const post = async (path: string, b: object, h: Record<string, string> = { cookie }) => { const r = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify(b) }), t = await r.text(); all.push(t); return { status: r.status, ...JSON.parse(t) as any }; };
    const add = { do: "provider-add", name: "House", url: `${there.url}/v1`, model: "a", kind: "openai", key: KEY }, one = (r: any) => r.org.providers[0];
    assert.equal((await post("/api/company", { ...add, key: "two words" })).status, 400);
    assert.equal(fields.providers().length, 0, "a key that can't be one stops it all");
    assert.equal(one(await post("/api/company", add)).keyed, true);
    assert.deepEqual(await post("/api/company/harness", { provider: "provider-1" }), { status: 200, ok: true, words: "It answers, with a.", models: ["a"] });
    assert.equal((await post("/api/company/harness", { provider: "provider-1", url: `${elsewhere.url}/v1` })).ok, false);
    assert.deepEqual(elsewhere.seen, ["/v1/models -"], "a kept key is not sent to an address it was not given for");
    assert.equal((await post("/api/company/harness", { provider: "provider-1", url: "http://example.com" })).status, 400);
    const edit = { do: "provider-edit", provider: "provider-1", name: "House", url: add.url, model: "a" };
    assert.equal(one(await post("/api/company", { ...edit, model: "b" })).keyed, true, "left alone, it is kept");
    assert.equal(one(await post("/api/company", { ...edit, key: null })).keyed, false);
    await post("/api/company", { ...edit, key: KEY });
    assert.equal(one(await post("/api/company", { ...edit, url: `${elsewhere.url}/v1` })).keyed, false, "another address has none");
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), {});
    await post("/api/company", { ...edit, key: KEY });
    assert.equal((await post("/api/company", { do: "provider-remove", provider: "provider-1" })).status, 200);
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), {}, "its key goes with it");
    for (const h of [{ authorization: `Bearer ${agent.secret}` }, {}]) assert.ok([401, 403].includes((await post("/api/company/harness", { url: there.url }, h as Record<string, string>)).status));
    all.push(await (await fetch(base + "/api/company", { headers: { cookie } })).text(), readFileSync(join(at, "fields.json"), "utf8"), ...said);
    assert.ok(all.every((x) => !x.includes(KEY)), "the key is in no answer, no log and not among the company's own data");
  } finally { server.close(); server.closeAllConnections(); there.close(); elsewhere.close(); }
});
