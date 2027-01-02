// ONE RUN of a harness other than Claude, on one ticket (E-152; docs/superpowers/specs/2026-12-21-harness-runner-design.md).
// THE METRONOME (DAEMONS tools/metronome.py) decides that a channel is woken and takes its lock; tools/harness.py writes the
// job down and starts this, on the Mac that holds the repositories:
//
//   ./bindEudaimonia.sh harness --job FILE [--dry-run]     --dry-run says what it would write, and writes nothing
//
// The model asks for tools and gets back words. All that counts is done out here: the key, the money, STOP, git, the tests, the
// ticket and the pull request. What the model asks to be read, written or run is done in the box (harness_box.ts), inside the
// walls (harness_walls.ts). It never merges, never signs READY TO MERGE, and never reads D-Mail.
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, statfsSync, statSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { type AddressInfo, createServer } from "node:net";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { Box, boxProgram, copyIn, gone, laneBranch, OWNER, push, reposOf, sweep, takeOut, type Copy, type Out } from "./harness_copy.ts";
import { Ledger } from "./harness_ledger.ts";
import { type Call, Halt, Mind, type Msg } from "./harness_model.ts";
import { Checks } from "./harness_tests.ts";
import { envIn, freePorts, pathIn, toolsOf, walls } from "./harness_walls.ts";
import { answerOf, by, byFile, diffWords, type Job, oneLine, plain, systemWords, ticketWords, toolsFor } from "./harness_words.ts";
import { goesOut, HarnessKeys, money, readiness, tryHarness } from "./harnesses.ts";
import { Fields } from "./company.ts";
import { hubEnv } from "./downdrift.ts";
import { resolveMind } from "./harness_minds.ts";

const run = promisify(execFile), ROOT = resolve(import.meta.dirname, "..");
const TURNS = 80, TURNS_ANSWER = 30, HOURS = 2, BEAT = 30_000, TRIES = 3, KEEP_DAYS = 14;
/** how long it goes on when it can't be asked whether STOP is on; and the room the disk must have, to begin and to go on */
const BLIND = 5 * 60_000, GB = 1 << 30, ROOM = { begin: 5 * GB, on: 3 * GB };
/** a repository by the name tickets call it */
const SHORT: Record<string, string> = { "pokefirered-daemons": "engineGba", "gpt-play-pokemon-firered-daemons": "engineAi", "daemons-companion": "companion", "daemons-eudaimonia": "eudaimonia", "daemons-embodied": "embodied", "daemons-praxis": "praxis" };

type End = { how: "answer"; choice: string; text: string; sources: string[] } | { how: "done"; title: string; summary: string } | { how: "ask"; question: string; choices: string[] } | { how: "early"; why: string };
type Made = { copy: Copy; out: Out | null; said: string[] };
const rest = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), room = (at: string) => { const s = statfsSync(at); return s.bavail * s.bsize; };
const outOf = (e: unknown) => { const x = e as { stderr?: string; stdout?: string; message?: string }; return String(x.stderr || x.stdout || x.message || e).trim().split("\n").slice(-3).join(" ").slice(0, 300); };

export class Run {
  private readonly j: Job; private readonly dry: boolean; private key: string; private readonly ledger: Ledger;
  private readonly id: string; private readonly dir: string; private readonly root: string; private readonly kit: string;
  /** `stop`: nothing more of it goes anywhere; `late`: it asks the model nothing more, and what it has is handed over */
  private readonly stop = new AbortController(); private readonly late = new AbortController(); private readonly branch: string;
  private box: Box | null = null; private copies: Copy[] = []; private checks = new Map<string, Checks>();
  private lost = false; private heard = Date.now(); private readonly blind: number; private readonly room: () => number; private readonly data: string; private tries = 0; private made: Made[] = []; private diffs = new Map<string, string>();
  private readonly write: (l: string) => void; private readonly ports?: [number, number];

