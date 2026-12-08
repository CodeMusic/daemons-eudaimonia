// E-81: what a demo's daemon reads of the code before it answers
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { CodeReader, rank, secretsFrom, shasOf, terms } from "../src/code.ts";
import { askAbout } from "../src/frm.ts";
import { Speaker } from "../src/speak.ts";
import type { Detail } from "../src/redmine.ts";

const ticket = (id: string, title: string, commits = ""): Detail => ({ id, project: "daemons", title, status: "Closed", lane: "game", order: 1, updated: "", closed: null, description: "", notes: [],
                                                                       fields: [{ name: "Commits", value: commits }] });

function repo() {
  const origin = mkdtempSync(join(tmpdir(), "eud-code-o-")), dir = mkdtempSync(join(tmpdir(), "eud-code-"));
  const git = (...a: string[]) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { encoding: "utf8" }).trim();
  execFileSync("git", ["init", "-q", "--bare", origin]);
  git("init", "-q", "-b", "main");
  git("remote", "add", "origin", origin);
  mkdirSync(join(dir, "src/data/text"), { recursive: true });
  const commit = (files: Record<string, string>, subject: string) => { for (const [f, t] of Object.entries(files)) writeFileSync(join(dir, f), t); git("add", "-A"); git("commit", "-qm", subject); return git("rev-parse", "--short=9", "HEAD"); };
  commit({ "src/party.c": "void ItemUseCB_RareCandyStep(void)\n{\n    // a level is experience\n}\n", "src/data/text/lines.h": "rare candy says the script\n", "src/other.c": "int lottery;\n" }, "start");
  const first = commit({ "src/song.c": "// T-597: the share of its song is its experience, and colours it\nint Share(int exp);\n// rare candy xyzzy secret\n" }, "T-597: colour by song");
  const early = commit({ "src/early.c": "int early;\n" }, "T-604: stage 1");
  const last = commit({ "src/colours.c": "// colour regions\nint region;\n" }, "T-604: the backs");
  git("push", "-q", "-u", "origin", "main");
  const unpushed = commit({ "src/hidden.c": "// colour rare candy unpushed\n" }, "T-604: not pushed");
  return { dir, first, early, last, unpushed };
}

function reader(o: { secrets?: RegExp[] | null; down?: boolean; says?: string } = {}) {
  const r = repo(), asked: any[] = [];
  const c = new CodeReader({ repos: [{ name: "pokefirered-daemons", dir: r.dir, title: "g" }], secrets: () => (o.secrets === undefined ? [/plugh/i] : o.secrets),
    ticket: async (id) => (id === "T-597" ? ticket("T-597", "song", `pokefirered-daemons@${r.first}`) : null), models: [{ url: "http://m", key: "k", name: "big" }, { url: "http://m", key: "k", name: "here" }],
    fetch: (async (_u: string, i: { body: string }) => {
      const b = JSON.parse(i.body);
      asked.push(b);
      if (o.down || b.model === "big") return new Response("", { status: 502 });
      return new Response(JSON.stringify({ choices: [{ message: { content: /JSON array/.test(b.messages[0].content) ? '```json\n["rare candy", "experience"]\n```' : o.says ?? "Yes: a RARE CANDY is experience." } }] }));
    }) as unknown as typeof fetch });
  return { ...r, c, asked, t: ticket("T-604", "Colour by song redrawn (T-597)", `engineGba@${r.last}\nengineGba@${r.unpushed}\nnowhere@abcdef123`) };
}
const Q = "Does it colour in if I use rare candies?";

test("E-81: an identifier's words are a question's words, and a ticket's commits are read from its field", () => {
  assert.deepEqual(terms("rare candies"), terms("RareCandy"));
  assert.deepEqual(shasOf(ticket("T-1", "", "engineGba@64e873566\nDAEMONS@ea97d60b")), [{ repo: "pokefirered-daemons", sha: "64e873566" }, { repo: "DAEMONS", sha: "ea97d60b" }]);
});

test("E-81: a ticket's linked commits, those of the ticket it names, and its earlier ones; never one not pushed", async () => {
  const x = reader(), shas = (await x.c.linked([x.t])).map((l) => l.sha);
  assert.deepEqual(new Set(shas), new Set([x.last, x.first, x.early]));
});

