// E-152: one turn with a model, for each kind of harness, and the money: nothing is asked that could go past MOST A DAY.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import { Ledger } from "../src/harness_ledger.ts";
import { callsIn, Halt, Mind, type Msg, type Tool } from "../src/harness_model.ts";
import type { Harness, Kind } from "../src/harnesses.ts";

type Said = { status?: number; body?: unknown; raw?: string; drop?: boolean; headers?: Record<string, string> };
let asked: { url: string; auth?: string; body: any }[] = [], says: Said[] = [], at = "";
const site = createServer(async (q: IncomingMessage, r) => {
  let b = ""; for await (const d of q) b += d;
  if (q.url === "/api/show") return void r.end(JSON.stringify({ model_info: { "llama.context_length": 131072 } }));
  if (q.method === "GET") return void r.end(JSON.stringify({ data: [{ id: "m", loaded_context_length: 8192, context_length: 64000 }] }));
  asked.push({ url: q.url!, auth: q.headers.authorization, body: JSON.parse(b) });
  const s = says.shift() ?? { status: 500 };
  if (s.drop) return void q.socket.destroy();
  r.writeHead(s.status ?? 200, s.headers); r.end(s.raw ?? JSON.stringify(s.body ?? {}));
});
before(async () => { site.listen(0, "127.0.0.1"); await once(site, "listening"); at = `http://127.0.0.1:${(site.address() as AddressInfo).port}`; });
after(() => site.close());
beforeEach(() => { asked = []; says = []; });

const TOOLS: Tool[] = [{ name: "read", description: "Read.", parameters: { type: "object", properties: {} } }];
const TALK: Msg[] = [{ role: "system", content: "s" }, { role: "user", content: "u" }];
const harness = (kind: Kind, o: Partial<Harness> = {}): Harness => ({ id: "h", name: "H", kind, url: kind === "ollama" ? at : `${at}/v1`, model: "m", code: false, most: 0, price: null, tested: "2026-12-21", ...o });
const mind = (h: Harness, ledger = new Ledger(), signal?: AbortSignal) => new Mind({ h, key: "k", ledger, run: "r", lane: "hub", ticket: "T-1", pause: 0.01, signal });
const chat = (message: unknown, usage: unknown = { prompt_tokens: 100, completion_tokens: 10 }): Said => ({ body: { choices: [{ message, finish_reason: "stop" }], usage } });

test("a turn: its key sent, its tools offered, its calls read, and the tokens written down", async () => {
  says = [chat({ content: null, tool_calls: [{ id: "a", type: "function", function: { name: "read", arguments: '{"path":"x"}' } }] })];
  const l = new Ledger(), t = await mind(harness("lmstudio"), l).say(TALK, TOOLS);
  assert.deepEqual(t.calls, [{ id: "a", name: "read", args: { path: "x" } }]);
  assert.equal(asked[0].url, "/v1/chat/completions"); assert.equal(asked[0].auth, "Bearer k"); assert.equal(asked[0].body.tools[0].function.name, "read");
  assert.equal(l.today("h").runs, 1); assert.equal(l.today("h").spent, 0);
});

test("Ollama is asked its own way, and told how much to keep in mind", async () => {
  says = [{ body: { message: { content: "", tool_calls: [{ function: { name: "read", arguments: { path: "x" } } }] }, prompt_eval_count: 5, eval_count: 2, done_reason: "stop" } }];
  const t = await mind(harness("ollama")).say([...TALK, { role: "assistant", content: "", calls: [{ id: "1", name: "read", args: { a: 1 } }] }, { role: "tool", id: "1", name: "read", content: "r" }], TOOLS);
  assert.equal(asked[0].url, "/api/chat"); assert.equal(asked[0].body.options.num_ctx, 32768);
  assert.deepEqual(asked[0].body.messages[2].tool_calls, [{ function: { name: "read", arguments: { a: 1 } } }]);
  assert.deepEqual(t.calls[0].args, { path: "x" });
});

test("a call written in its words is taken, and what it thought to itself is not said", () => {
  const w = callsIn('I will look.\n```json\n{"name": "read", "parameters": {"path": "a {b}"}}\n```', ["read"]);
  assert.deepEqual(w, { calls: [{ id: "w1", name: "read", args: { path: "a {b}" } }], text: "I will look." });
  assert.equal(callsIn('{"name": "elsewhere", "arguments": {}}', ["read"]).calls.length, 0);
});

test("arguments that are not whole are said, not guessed", async () => {
  says = [chat({ tool_calls: [{ id: "a", function: { name: "read", arguments: '{"path":"x' } }] }), chat({ content: "<think>hm</think>Yes." })];
  const m = mind(harness("lmstudio"));
  assert.match((await m.say(TALK, TOOLS)).calls[0].bad!, /not whole JSON/);
  assert.equal((await m.say(TALK, TOOLS)).text, "Yes.");
});

test("busy is waited for, a refused key is not, and STOP ends it", async () => {
  says = [{ status: 429 }, { status: 503 }, chat({ content: "ok" })];
  assert.equal((await mind(harness("lmstudio")).say(TALK, TOOLS)).text, "ok");
  says = [{ status: 401 }];
  await assert.rejects(mind(harness("lmstudio")).say(TALK, TOOLS), (e) => e instanceof Halt && e.why === "model" && /refuses the key/.test(e.message));
  const stop = new AbortController(); stop.abort("STOP is on");
  await assert.rejects(mind(harness("lmstudio"), new Ledger(), stop.signal).say(TALK, TOOLS), (e) => e instanceof Halt && e.why === "stopped" && e.message === "STOP is on");
});