  constructor(j: Job, o: { dry?: boolean; say?: (l: string) => void; ports?: [number, number]; blind?: number; room?: () => number } = {}) {
    this.j = j; this.ports = o.ports; this.blind = o.blind ?? BLIND; this.room = o.room ?? (() => room(this.dir)); this.dry = o.dry ?? false; this.write = o.say ?? ((l) => console.log(`harness: ${l}`));
    this.branch = laneBranch(j.lane, j.ticket);
    this.key = new HarnessKeys(process.env.EUDAIMONIA_HARNESS_KEYS || join(homedir(), ".eudaimonia-harnesses.json")).get(j.harness.id, j.harness.url);
    this.ledger = new Ledger(process.env.EUDAIMONIA_HARNESS_RUNS || join(homedir(), ".eudaimonia-harness-runs.jsonl"));
    const data = process.env.EUDAIMONIA_HARNESS_DATA || join(ROOT, "data", "harness");
    mkdirSync(data, { recursive: true, mode: 0o700 });
    const at = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
    this.data = data; this.dir = realpathSync(mkdtempSync(join(data, `${at}-${j.lane}-${j.ticket}-`)));
    writeFileSync(join(this.dir, "pid"), String(process.pid));
    this.id = this.dir.slice(this.dir.lastIndexOf("/") + 1); this.root = join(this.dir, "box"); this.kit = join(this.dir, "kit");
  }

  private say(l: string) { this.write(`${this.j.lane} ${this.j.ticket}: ${l}`); }
  private record(what: unknown) { appendFileSync(join(this.dir, "said.jsonl"), JSON.stringify(what) + "\n", { mode: 0o600 }); }
  private async python(tool: string, args: string[]): Promise<string> {
    return (await run(this.j.python, [`tools/${tool}`, ...args], { cwd: this.j.daemons, timeout: 120_000, maxBuffer: 1 << 26 })).stdout;
  }
  /** what is written on the ticket */
  private async ticket(args: string[]) {
    if (this.dry) return this.say(`would run tickets.py ${args.join(" ")}`);
    this.say((await this.python("tickets.py", args)).trim().split("\n").at(-1) ?? "");
  }

  /** still its to do? It is alive, STOP is off, and its harness is as it was, with money left. Ends the run where not. `sure`:
   *  before anything leaves here, it has to have been asked just now; while it works, only within the last few minutes */
  private async beat(sure = false): Promise<boolean> {
    if (this.dry) return !this.stop.signal.aborted;
    for (let n = 1; !this.stop.signal.aborted; n++) {
      try {
        const now = JSON.parse(await this.python("harness.py", ["beat", this.j.lane, this.j.harness.id, this.j.run])) as Job["harness"] | null, h = this.j.harness;
        this.heard = Date.now();
        if (now && (now.url !== h.url || now.kind !== h.kind || now.model !== h.model || !now.tested || (!this.j.asked && !now.code))) this.stop.abort("its harness was changed or taken away while it worked");
        else if (now) Object.assign(h, { most: now.most, price: now.price });
        break;
      } catch (e) {
        const code = (e as { code?: unknown }).code;
        if (code === 5) this.lost = true;
        if (code === 4 || code === 5) { this.stop.abort(code === 4 ? "STOP is on" : "its lock is gone"); break; }
        this.say(`no beat: ${outOf(e)}`);
        if (sure ? n >= 3 : Date.now() - this.heard > this.blind) this.stop.abort("it could not be asked whether STOP is on");
        else if (sure) await rest(1000);
        else break;
      }
    }
    return !this.stop.signal.aborted;
  }

  /** what earlier runs left: one that was cut off, by a crash or the Mac going down, is stopped and its copies taken away */
  private async leftovers() {
    for (const d of readdirSync(this.data)) if (/^\d{8}-\d{6}-/.test(d) && d !== this.id) {
      const its = join(this.data, d);
      try {
        if (existsSync(join(its, "box"))) {
          const pid = Number(readFileSync(join(its, "pid"), "utf8")); let alive = true;
          try { process.kill(pid, 0); } catch (e) { alive = (e as { code?: unknown }).code !== "ESRCH"; }
          if (alive) continue;
          await this.clear(its);
        }
        if (Date.now() - statSync(its).mtimeMs > KEEP_DAYS * 86_400_000) await gone(its);
      } catch (e) { this.say(`${d} was not cleared: ${outOf(e)}`); }
    }
  }
  /** whatever a run started stopped, then its copies gone. What was said is kept two weeks */
  private async clear(its: string) {
    let wrong: unknown;
    try { const n = await sweep(join(its, "box"), this.j.python); if (n) this.say(`stopped ${n} that it had left going`); } catch (e) { wrong = e; }
    for (const d of ["box", "kit", "clean", "held", "was"]) try { await gone(join(its, d)); } catch (e) { wrong ??= e; }
    if (wrong) throw wrong;
  }