test("E-81: it reads the commits' files and what else says it -- not the script's words, what isn't pushed, or a secret", async () => {
  const x = reader({ secrets: [/xyzzy/] }), found = await x.c.look(await x.c.linked([x.t]), Q, [], x.t.title);
  const files = found.map((p) => p.file);
  assert.ok(files.includes("src/party.c") && files.includes("src/colours.c"), files.join());
  for (const f of ["src/data/text/lines.h", "src/hidden.c", "src/song.c", "src/other.c"]) assert.ok(!files.includes(f), f);
});

test("E-81: the house's next model answers when the first is away, none falls back out of the house, and the daemon is told", async () => {
  const x = reader(), said = await x.c.read(x.t.title, [x.t], Q);
  assert.equal(said, "Yes: a RARE CANDY is experience.");
  assert.deepEqual(x.asked.map((a) => a.model), ["here", "big", "here"], "the search is the quick one's, the reading the big one's");
  assert.ok(x.asked.every((a) => a.disable_fallbacks === true));
  assert.match(x.asked.at(-1).messages[1].content, /ItemUseCB_RareCandyStep/);
  assert.match(askAbout({ name: "f", lane: "game", lead: "A", tickets: ["T-604"] }, [x.t], said), /found in the code.*RARE CANDY/);
});

test("E-81: nothing is said of the code when no model answers, none is linked, it isn't found, or the secrets can't be known", async () => {
  for (const o of [{ down: true }, { says: "NOT FOUND" }, { says: "it is plugh" }, { secrets: null }]) { const x = reader(o); assert.equal(await x.c.read("f", [x.t], Q), "", JSON.stringify(o)); }
  const x = reader();
  assert.equal(await x.c.read("f", [ticket("T-9", "none")], Q), "");
  const none = reader({ secrets: null });
  await none.c.read("f", [none.t], Q);
  assert.equal(none.asked.length, 0);
  assert.equal(secretsFrom("/nowhere"), null);
});

test("E-81: the passages kept fit their room, the rarer word first", () => {
  const p = (file: string, text: string) => ({ repo: "r", file, line: 1, text });
  const got = rank([p("a", "colour colour"), p("b", "colour candy"), p("c", "colour"), p("d", "x".repeat(50) + " colour candy candy")], ["colour", "candy"], { room: 30 });
  assert.equal(got[0].file, "b");
  assert.ok(!got.some((g) => g.file === "d"));
});

test("E-81: a big model held up by others' asking leaves the one that is here time to answer", async () => {
  const x = repo(), t = ticket("T-604", "Colour", `engineGba@${x.last}`);
  const c = new CodeReader({ repos: [{ name: "pokefirered-daemons", dir: x.dir, title: "g" }], secrets: () => [/plugh/], ticket: async () => null, ms: 12_001,
    models: [{ url: "http://m", key: "k", name: "big" }, { url: "http://m", key: "k", name: "here" }],
    fetch: ((_u: string, i: { body: string; signal: AbortSignal }) => (JSON.parse(i.body).model === "big"
      ? new Promise((_ok, no) => { const wait = setInterval(() => {}, 1000); i.signal.addEventListener("abort", () => { clearInterval(wait); no(new Error("timeout")); }); })
      : Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: "Yes." } }] }))))) as unknown as typeof fetch });
  assert.equal(await c.read("colour regions", [t], "Does it colour in?"), "Yes.");
});

test("E-81: a daemon that can't be reached still says what was found, plainly; with nothing found it says it can't", async () => {
  const s = new Speaker({ hub: null, lane: async () => null, waiting: async () => [], daemon: () => null, ask: async () => { throw new Error("away"); } });
  const ask = (plain: string) => s.answer({ daemon: { species: 7, name: "A" }, how: "h", about: async () => ({ about: "x", plain }), ask: "q", history: [], voice: false, client: "c" });
  assert.equal((await ask("Yes, it does.")).text, "Yes, it does.");
  await assert.rejects(ask(""), /can't be reached/);
});
