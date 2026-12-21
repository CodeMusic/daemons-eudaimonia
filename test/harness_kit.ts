// E-152: what the tests of a whole run share: repositories made here in place of GitHub's, stand-ins for gh and for DAEMONS's
// tools, and a model that says what it is told to. The box and its walls are the real ones. Each file that uses it has its own.
import { execFileSync, spawnSync } from "node:child_process";
import { once } from "node:events";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach } from "node:test";
import { Run } from "../src/harness_main.ts";
import type { Job } from "../src/harness_words.ts";

const mac = process.platform === "darwin" && spawnSync("/usr/bin/sandbox-exec", ["-p", "(version 1)(allow default)", "/usr/bin/true"]).status === 0;
export const skip = !mac && "needs macOS's sandbox-exec, and not to be in one";
const dir = realpathSync(mkdtempSync(join(tmpdir(), "run-")));
export const at = (...p: string[]) => join(dir, ...p), REPO = "daemons-eudaimonia";
export const git = (cwd: string, ...a: string[]) => execFileSync("git", ["-c", "user.name=x", "-c", "user.email=x@x", "-c", "core.hooksPath=/dev/null", ...a], { cwd, encoding: "utf8" }).trim();
export type Does = { text?: string; calls?: [string, Record<string, unknown>][]; cost?: number };
/** what the model says, turn by turn, and what it was told each time */
export const mind: { does: ((said: any[]) => Does)[]; heard: any[] } = { does: [], heard: [] };
const model = createServer(async (q, r) => {
  let b = ""; for await (const d of q) b += d;
  if (q.method === "GET") return void r.end(JSON.stringify({ data: [{ id: "small-1", loaded_context_length: 32000 }] }));
  const said = JSON.parse(b); mind.heard.push(said);
  const d = (mind.does.shift() ?? ((): Does => ({ text: "" })))(said.messages);
  r.end(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: d.text ?? "", tool_calls: d.calls?.map(([name, a], i) => ({ id: `c${mind.heard.length}-${i}`, type: "function", function: { name, arguments: JSON.stringify(a) } })) } }], usage: { prompt_tokens: 10, completion_tokens: 5, cost: d.cost } }));
});
const ENV = { EUDAIMONIA_HARNESS_KEYS: at("keys.json"), EUDAIMONIA_HARNESS_RUNS: at("runs.jsonl"), EUDAIMONIA_HARNESS_DATA: at("data"), EUDAIMONIA_HARNESS_REMOTE: at("github"), EUDAIMONIA_PROJECTS: at("projects") }, was = { ...process.env };

before(async () => {
  model.listen(0, "127.0.0.1"); await once(model, "listening");
  Object.assign(process.env, ENV, { PATH: `${at("bin")}:${process.env.PATH}` });
  for (const d of ["bin", "github", "projects", "daemons/tools", "seed/test", "seed/fields/test"]) mkdirSync(at(d), { recursive: true });
  // DAEMONS's tools, each writing down what it was asked; `beat` ends as the file `beat` says
  for (const t of ["tickets", "metronome", "harness"]) writeFileSync(at("daemons/tools", `${t}.py`), `import json, os, sys\nopen(${JSON.stringify(at("told"))}, "a").write(json.dumps([${JSON.stringify(t)}] + sys.argv[1:]) + "\\n")\nif sys.argv[1] == "beat":\n    p = ${JSON.stringify(at("beat"))}\n    n = int(open(p).read()) if os.path.exists(p) else 0\n    print("null")\n    sys.exit(n)\nprint("ok")\n`);
  writeFileSync(at("bin/gh"), `#!/bin/sh\npython3 -c 'import json,sys; open("${at("told")}","a").write(json.dumps(["gh"]+sys.argv[1:])+"\\n")' "$@"\ncase "$2" in list) cat ${at("prs")} 2>/dev/null || echo '[]';; create) echo https://github.com/CodeMusic/${REPO}/pull/7;; diff) cat ${at("diff")};; esac\n`);
  chmodSync(at("bin/gh"), 0o755);
  writeFileSync(at("seed/package.json"), '{"type":"module"}\n'); writeFileSync(at("seed/add.ts"), "export const add = (a: number, b: number) => a - b;\n");
  writeFileSync(at("seed/test/add.test.ts"), 'import { test } from "node:test"; import assert from "node:assert"; import { add } from "../add.ts";\ntest("nothing and nothing", () => assert.equal(add(0, 0), 0));\ntest("was broken before", () => assert.fail());\n');
  writeFileSync(at("seed/fields/test/a.test.ts"), 'import { test } from "node:test";\ntest("a", () => {});\n');
  git(at("seed"), "init", "-q", "-b", "main"); git(at("seed"), "add", "-A"); git(at("seed"), "commit", "-q", "-m", "one");
  git(dir, "clone", "-q", "--bare", "seed", `github/${REPO}.git`);
});
after(() => { model.close(); process.env = was; rmSync(dir, { recursive: true, force: true }); });
beforeEach(() => { mind.does = []; mind.heard = []; for (const f of ["told", "beat", "runs.jsonl", "prs"]) rmSync(at(f), { force: true }); });

export const job = (o: Partial<Job> = {}, h: Partial<Job["harness"]> = {}): Job => ({ run: "r1", lane: "hub", daemon: "HESTIA", ticket: "E-9", title: "Adding takes away", status: "Ready for Development", kind: "ready", why: "it is Ready", engine: false,
  description: "add(1, 2) says -1. It should say 3.", fields: { Where: "add.ts" }, notes: [{ by: "Lane docs", at: "2026-12-20T10:00:00Z", text: "I saw it too." }], asked: null, recall: "", charter: "", daemons: at("daemons"), python: "python3",
  harness: { id: "provider-1", name: "Small", kind: "lmstudio", url: `http://127.0.0.1:${(model.address() as AddressInfo).port}/v1`, model: "small-1", code: true, most: 0, price: null, tested: "2026-12-21T00:00:00Z", ...h }, ...o });
export const go = async (j: Job, o: { blind?: number; room?: () => number } = {}) => { const l: string[] = [], came = await new Run(j, { say: (x) => l.push(x), ports: [49152, 49180], ...o }).go(); return { came, said: l.join("\n") }; };
export const told = (): string[][] => (existsSync(at("told")) ? readFileSync(at("told"), "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []);
export const did = (tool: string, cmd: string) => told().filter((t) => t[0] === tool && t.includes(cmd));
export const branches = () => git(at("github", `${REPO}.git`), "branch", "--format=%(refname:short)").split("\n");
export const call = (name: string, a: Record<string, unknown>) => (): Does => ({ calls: [[name, a]] });
export const last = (said: any[]) => said.at(-1).content as string;
export const QUESTION: Job["asked"] = { kind: "question", from: "docs", words: "What does add() say for 1 and 2?", choices: [], prs: [] };
