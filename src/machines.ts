// E-26: how much work each machine is doing (the user, 2026-11-25: "which lanes/sessions run there, CPU/RAM/disk, and
// roverbyteseer's limits as the main server -- so work can be balanced between the dev laptop and the server").
//
// A machine reports itself: sample() reads this machine's own load, memory, disk, the Claude sessions working there (by
// the repository each works in) and our own login agents (ca.codemusic.*). The site samples the machine it runs on
// itself; another machine sends its sample to POST /api/machines every minute (machine_report.ts), with the machines'
// key (a random secret in ~/.eudaimonia-machines.env on each machine, never in a repository). The Tiiny, an appliance,
// runs nothing of ours: the site asks whether its API answers, and how fast. Numbers only -- never a file's words, never
// a path beyond a repository's name -- and the sessions and agents are shown to someone signed in only.
import { execFile } from "node:child_process";
import { cpus, freemem, hostname, loadavg, totalmem } from "node:os";
import { statfsSync } from "node:fs";
import { promisify } from "node:util";

import { fileURLToPath } from "node:url";
import { Tries, type Failing } from "./review_tries.ts";

const TRIES = fileURLToPath(new URL("../data/sandbox/review_tries.json", import.meta.url));
const run = promisify(execFile);
export const STALE_MS = 3 * 60 * 1000;
const REPO = /\/Projects\/([A-Za-z0-9._-]+)/;

export type Sample = {
  name: string; at: string; cores: number; load: [number, number, number];
  memory: { total: number; used: number }; disk: { total: number; free: number };
  sessions: { repo: string; count: number }[]; agents: string[];
  /** E-68: the pull request reviews that fail here, if any */ reviews?: Failing | null;
};
export type Probe = { name: string; at: string; up: boolean; ms: number | null; models: number | null };
export type MachineView = Sample & { role: string; stale: boolean; busy: string[] };

/** the repository a working folder belongs to: ~/Projects/<repo>/..., a worktree counted as its repository */
export function repoOf(cwd: string): string {
  return REPO.exec(cwd)?.[1] ?? "elsewhere";
}

/** what is too much for a machine: the CPU past 80% of its cores, memory past 90%, under 5 GB of disk */
export function busy(s: Sample): string[] {
  const out: string[] = [];
  if (s.load[1] / s.cores > 0.8) out.push("CPU");
  if (s.memory.used / s.memory.total > 0.9) out.push("memory");
  if (s.disk.free < 5 * 1024 ** 3) out.push("disk");
  return out;
}

type Sh = (cmd: string, args: string[]) => Promise<string>;
const sh: Sh = async (cmd, args) => (await run(cmd, args, { timeout: 8000, maxBuffer: 1 << 22 })).stdout;

/** memory in use: on a Mac, what vm_stat counts as active, wired and compressed (free memory there is mostly cache) */
async function usedMemory(x: Sh): Promise<number> {
  if (process.platform !== "darwin") return totalmem() - freemem();
  try {
    const out = await x("vm_stat", []);
    const page = Number(/page size of (\d+)/.exec(out)?.[1] ?? 16384);
    const pages = (k: string) => Number(new RegExp(`${k}:\\s+(\\d+)`).exec(out)?.[1] ?? 0);
    return (pages("Pages active") + pages("Pages wired down") + pages("Pages occupied by compressor")) * page;
  } catch { return totalmem() - freemem(); }
}

/** the Claude sessions working on this machine, counted by the repository each works in */
async function sessions(x: Sh): Promise<{ repo: string; count: number }[]> {
  try {
    const ps = await x("ps", ["-axo", "pid=,comm="]);
    const pids = ps.split("\n").map((l) => l.trim().split(/\s+/, 2)).filter(([, c]) => c && /(^|\/)claude$/.test(c)).map(([p]) => p);
    if (!pids.length) return [];
    const out = await x("lsof", ["-a", "-d", "cwd", "-Fn", "-p", pids.join(",")]).catch((e: { stdout?: string }) => e.stdout ?? "");
    const n = new Map<string, number>();
    for (const line of out.split("\n")) if (line.startsWith("n")) { const r = repoOf(line.slice(1)); n.set(r, (n.get(r) ?? 0) + 1); }
    return [...n].map(([repo, count]) => ({ repo, count })).sort((a, b) => b.count - a.count || a.repo.localeCompare(b.repo));
  } catch { return []; }
}