  /** E-193: the mind hub works through the Tiiny's or seer's harness, as the hub says now; its day and its walls stay its own */
  private async standIn() {
    const envFile = process.env.REDMINE_ENV || join(homedir(), ".redmine.env"), keys = new HarnessKeys(process.env.EUDAIMONIA_HARNESS_KEYS || join(homedir(), ".eudaimonia-harnesses.json"));
    const harnesses = new Fields(process.env.EUDAIMONIA_FIELDS || join(ROOT, "data", "eudaimonia", "fields.json")).providers();
    const s = await resolveMind(this.j.harness, { hub: existsSync(envFile) ? hubEnv(readFileSync(envFile, "utf8")) : null, harnesses, key: (x) => keys.get(x.id, x.url) });
    if (!s.ok || !s.stand) throw new Error(`the mind hub found no mind that answers: ${s.words}`);
    this.say(s.words);
    this.j.harness = s.stand; this.key = s.key ?? "";
  }

  // ---- before it begins ----------------------------------------------------------------------------------------------------
  /** everything it needs, and each wall leaned on. Throws, saying what is missing */
  private async ready(): Promise<void> {
    const { j } = this, h = j.harness, r = readiness(h, this.ledger.today(h.id).spent);
    if (!r.runs) throw new Error(r.why);
    if (!j.asked && !h.code) throw new Error("it may not change code");
    if (j.asked?.choices.includes("Ready to merge")) throw new Error("a harness signs nothing");
    if (goesOut(h)) j.charter = "";
    if (this.room() < ROOM.begin) throw new Error("the disk is nearly full");
    if (h.kind === "mind") await this.standIn();
    else {
      const t = await tryHarness({ kind: h.kind, url: h.url, model: h.model, key: this.key });
      if (!t.ok) throw new Error(`its TEST fails now: ${t.words}`);
    }
    for (const d of ["home", "tmp", "out"]) mkdirSync(join(this.root, d), { recursive: true });
    const home = homedir(), projects = process.env.EUDAIMONIA_PROJECTS || join(home, "Projects");
    const places = { projects, run: this.dir, root: this.root, kit: this.kit, remote: process.env.EUDAIMONIA_HARNESS_REMOTE || undefined };
    const prs = (j.asked?.prs ?? []).map((u) => new RegExp(`^https://github\\.com/${OWNER}/([\\w.-]+)/pull/(\\d+)$`).exec(u)).filter((m) => m !== null);
    if (prs.length) for (const [url, repo, n] of prs.slice(0, 3)) {
      this.copies.push(await copyIn(repo, { ...places, branch: this.branch, pr: Number(n) }));
      const diff = (await run("gh", ["pr", "diff", url], { maxBuffer: 1 << 26, timeout: 60_000 })).stdout;
      for (const [f, d] of byFile(diff)) this.diffs.set(prs.length > 1 ? `${repo}/${f}` : f, d);
    } else for (const repo of reposOf(j.ticket, [j.title, j.description, ...Object.values(j.fields)].join("\n"), j.engine)) this.copies.push(await copyIn(repo, { ...places, branch: this.branch, was: !j.asked, ...(j.kind === "conflict" ? { deep: 500 } : {}) }));
    if (j.kind === "conflict") this.copies.sort((a, b) => Number(b.had) - Number(a.had));
    const { reads, bins } = await toolsOf(home), sb = join(this.dir, "walls.sb"), program = boxProgram(this.kit, join(import.meta.dirname, "harness_box.ts"));
    // a server of ours, there when the walls are built, for them to be tried on
    const door = createServer((s) => s.on("error", () => {}).destroy()).listen(0, "127.0.0.1"); await once(door, "listening");
    // a run that starts no command has no use for a port
    writeFileSync(sb, walls({ root: this.root, home, reads: [...reads, this.kit, ...(j.asked ? [] : [join(this.dir, "was")])], ports: h.code ? await freePorts(this.ports) : [] }));
    this.box = new Box({ sb, root: this.root, program, env: envIn({ root: this.root, path: pathIn(process.env.PATH ?? "", home, bins) }) });
    const keys = process.env.EUDAIMONIA_HARNESS_KEYS || join(home, ".eudaimonia-harnesses.json");
    const leant = await this.box.ask("try", { paths: [home, keys, join(home, ".redmine.env"), join(home, ".ssh"), projects, join(projects, "DAEMONS", "docs", "private"), this.dir], port: (door.address() as AddressInfo).port }, 120);
    door.close();
    if (!leant.ok) throw new Error(`its walls do not hold: ${leant.out}`);
    await this.box.ask("in", { path: this.copies[0].dir });
    if (j.kind === "conflict") for (const c of this.copies) if (c.had) {
      const m = await this.box.exec(["git", "merge", "--no-commit", "--no-ff", `origin/${c.into}`], c.dir);
      if (m.code !== 0 && !/conflict/i.test(m.out)) throw new Error(`${c.repo} could not be merged to begin with: ${m.out.trim().slice(-200)}`);
    }
    for (const c of this.copies) this.checks.set(c.repo, new Checks({ repo: c.repo, ask: (argv, s) => this.box!.exec(argv, c.dir, s), was: () => this.before(c), say: (l) => this.say(`${c.repo}: ${l}`) }));
    if (!(await this.beat(true))) throw new Error(String(this.stop.signal.reason));
  }

