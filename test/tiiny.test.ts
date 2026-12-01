// T-661: THE TIINY IN REDMINE -- a ticket fleshed out as a DRAFT, a question answered from a project's tickets; asked
// only with a Redmine user's own key, never by a public name. The model and Redmine here are fakes.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { request, type Server } from "node:http";
import { houseModel, Jobs, noteOf, pick, redmineUsers, Tiiny, type Corpus } from "../src/tiiny.ts";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { makeServer } from "../src/server.ts";
import type { Detail } from "../src/redmine.ts";

const servers: Server[] = [];
after(() => { for (const s of servers) { s.close(); s.closeAllConnections(); } });

/** a model that answers `reply` and remembers what it was asked */
function fakeModel(reply: string, status = 200) {
  const asked: { model: string; messages: { role: string; content: string }[] }[] = [];
  const f = (async (_u: string, init: RequestInit) => {
    asked.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }), { status });
  }) as unknown as typeof fetch;
  return { f, asked };
}
const MODEL = { url: "http://model/v1", key: "k", name: "seer-talk" };

const CORPUS: Corpus = [
  { id: "T-1", title: "Sprites for the ferry", status: "Backlog", closed: false, description: "Draw the ferry at 512.", notes: [] },
  { id: "T-2", title: "Music for the cave", status: "Done", closed: true, description: "A loop in the cave.", notes: ["kept the old drums"] },
  { id: "T-3", title: "Ferry timetable", status: "In progress", closed: false, description: "When the ferry runs.", notes: ["dawn and dusk"] },
];

test("houseModel: the key from the environment or ~/.litellm.env, else none", () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-tiiny-")), file = join(dir, ".litellm.env");
  assert.equal(houseModel({}, file), null);
  writeFileSync(file, 'OTHER=1\nLITELLM_MASTER_KEY="sk-house"\n');
  const m = houseModel({}, file)!;
  assert.equal(m.key, "sk-house");
  assert.equal(m.name, "seer-talk");
  assert.equal(houseModel({ LITELLM_KEY: "sk-env", EUDAIMONIA_MODEL: "seer-quick" }, file)!.name, "seer-quick");
});

test("pick: the tickets a question is about, title words first; the open ones when nothing matches", () => {
  assert.deepEqual(pick(CORPUS, "the ferry timetable?").map((t) => t.id), ["T-3", "T-1"]);
  assert.deepEqual(pick([...CORPUS, { id: "T-4", title: "THE COPILOT's look", status: "Backlog", closed: false, description: "", notes: [] }],
                        "what about the copilot").map((t) => t.id), ["T-4"], "a possessive is the same word");
  assert.deepEqual(pick(CORPUS, "what about T-2").map((t) => t.id)[0], "T-2");
  assert.deepEqual(pick(CORPUS, "zzz qqq").map((t) => t.id), ["T-1", "T-3", "T-2"]);
});