/** our own login agents running here (launchd's ca.codemusic.* with a process) */
async function agents(x: Sh): Promise<string[]> {
  if (process.platform !== "darwin") return [];
  try {
    return (await x("launchctl", ["list"])).split("\n").map((l) => l.split("\t")).filter((c) => c.length === 3 && /^\d+$/.test(c[0]) && c[2].startsWith("ca.codemusic."))
      .map((c) => c[2].slice("ca.codemusic.".length)).sort();
  } catch { return []; }
}

export async function sample(o: { name?: string; x?: Sh; root?: string; tries?: string } = {}): Promise<Sample> {
  const x = o.x ?? sh, fs = statfsSync(o.root ?? "/");
  const [used, sess, ag] = await Promise.all([usedMemory(x), sessions(x), agents(x)]);
  const l = loadavg();
  return {
    name: o.name ?? hostname().split(".")[0], at: new Date().toISOString(), cores: cpus().length,
    load: [l[0], l[1], l[2]].map((v) => Math.round(v * 100) / 100) as [number, number, number],
    memory: { total: totalmem(), used }, disk: { total: fs.blocks * fs.bsize, free: fs.bavail * fs.bsize },
    sessions: sess, agents: ag, reviews: new Tries(o.tries ?? TRIES).failing(),
  };
}

/** a sample sent by another machine, taken only in its shape (a reporter's mistake must not become the page's) */
export function shaped(v: unknown): Sample | null {
  const s = v as Sample;
  const num = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0;
  if (!s || typeof s.name !== "string" || !/^[A-Za-z0-9._-]{1,40}$/.test(s.name) || !num(s.cores) || !Array.isArray(s.load) ||
      s.load.length !== 3 || !s.load.every(num) || !num(s.memory?.total) || !num(s.memory?.used) || !num(s.disk?.total) || !num(s.disk?.free))
    return null;
  const sess = Array.isArray(s.sessions) ? s.sessions.filter((x) => x && typeof x.repo === "string" && num(x.count)).slice(0, 20)
    .map((x) => ({ repo: x.repo.replace(/[^A-Za-z0-9._-]/g, "").replace(/\.{2,}/g, "").slice(0, 40) || "elsewhere", count: x.count })) : [];
  const ag = Array.isArray(s.agents) ? s.agents.filter((a) => typeof a === "string" && /^[a-z0-9.-]{1,60}$/.test(a)).slice(0, 40) : [];
  const rv = s.reviews, reviews = rv && num(rv.count) && rv.count > 0 && Number.isFinite(Date.parse(rv.since)) && typeof rv.why === "string"
    ? { count: rv.count, since: rv.since, why: rv.why.slice(0, 200) } : null;
  return { name: s.name, at: new Date().toISOString(), cores: s.cores, load: s.load, memory: s.memory, disk: s.disk, sessions: sess, agents: ag, reviews };
}

/** the machines' latest samples, and the Tiiny's last probe */
export class Machines {
  private readonly samples = new Map<string, Sample>();
  private probe: Probe | null = null;
  private readonly now: () => number;
  private readonly roles: Record<string, string>;
  constructor(o: { now?: () => number; roles?: Record<string, string> } = {}) {
    this.now = o.now ?? (() => Date.now());
    this.roles = o.roles ?? {};
  }
  take(s: Sample) { this.samples.set(s.name, s); }
  probed(p: Probe) { this.probe = p; }
  view(): { machines: MachineView[]; tiiny: Probe | null } {
    const machines = [...this.samples.values()].map((s) => ({ ...s, role: this.roles[s.name] ?? "", stale: this.now() - Date.parse(s.at) > STALE_MS, busy: busy(s) }))
      .sort((a, b) => (a.role === "the main server" ? -1 : 0) - (b.role === "the main server" ? -1 : 0) || a.name.localeCompare(b.name));
    return { machines, tiiny: this.probe };
  }
}

/** the Tiiny's API: does it answer, how fast, and how many models it lists (its key is not needed to be told no) */
export async function probeTiiny(url: string, o: { fetch?: typeof fetch; now?: () => number } = {}): Promise<Probe> {
  const f = o.fetch ?? fetch, now = o.now ?? (() => Date.now()), t = now();
  try {
    const r = await f(`${url.replace(/\/+$/, "")}/models`, { signal: AbortSignal.timeout(8000) });
    const ms = now() - t;
    let models: number | null = null;
    if (r.ok) { try { models = ((await r.json()) as { data?: unknown[] }).data?.length ?? null; } catch { /* not a list */ } }
    return { name: "Tiiny", at: new Date().toISOString(), up: r.status < 500, ms, models };
  } catch { return { name: "Tiiny", at: new Date().toISOString(), up: false, ms: null, models: null }; }
}