  /** the branch the work goes into, as it was, in a new place in the box: what fails there failed before. Copied from in there,
   *  since a program of its own could turn a folder we were writing in into a link out */
  private async before(c: Copy): Promise<(argv: string[], s: number) => Promise<{ out: string; code?: number }>> {
    const to = join(this.root, `was-${randomBytes(6).toString("hex")}`, c.repo);
    for (const argv of [["mkdir", "-p", dirname(to)], ["cp", "-R", c.was, to]]) { const r = await this.box!.exec(argv, this.root, 300); if (r.code !== 0) throw new Error(`${argv[0]}: ${r.out.slice(-200)}`); }
    if ((await this.box!.exec(["git", "rev-parse", "HEAD"], to)).out.trim() !== c.base) throw new Error("it is not what it was");
    return (argv, s) => this.box!.exec(argv, to, s);
  }

  // ---- while it works ------------------------------------------------------------------------------------------------------
  /** one tool asked for: what it is told, and the end of the run where it was that */
  private async use(c: Call): Promise<{ out: string; end?: End }> {
    const box = this.box!, a = c.args, s = (v: unknown) => (typeof v === "string" ? v : v === undefined || v === null ? undefined : String(v)), n = (v: unknown) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.floor(Number(v)) : undefined);
    if (c.bad) return { out: c.bad };
    if (!toolsFor(this.j, this.j.harness.code).some((t) => t.name === c.name)) return { out: `There is no tool called ${c.name.slice(0, 40)} here. There are: ${toolsFor(this.j, this.j.harness.code).map((t) => t.name).join(", ")}.` };
    switch (c.name) {
      case "list": return { out: (await box.ask("list", { path: s(a.path) || "." })).out };
      case "read": return { out: (await box.ask("read", { path: s(a.path), from: n(a.from), lines: n(a.lines) })).out };
      case "search": return { out: (await box.ask("search", { text: s(a.text), path: s(a.path) || "." })).out };
      case "write": return { out: (await box.ask("write", { path: s(a.path), text: s(a.text) })).out };
      case "edit": return { out: (await box.ask("edit", { path: s(a.path), old: s(a.old), new: s(a.new), all: a.all === true })).out };
      case "insert": return { out: (await box.ask("insert", { path: s(a.path), from: n(a.under), text: s(a.text) })).out };
      case "run": { const r = await box.ask("run", { text: s(a.command) }, Math.min(n(a.seconds) || 120, 600)); return { out: `${r.out || "(it said nothing)"}\n(${r.code === 0 ? "it went well" : `it ended with ${r.code}`})` }; }
      case "diff": return { out: this.j.asked ? this.diffOf(s(a.path)) : await this.changed(s(a.path)) || "Nothing is changed." };
      case "answer": { const r = answerOf(this.j, a); return typeof r === "string" ? { out: r } : { out: "", end: { how: "answer", ...r } }; }
      case "ask": { const question = oneLine(a.question, 500), choices = (Array.isArray(a.choices) ? a.choices : []).map((x) => oneLine(x)).filter(Boolean).slice(0, 8); return question.length < 10 ? { out: "Say the question whole." } : { out: "", end: { how: "ask", question, choices } }; }
      default: return await this.finish(oneLine(a.title, 90), plain(a.summary));
    }
  }
  private diffOf(path?: string): string {
    if (!path) return [...this.diffs.keys()].join("\n");
    const f = this.diffs.get(path) ?? [...this.diffs].find(([k]) => k.endsWith("/" + path.replace(/^\/+/, "")))?.[1];
    return f ? f.slice(0, 24_000) + (f.length > 24_000 ? "\n(there is more: read the file itself)" : "") : `The change has no file called ${path}. It has:\n${[...this.diffs.keys()].join("\n")}`;
  }

  /** all the work changes: what its branch had before this run, what a try committed, and what is new, set against where it left the main one */
  private async changed(path?: string): Promise<string> {
    const said: string[] = [], file = path && resolve(this.copies[0].dir, path);
    for (const c of this.copies) {
      if (file && file !== c.dir && !file.startsWith(c.dir + "/")) continue;
      const git = (...a: string[]) => this.box!.exec(["git", ...a], c.dir, 60, 20_000);
      await git("add", "--intent-to-add", ".");   // so a new file is in it
      const left = this.j.kind === "conflict" ? null : await git("merge-base", "HEAD", `origin/${c.into}`);
      const d = (await git("diff", left ? (left.code === 0 ? left.out.trim() : c.from) : "HEAD", ...(file ? ["--", file] : []))).out;
      if (d.trim()) said.push(this.copies.length > 1 ? `In ${c.repo}:\n${d}` : d);
    }
    return said.join("\n");
  }

  /** what is there now, committed in the box and taken out, looked at. Nothing of it is anywhere else yet */
  private async take(c: Copy, message: string): Promise<Out | null> {
    const box = this.box!, h = this.j.harness, git = (...a: string[]) => box.exec(["git", ...a], c.dir);
    const merged = this.j.kind === "conflict" && c.had;
    await git("checkout", "--quiet", c.branch);
    await git("add", "-A");
    if (merged) { const left = await git("grep", "-n", "-I", "-E", "^(<<<<<<<|>>>>>>>) ", "HEAD", "--", "."), now = await git("grep", "--cached", "-n", "-I", "-E", "^(<<<<<<<|>>>>>>>) "); if (now.code === 0 && now.out.split("\n").length > (left.code === 0 ? left.out.split("\n").length : 0)) throw new Error(`these are still in conflict:\n${now.out.slice(0, 1500)}`); }
    const said = await git("commit", "--quiet", "--no-verify", "--allow-empty", "-m", "a harness's work");
    if (said.code !== 0) throw new Error(`git would not commit it: ${said.out.slice(-300)}`);
    const file = join(this.root, "out", c.repo), b = await git("bundle", "create", "--quiet", file, `refs/heads/${c.branch}`, `^${c.from}`);
    if (b.code !== 0) throw new Error(`git would not hand it over: ${b.out.slice(-300)}`);
    return takeOut(c, { file, run: this.dir, message, name: `Lane ${this.j.lane}`, email: `lane-${this.j.lane}@agents.daemons.codemusic.ca`, never: [this.key], ...(merged ? { also: c.base } : {}) })
      .then((o) => { if (o) this.say(`${c.repo}: ${o.files.length} file${o.files.length === 1 ? "" : "s"} changed, by ${h.name}`); return o; });
  }
  private message(title: string, words: string) { return `${this.j.ticket}: ${title}\n\n${words}\n\n${by(this.j.harness, this.j.lane)}\n`; }

  /** it says it is done: is it? Its files looked at, and the repository's own tests, run by us */
  private async finish(title: string, summary: string): Promise<{ out: string; end?: End }> {
    if (title.length < 5 || summary.length < 20) return { out: "Say in title what you changed, and in summary what you did and why." };
    this.made = [];
    try {
      for (const copy of this.copies) this.made.push({ copy, out: await this.take(copy, this.message(title, summary)), said: [] });
    } catch (e) { return { out: `That can't go out: ${(e as Error).message}\nPut it right, then call finish again.` }; }
    const some = this.made.filter((m) => m.out || (m.copy.had && m.copy.from !== m.copy.base));
    if (!some.length) return this.j.kind === "integrate" ? { out: "", end: { how: "done", title, summary } } : { out: "You have changed nothing. Do the work, or call ask if only the user can say what it should be." };
    for (const m of some) {
      this.say(`${m.copy.repo}: its tests`);
      const r = await this.checks.get(m.copy.repo)!.run();
      m.said = r.said;
      if (r.broke.length) {
        const told = `These fail now, and did not before your change:\n${r.broke.slice(0, 20).map((b) => `- ${b}`).join("\n")}\n\n${r.out}`;
        return ++this.tries >= TRIES ? { out: "", end: { how: "early", why: `its tests still failed after ${TRIES} tries (${oneLine(r.broke[0], 120)})` } } : { out: `${told}\n\nPut it right, then call finish again.` };
      }
    }
    return { out: "", end: { how: "done", title, summary } };
  }

  private async work(): Promise<End> {
    const { j } = this, h = j.harness, tools = toolsFor(j, h.code), signal = AbortSignal.any([this.stop.signal, this.late.signal]);
    const mind = new Mind({ h, key: this.key, ledger: this.ledger, run: this.id, lane: j.lane, ticket: j.ticket, signal, log: (w) => this.say(w) });
    const holds = await mind.holds(), change = this.diffs.size ? diffWords(this.diffs, holds * 0.3)
      : !j.asked && j.kind !== "conflict" && this.copies.some((c) => c.had) ? diffWords(byFile(await this.changed()), holds * 0.2, "What your branch changes already, before you begin") : "";
    const merging = j.kind === "conflict" ? `\n\nThe newest ${this.copies[0].into} is being merged into your branch now. Where both changed the same lines, the file has <<<<<<< and >>>>>>> around them (git status lists them). Settle each so that both changes stand, take the marks away, then call finish.` : "";
    const talk: Msg[] = [{ role: "system", content: systemWords(j, this.copies.map((c) => c.repo), h.code) }, { role: "user", content: ticketWords(j, holds * (change ? 0.25 : 0.4)) + change + merging }];
    for (const m of talk) this.record(m);
    let idle = 0, same = "", times = 0; const since = new Map<string, number>();   // how often each thing was asked since something was changed
    try {
      for (let turn = 0; turn < (j.asked ? TURNS_ANSWER : TURNS); turn++) {
        const t = await mind.say(talk, tools), told: Msg = { role: "assistant", content: t.text, calls: t.calls };
        talk.push(told); this.record(told);
        if (!t.calls.length) {
          // a small model often just says its answer. A plain question may be answered so; a review has to be plain which it is
          if (idle && j.asked?.kind === "question" && !j.asked.choices.length && !t.cut) { const r = answerOf(j, { text: t.text }); if (typeof r !== "string" && r.text.length > 20) return { how: "answer", ...r }; }
          if (++idle > 3) return { how: "early", why: "it stopped using its tools" };
          talk.push({ role: "user", content: t.cut ? "That was cut off: it was too long. Do less in one go." : j.asked ? "Use a tool: look further, or call answer with your answer." : "Use a tool: go on with the work, or call finish, or ask." }); this.record(talk.at(-1));
          continue;
        }
        idle = 0;
        for (const c of t.calls) {
          if (signal.aborted) throw new Halt("stopped", String(signal.reason));
          const what = JSON.stringify([c.name, c.args]); times = what === same ? times + 1 : 0; same = what;
          since.set(what, (since.get(what) ?? 0) + 1);
          if (times > 5 || since.get(what)! > 8) return { how: "early", why: "it asked for the same thing again and again" };
          const r = times > 1 ? { out: "You asked for just this before, and it is the same. Do something else." } : await this.use(c);
          if ("end" in r && r.end) return r.end;
          if (/^(Written|Changed|Added)/.test(r.out)) since.clear();
          talk.push({ role: "tool", id: c.id, name: c.name, content: r.out || "(nothing)" }); this.record(talk.at(-1));
        }
      }
      return { how: "early", why: `it had its ${j.asked ? TURNS_ANSWER : TURNS} turns` };
    } catch (e) { if (e instanceof Halt) return { how: "early", why: e.message }; throw e; }
    finally { this.say(`${mind.turns} turns, ${mind.used.in + mind.used.out} tokens, ${money(mind.used.cost)}`); }
  }

  // ---- what comes of it ----------------------------------------------------------------------------------------------------
  private async deliver(end: End): Promise<string> {
    const { j } = this, h = j.harness, me = ["--lane", j.lane], sign = by(h, j.lane);
    if (end.how === "answer") {
      if (!(await this.beat(true))) return `stopped before its answer: ${String(this.stop.signal.reason)}`;
      await this.ticket(["answer", j.ticket, ...me, ...(end.choice ? ["--choice", end.choice] : []), "--text", `${end.text}\n\n${sign}`.trim(), ...(end.sources.length ? ["--from", ...end.sources] : [])]);
      return end.choice ? `answered ${end.choice}` : "answered";
    }
    // a word on a ticket whose question it did not answer would be taken for its answer: it says nothing
    if (j.asked) return `no answer: ${end.how === "early" ? end.why : "it ended"}`;
    const why = end.how === "early" ? end.why : "";
    if (!(await this.beat(true))) return `stopped: ${String(this.stop.signal.reason)}`;
    if (end.how !== "done") {
      this.made = [];
      const part = this.message("as far as it got", end.how === "ask" ? "It waits on an answer." : `It stopped early: ${why}.`), refused: string[] = [];
      if (j.kind !== "conflict") for (const copy of this.copies) try { this.made.push({ copy, out: await this.take(copy, part), said: [] }); } catch (e) { refused.push(oneLine((e as Error).message, 200)); }
      const at = await this.pushed();
      if (end.how === "ask") { await this.ticket(["ask", j.ticket, ...me, "--question", end.question, ...end.choices.flatMap((c) => ["--choice", c])]); return "asked the user"; }
      await this.ticket(["note", j.ticket, ...me, "--text", `Stopped before it was done: ${why}. ${at.length ? `What there is, is on ${this.branch} (${at.join(", ")}).` : refused.length ? `What it made was not kept: ${refused.join("; ")}.` : "Nothing was changed."} ${sign}`]);
      return `stopped early: ${why}`;
    }
    const at = await this.pushed();
    if (!at.length) {
      const had = this.made.filter((m) => m.copy.had && m.copy.from !== m.copy.base);
      if (!had.length) { await this.ticket(["close", j.ticket, ...me, "--no-commit", "--reason", oneLine(`${end.summary} ${sign}`, 1500)]); return "checked the whole, and closed it"; }
    }
    const urls: string[] = [], commits: string[] = [];
    for (const m of this.made) if (m.out || (m.copy.had && m.copy.from !== m.copy.base)) {
      urls.push(await this.pull(m, end)); commits.push(`${SHORT[m.copy.repo] ?? m.copy.repo}@${(m.out?.commit ?? m.copy.from).slice(0, 9)}`);
    }
    if (!(await this.beat(true))) return `its pull request is open, and it was stopped before a review was asked: ${String(this.stop.signal.reason)}`;
    await this.ticket(["review", j.ticket, ...me, ...commits.flatMap((c) => ["--commit", c]), ...urls.filter(Boolean).flatMap((u) => ["--pr", u])]);
    return "its pull request is open, and in review";
  }
  /** each branch it made something on, sent: repo@sha of each */
  private async pushed(): Promise<string[]> {
    const at: string[] = [];
    for (const m of [...this.made].sort((a, b) => Number(b.copy.repo === "pokefirered-daemons") - Number(a.copy.repo === "pokefirered-daemons"))) if (m.out) {
      if (!(await this.beat(true))) throw new Halt("stopped", String(this.stop.signal.reason));
      if (this.dry) this.say(`would push ${m.out.commit.slice(0, 9)} to ${m.copy.repo} ${m.copy.branch}`); else await push(m.copy, m.out.commit);
      at.push(`${SHORT[m.copy.repo] ?? m.copy.repo}@${m.out.commit.slice(0, 9)}`);
    }
    return at;
  }
  private async pull(m: Made, end: End & { how: "done" }): Promise<string> {
    const { j } = this, repo = `${OWNER}/${m.copy.repo}`, gh = async (...a: string[]) => (await run("gh", a, { cwd: this.dir, timeout: 60_000 })).stdout.trim();
    if (this.dry) { this.say(`would open a pull request in ${repo}: ${j.ticket}: ${end.title}`); return ""; }
    const open = JSON.parse(await gh("pr", "list", "--repo", repo, "--head", m.copy.branch, "--state", "open", "--json", "url,isCrossRepository") || "[]") as { url: string; isCrossRepository?: boolean }[], ours = open.find((p) => p.isCrossRepository === false);
    if (ours) return ours.url;   // one from somebody's own copy of the repository can have a branch of the same name
    if (!(await this.beat(true))) throw new Halt("stopped", `${String(this.stop.signal.reason)}; its branch is at GitHub, without a pull request`);
    const words = `${end.summary}\n\n## Its tests, run in the box\n${m.said.map((s) => `- ${plain(s, 300)}`).join("\n")}\n\n${by(j.harness, j.lane)} Read it as you would a stranger's.`;
    return (await gh("pr", "create", "--repo", repo, "--head", m.copy.branch, "--base", m.copy.into, "--title", `${j.ticket}: ${end.title}`, "--body", words)).split("\n").at(-1) ?? "";
  }

  async go(): Promise<string> {
    const { j } = this, h = j.harness, row = { run: this.id, harness: h.id, lane: j.lane, ticket: j.ticket, in: 0, out: 0, cost: 0 };
    let came = "", began = false;
    const end = (why: string) => () => this.stop.abort(why), term = end("it was told to stop");
    process.on("SIGTERM", term); process.on("SIGINT", term);
    this.stop.signal.addEventListener("abort", () => this.box?.close());   // a command it is in the middle of ends too
    const late = setTimeout(() => this.late.abort(`it had its ${HOURS} hours`), HOURS * 3_600_000), beats = setInterval(() => void this.beat(), BEAT);
    const disk = setInterval(() => { if (this.room() < ROOM.on) this.stop.abort("the disk is nearly full"); }, 5000);
    try {
      this.say(`${h.name} (${h.model}), for ${j.kind}: ${this.dir}`);
      await this.leftovers();
      await this.ready();
      if (!j.asked && j.kind !== "conflict") await this.ticket(["claim", j.ticket, "--lane", j.lane, "--branch", this.branch, "--note", `Claimed on ${this.branch}. ${by(h, j.lane)}`]);
      began = true;
      came = await this.deliver(await this.work());
    } catch (e) { came = `${began ? "stopped" : "could not begin"}: ${e instanceof Halt || !began ? (e as Error).message : outOf(e)}`; }
    finally {
      clearTimeout(late); clearInterval(beats); clearInterval(disk); process.off("SIGTERM", term); process.off("SIGINT", term);
      this.box?.close();
      // one that goes wrong keeps none of the others from being done, and the room comes back before anything is written
      const each = async (what: string, does: () => unknown) => { try { await does(); } catch (e) { this.say(`${what}: ${outOf(e)}`); } };
      await each("not all of it could be cleared away", () => this.clear(this.dir));
      await each("what came of it was not written down", () => this.record({ came }));
      await each("what came of it is not on its page", () => this.ledger.add({ ...row, came: oneLine(came, 200) }));
      if (!this.dry && !this.lost) await each("its lock was not let go", () => this.python("metronome.py", ["release", j.lane, "--run", j.run, ...(began ? [] : ["--not-started"])]));
      this.say(came);
    }
    return came;
  }
}

if (process.argv[1] && import.meta.filename === realpathSync(process.argv[1])) {
  process.stdout.on("error", () => {});   // a log that can't be written to does not end a run
  const a = process.argv.slice(2), file = a[a.indexOf("--job") + 1];
  if (!a.includes("--job") || !file) { console.error("harness: --job FILE [--dry-run], as DAEMONS tools/harness.py writes it"); process.exit(64); }
  const came = await new Run(JSON.parse(readFileSync(file, "utf8")) as Job, { dry: a.includes("--dry-run") }).go();
  process.exit(/^(could not begin|stopped)/.test(came) ? 1 : 0);
}