test("fleshOut: a DRAFT in four parts and the note it would add, the house's word rule kept", async () => {
  const { f, asked } = fakeModel('```json\n{"summary": "Ferry sprites.", "description": "The demon ferryman @someone draws.", ' +
                                  '"acceptance": ["the ferry shows at 512"], "questions": ["which colours?"]}\n```');
  const t: Detail = { id: "T-1", project: "daemons", title: "Sprites for the ferry", status: "Backlog", lane: "art", order: 1,
                      updated: "", closed: null, description: "Draw the ferry.", fields: [], notes: [{ at: "", by: "art", text: "at 512" }] };
  const d = await new Tiiny(MODEL, { fetch: f }).fleshOut(t);
  assert.equal(d.summary, "Ferry sprites.");
  assert.match(d.description, /daemon ferryman/);
  assert.doesNotMatch(d.description, /@someone/, "no @-mention that would call someone");
  assert.deepEqual(d.acceptance, ["the ferry shows at 512"]);
  assert.deepEqual(d.questions, ["which colours?"]);
  assert.match(d.note, /^\*\*The Tiiny's draft\*\* \(DRAFT/);
  assert.match(d.note, /\*\*Done when\*\*\n\* the ferry shows at 512/);
  assert.equal(asked[0].model, "seer-talk");
  assert.match(asked[0].messages[1].content, /TICKET T-1: Sprites for the ferry[\s\S]*art: at 512/);
});

test("fleshOut: words that are not JSON become the description; a thinking model's reasoning is dropped", async () => {
  const { f } = fakeModel("<think>hmm</think>Just a paragraph.");
  const d = await new Tiiny(MODEL, { fetch: f }).fleshOut({ title: "An idea", description: "", notes: [] });
  assert.equal(d.description, "Just a paragraph.");
  assert.deepEqual(d.acceptance, []);
  assert.equal(noteOf({ summary: "", description: "x", acceptance: [], questions: [] }, "m").includes("Done when"), false);
  const empty = (async () => new Response(JSON.stringify({ choices: [{ finish_reason: "length", message: { content: "<think>long</think>" } }] }))) as unknown as typeof fetch;
  await assert.rejects(new Tiiny(MODEL, { fetch: empty }).fleshOut({ title: "x" }), /ran out of room/, "never a blank draft");
});

test("ask: answered from the chosen tickets, citing only those it was given", async () => {
  const { f, asked } = fakeModel("It runs at dawn and dusk (T-3). See also T-99.");
  const a = await new Tiiny(MODEL, { fetch: f }).ask("daemons", CORPUS, "when does the ferry run?");
  assert.deepEqual(a.cited, ["T-3"]);
  assert.equal(a.read, 2);
  assert.equal(a.of, 3);
  assert.match(asked[0].messages[1].content, /THE TICKETS \(2 of 3\)[\s\S]*T-3 \[In progress\] Ferry timetable[\s\S]*note: dawn and dusk/);
});

test("redmineUsers: any active user by their own key, kept a while", async () => {
  let n = 0;
  const f = (async (_u: string, init: RequestInit) => {
    n++;
    const k = (init.headers as Record<string, string>)["X-Redmine-API-Key"];
    return k === "a".repeat(40) ? new Response(JSON.stringify({ user: { login: "chris" } })) : new Response("", { status: 401 });
  }) as unknown as typeof fetch;
  const who = redmineUsers("http://redmine", { fetch: f });
  assert.equal(await who("a".repeat(40)), "chris");
  assert.equal(await who("a".repeat(40)), "chris");
  assert.equal(n, 1);
  assert.equal(await who("b".repeat(40)), null);
  assert.equal(await who("short"), null);
});

test("the API: a Redmine user's key, a ticket or its words, a project PRAXIS holds; never by a public name", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-tiiny-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const { f } = fakeModel('{"summary": "s", "description": "d", "acceptance": [], "questions": []}');
  const KEY = "r".repeat(40);
  const detail: Detail = { id: "T-1", project: "daemons", title: "Sprites", status: "Backlog", lane: null, order: null, updated: "",
                           closed: null, description: "x", fields: [], notes: [] };
  const redmine = {
    board: async () => { throw new Error("unused"); }, lane: async () => null, forget: () => {},
    ticket: async (id: string) => (id === "T-1" ? detail : null),
    corpus: async (p: string) => (p === "daemons" ? CORPUS : null),
  };
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"),
                              log: () => {}, redmine, tiiny: new Tiiny(MODEL, { fetch: f }),
                              redmineUser: async (k) => (k === KEY ? "chris" : null), publicHosts: ["dashboard.example"] });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (path: string, body: unknown, key = KEY, extra: Record<string, string> = {}) =>
    fetch(base + path, { method: "POST", headers: { "X-Redmine-Key": key, "Content-Type": "application/json", ...extra }, body: JSON.stringify(body) });

  /** an asking starts a job; the asker comes back for it */
  const done = async (r: Response, key = KEY) => {
    assert.equal(r.status, 202);
    const { job } = await r.json();
    for (;;) {
      const j = await (await fetch(`${base}/api/tiiny/job/${job}`, { headers: { "X-Redmine-Key": key } })).json();
      if (j.state !== "thinking") return j;
      await new Promise((w) => setTimeout(w, 10));
    }
  };
  const flesh = await done(await post("/api/tiiny/flesh", { ticket: "T-1" }));
  assert.equal(flesh.state, "done");
  assert.equal(flesh.result.draft.summary, "s");
  assert.equal((await done(await post("/api/tiiny/flesh", { item: { title: "Not mirrored", description: "words" } }))).state, "done", "its own words");
  assert.equal((await post("/api/tiiny/flesh", { ticket: "T-9" })).status, 404);
  assert.equal((await post("/api/tiiny/flesh", {})).status, 404);
  assert.equal((await post("/api/tiiny/flesh", { ticket: "T-1" }, "x".repeat(40))).status, 403, "not a Redmine user's key");
  const ask = await done(await post("/api/tiiny/ask", { project: "daemons", question: "what is the ferry?" }));
  assert.equal(ask.result.answer.of, 3);
  assert.equal((await post("/api/tiiny/ask", { project: "elsewhere", question: "q" })).status, 404);
  assert.equal((await post("/api/tiiny/ask", { project: "daemons", question: " " })).status, 400);
  const { job } = await (await post("/api/tiiny/ask", { project: "daemons", question: "q" })).json();
  assert.equal((await fetch(`${base}/api/tiiny/job/${job}`, { headers: { "X-Redmine-Key": "x".repeat(40) } })).status, 403, "no key, no job");
  const port = (server.address() as AddressInfo).port;
  const pub = await new Promise<number>((done, fail) => {
    const req = request({ host: "127.0.0.1", port, method: "POST", path: "/api/tiiny/ask",
                          headers: { Host: "dashboard.example", "X-Forwarded-For": "203.0.113.7", "X-Redmine-Key": KEY, "Content-Type": "application/json" } },
                        (res) => { res.resume(); done(res.statusCode ?? 0); });
    req.on("error", fail); req.end(JSON.stringify({ project: "daemons", question: "q" }));
  });
  assert.equal(pub, 404, "never by a public name");

  const { f: down } = fakeModel("", 500);
  const quiet = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"),
                             log: () => {}, redmine, tiiny: new Tiiny(MODEL, { fetch: down }), redmineUser: async () => "chris" });
  servers.push(quiet);
  await new Promise<void>((r) => quiet.listen(0, "127.0.0.1", r));
  const qb = `http://127.0.0.1:${(quiet.address() as AddressInfo).port}`;
  const started = await (await fetch(`${qb}/api/tiiny/flesh`, { method: "POST", headers: { "X-Redmine-Key": KEY, "Content-Type": "application/json" },
                                                               body: JSON.stringify({ ticket: "T-1" }) })).json();
  let failed: { state: string; error?: string };
  do { failed = await (await fetch(`${qb}/api/tiiny/job/${started.job}`, { headers: { "X-Redmine-Key": KEY } })).json(); } while (failed.state === "thinking");
  assert.equal(failed.state, "failed");
  assert.match(failed.error!, /The Tiiny did not answer/);
});

test("Jobs: the asker's own, kept a while after they end, then let go", async () => {
  let t = 0;
  const jobs = new Jobs({ keepMs: 100, now: () => t });
  const id = jobs.start("chris", async () => 42);
  assert.equal(jobs.get("someone", id), null, "only the asker sees it");
  await new Promise((w) => setImmediate(w));
  assert.deepEqual(jobs.get("chris", id), { state: "done", result: 42, error: undefined });
  t = 1000;
  assert.equal(jobs.get("chris", id), null, "let go");
});
