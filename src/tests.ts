// E-54, THE TESTS: each suite's latest result -- GitHub Actions' on each repository's main branch, and the suites run on
// this machine, which leave theirs in ~/.daemons/tests/<suite>.json (tools/smoketest.mjs in DAEMONS, T-643). Read half an
// hour at a time: an unsigned reader of GitHub has sixty calls an hour, and THE CHANGES spends some of them.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { OWNER, ticketsIn, type Repo } from "./changes.ts";

const RUNS_MS = 30 * 60 * 1000;
/** the branch each repository is worked on; any other's runs (a tag, a pull request) are not its result */
const BRANCH: Record<string, string> = { "pokefirered-daemons": "context-content" };
/** the workflows that test something; the rest only build or publish */
const TESTS = /test|check|smoke|lint/i;

export type Suite = { repo: string; title: string; suite: string; tier: string; ok: boolean | null; at: string; url: string | null;
                      subject: string; tickets: string[];
                      /** failing: when it first did, if that is among the runs read */ since: string | null;
                      /** a newer run has not finished */ running: boolean };
export type TestsView = { at: string; suites: Suite[]; why: string | null };
type Run = { name: string; path?: string; head_branch: string; event: string; status: string; conclusion: string | null; run_started_at: string;
             html_url: string; head_commit?: { message?: string } | null };
type Fetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** one repository's runs, newest first -> each test workflow's latest result. A cancelled or skipped run says nothing. */
export function suitesOf(repo: Repo, runs: Run[]): Suite[] {
  const branch = BRANCH[repo.name] ?? "main", by = new Map<string, Run[]>();
  for (const r of runs)
    if (r.head_branch === branch && r.event !== "pull_request" && TESTS.test(r.name)) by.set(r.name, [...(by.get(r.name) ?? []), r]);
  const out: Suite[] = [];
  for (const [suite, all] of by) {
    const done = all.filter((r) => r.status === "completed" && !["cancelled", "skipped", "neutral", "stale"].includes(r.conclusion ?? ""));
    const last = done[0] ?? null, ok = last ? last.conclusion === "success" : null;
    const green = done.findIndex((r) => r.conclusion === "success");
    const bad = ok === false ? done.slice(0, green < 0 ? done.length : green) : [];
    const shown = last ?? all[0];
    const subject = (r: Run) => (r.head_commit?.message ?? "").split("\n")[0];
    out.push({ repo: repo.name, title: repo.title, suite, tier: "every commit", ok, at: shown.run_started_at, url: shown.html_url,
               subject: subject(shown), tickets: [...new Set((bad.length ? bad : [shown]).flatMap((r) => ticketsIn(subject(r))))],
               since: bad.length && green >= 0 ? bad[bad.length - 1].run_started_at : null, running: all[0] !== last && all[0].status !== "completed" });
  }
  return out;
}

/** the suites run here: ~/.daemons/tests/*.json {suite, title, repo, tier, ok, at, subject?, tickets?}; a bad file is left out */
export function localSuites(dir: string): Suite[] {
  let names: string[] = [];
  try { names = readdirSync(dir).filter((n) => n.endsWith(".json")).sort(); } catch { return []; }
  return names.flatMap((n) => {
    try {
      const s = JSON.parse(readFileSync(join(dir, n), "utf8")) as Record<string, unknown>, str = (k: string) => String(s[k] ?? "").slice(0, 200);
      if (typeof s.ok !== "boolean" || !str("suite") || !Number.isFinite(Date.parse(str("at")))) return [];
      return [{ repo: str("repo"), title: str("title"), suite: str("suite"), tier: str("tier"), ok: s.ok, at: str("at"), url: null, subject: str("subject"),
                tickets: ticketsIn(Array.isArray(s.tickets) ? s.tickets.join(" ") : ""), since: null, running: false }];
    } catch { return []; }
  });
}

export class Tests {
  private readonly o: { repos: Repo[]; local: string; fetch: Fetch; now: () => number };
  private kept = new Map<string, Suite[]>();
  private read: { at: number; why: string | null } | null = null;
  private reading: Promise<void> | null = null;

  constructor(o: { repos: Repo[]; local: string; fetch?: Fetch; now?: () => number }) {
    this.o = { ...o, fetch: o.fetch ?? ((url, init) => fetch(url, init)), now: o.now ?? (() => Date.now()) };
  }

  async view(): Promise<TestsView> {
    if (!this.read || this.o.now() - this.read.at >= RUNS_MS) await (this.reading ??= this.readRuns().finally(() => { this.reading = null; }));
    const suites = [...this.kept.values()].flat().concat(localSuites(this.o.local));
    // what fails first, then the newest
    suites.sort((a, b) => Number(b.ok === false) - Number(a.ok === false) || Date.parse(b.at) - Date.parse(a.at));
    return { at: new Date(this.read!.at).toISOString(), suites, why: this.read!.why };
  }

  private async readRuns(): Promise<void> {
    let why: string | null = null;
    for (const r of this.o.repos) {
      // a repository that can't be read keeps what was read of it before
      try {
        const res = await this.o.fetch(`https://api.github.com/repos/${OWNER}/${r.name}/actions/runs?branch=${BRANCH[r.name] ?? "main"}&per_page=40`,
          { headers: { Accept: "application/vnd.github+json", "User-Agent": "eudaimonia-dashboard" } });
        if (!res.ok) { why = `GitHub said ${res.status}`; continue; }
        this.kept.set(r.name, suitesOf(r, ((await res.json()) as { workflow_runs?: Run[] }).workflow_runs ?? []));
      } catch (e) { why = `GitHub can't be reached (${(e as Error).message})`; }
    }
    this.read = { at: this.o.now(), why };
  }
}