test("too much to keep in mind: it is told less, and asked again", async () => {
  says = [{ status: 400, body: { error: { message: "This model's maximum context length is 4096 tokens" } } }, chat({ content: "ok" })];
  const long: Msg[] = [...TALK, ...Array.from({ length: 6 }, (_, i): Msg[] => [{ role: "assistant", content: "", calls: [{ id: `${i}`, name: "read", args: {} }] }, { role: "tool", id: `${i}`, name: "read", content: "x".repeat(3000) }]).flat()];
  await mind(harness("lmstudio")).say(long, TOOLS);
  assert.ok(JSON.stringify(asked[1].body).length < JSON.stringify(asked[0].body).length);
  assert.equal(asked[1].body.messages.length, asked[0].body.messages.length);   // every call keeps its answer
});

const paid = (o: Partial<Harness> = {}) => harness("openrouter", { most: 1, price: { in: 1, out: 10 }, ...o });
test("money: the real cost is counted, and nothing dearer than the tested price is taken", async () => {
  const l = new Ledger();
  says = [chat({ content: "ok" }, { prompt_tokens: 100, completion_tokens: 10, cost: 0.04 })];
  await mind(paid(), l).say(TALK, TOOLS);
  assert.equal(l.today("h").spent, 0.04);
  assert.deepEqual(asked[0].body.provider, { require_parameters: true, max_price: { prompt: 1, completion: 10 } });
});
test("money: with no cost said, tokens by the price; with no price, it is not asked at all", async () => {
  const l = new Ledger();
  says = [chat({ content: "ok" }, { prompt_tokens: 200, completion_tokens: 5000 })];
  await mind(paid(), l).say(TALK, TOOLS);
  assert.ok(Math.abs(l.today("h").spent - 0.0502) < 1e-9);
  await assert.rejects(mind(paid({ price: null, url: "https://models.invalid/v1" })).say(TALK, TOOLS), (e) => e instanceof Halt && e.why === "money");
  await assert.rejects(mind(paid({ most: 0 })).say(TALK, TOOLS), (e) => e instanceof Halt && e.why === "money");
  assert.equal(asked.length, 1);
});
test("money: a question that could go past what is left is made shorter, and then not asked", async () => {
  const l = new Ledger(); l.add({ run: "r", harness: "h", lane: "hub", ticket: "T-1", in: 0, out: 0, cost: 0.98 });
  says = [chat({ content: "ok" }, { cost: 0.016 })];
  await mind(paid(), l).say(TALK, TOOLS);
  assert.ok(asked[0].body.max_tokens < 2000 && asked[0].body.max_tokens >= 500, String(asked[0].body.max_tokens));
  await assert.rejects(mind(paid(), l).say(TALK, TOOLS), (e) => e instanceof Halt && e.why === "money");
  assert.equal(asked.length, 1);
});
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.002, `${a} is not near ${b}`);
test("money: an answer that does not say what it cost is counted as the most it could be, and so is one that never came whole", async () => {
  const l = new Ledger(), other = paid({ kind: "openai" });   // 8,000 tokens written at $10 a million
  says = [chat({ content: "ok" }, {}), chat({ content: "ok" }, null)];
  await mind(other, l).say(TALK, TOOLS); near(l.today("h").spent, 0.08);
  await mind(paid(), l).say(TALK, TOOLS); near(l.today("h").spent, 0.16);
  for (const s of [{ drop: true }, { raw: "<html>" }, { status: 504 }]) { const one = new Ledger(); says = [s, chat({ content: "ok" }, { cost: 0.01 })]; await mind(paid(), one).say(TALK, TOOLS); near(one.today("h").spent, 0.09); }
  const none = new Ledger(); says = [{ status: 429 }, { status: 503 }, chat({ content: "ok" }, { cost: 0.01 })];
  await mind(paid(), none).say(TALK, TOOLS); near(none.today("h").spent, 0.01);
  const away = new Ledger();   // never reached: it can't have cost anything
  await assert.rejects(mind(paid({ url: "http://127.0.0.1:1/v1" }), away).say(TALK, TOOLS), (e) => e instanceof Halt && e.why === "model"); assert.equal(away.today("h").spent, 0);
});
test("money: an address of the house's own is not taken for free, and one said to be free that costs is stopped at once", async () => {
  await assert.rejects(mind(harness("openai")).say(TALK, TOOLS), (e) => e instanceof Halt && /prices are not known: type them on its page, 0 if it is free/.test(e.message)); assert.equal(asked.length, 0);
  for (const h of [harness("openai", { price: { in: 0, out: 0 }, most: 1 }), harness("lmstudio", { most: 1 })]) {
    const l = new Ledger(); says = [{ ...chat({ content: "ok" }), headers: { "x-litellm-response-cost": "0.09" } }, chat({ content: "ok" })];
    await assert.rejects(mind(h, l).say(TALK, TOOLS), (e) => e instanceof Halt && e.why === "money" && /one question cost \$0\.09/.test(e.message)); assert.equal(l.today("h").spent, 0.09);
  }
});
test("money: a letter is reckoned as many tokens as it could be", async () => {
  // 20,000 letters that take four bytes each: at $1 a million they could be $0.08 to read
  const rare: Msg[] = [TALK[0], { role: "user", content: "\u{1F98A}".repeat(20_000) }];
  await assert.rejects(mind(paid({ most: 0.07, price: { in: 1, out: 0.1 } })).say(rare, TOOLS), (e) => e instanceof Halt && e.why === "money"); assert.equal(asked.length, 0);
});
