// E-24: PRIVATE MERGES (the user, 2026-11-25). The private files are kept in step between the two machines by Syncthing
// (T-636), one folder for each `!/` line of a repository's .stignore. A file changed on both machines is left as two: the
// one in place, and NAME.sync-conflict-<day>-<time>-<machine>.EXT beside it, the machine being whose change won its place. This finds them, gives an admin both, and
// puts back one file. Nothing is lost: both are kept, as they were, in the site's own data first. Their words go to a
// signed-in admin and nowhere else -- never a log, nor a page anyone else can read, who may learn only how many there are.
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { Refused } from "./accounts.ts";

const CONFLICT = /^(.*)\.sync-conflict-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})-([A-Z2-7]{7})(\.[^.]*)?$/;
export const TEXT_MOST = 512 * 1024, MERGE_BODY_MOST = 2 * 1024 * 1024;
const SCAN_MS = 30_000, ENTRIES_MOST = 50_000;

export type Repo = { name: string; root: string };
type Found = { id: string; repo: string; place: string; other: string; at: string; machine: string };
export type Listed = { id: string; repo: string; path: string; at: string; here: string; other: string };

const sha = (b: Buffer | null) => (b ? createHash("sha256").update(b).digest("hex") : "none");
const textOf = (b: Buffer): string | null => {
  if (b.length > TEXT_MOST || b.includes(0)) return null;
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b); } catch { return null; }
};
const isFile = (p: string) => { try { return lstatSync(p).isFile(); } catch { return false; } };

/** the machines Syncthing knows, by the seven letters a conflict names one with (only their names: never its key) */
export function machinesOf(config: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of config.matchAll(/<device id="([A-Z2-7]{7})[A-Z2-7-]*" name="([^"]*)"/g)) if (m[2]) out.set(m[1], m[2]);
  return out;
}

export class PrivateMerges {
  private readonly repos: Repo[];
  private readonly kept: string;
  private readonly machines: () => Map<string, string>;
  private readonly now: () => number;
  private last: { at: number; found: Found[]; cut: boolean } | null = null;
  /** `kept`: the site's own folder, where both files of every pair go before one is put back */
  constructor(o: { repos: Repo[]; kept: string; machines?: () => Map<string, string>; now?: () => number }) {
    this.repos = o.repos; this.kept = o.kept; this.machines = o.machines ?? (() => new Map()); this.now = o.now ?? Date.now;
  }

  /** where a repository's private files are, and whether all beneath is theirs: its .stignore's `!/` lines, as
   *  DAEMONS' tools/private_sync.py reads them */
  private places(r: Repo): { dir: string; deep: boolean }[] {
    const list = join(r.root, ".stignore"), out = new Map<string, boolean>();
    if (!isFile(list)) return [];
    for (const line of readFileSync(list, "utf8").split("\n")) {
      if (!line.startsWith("!/")) continue;
      const p = join(r.root, line.slice(2).trim().replace(/\/+$/, ""));
      if (!(p + "/").startsWith(r.root + "/")) continue;
      let dir = false;
      try { dir = lstatSync(p).isDirectory(); } catch { /* a file or a pattern */ }
      const d = dir ? p : dirname(p);
      out.set(d, dir || !!out.get(d));
    }
    return [...out].map(([dir, deep]) => ({ dir, deep }));
  }

  private find(): Found[] {
    if (this.last && this.now() - this.last.at < SCAN_MS) return this.last.found;
    const found = new Map<string, Found>();
    let seen = 0;
    for (const r of this.repos) {
      const walk = (dir: string, deep: boolean) => {
        let entries;
        try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const e of entries) {
          if (++seen > ENTRIES_MOST) return;
          const p = join(dir, e.name);
          if (e.isDirectory()) { if (deep && e.name !== ".stversions" && e.name !== ".stfolder") walk(p, true); continue; }   // never a link
          const m = e.isFile() ? CONFLICT.exec(e.name) : null;
          if (!m || !(m[1] + (m[9] ?? ""))) continue;   // a dotfile's is all after the machine: .env's is .sync-conflict-….env
          const id = createHash("sha256").update(p).digest("hex").slice(0, 16);
          found.set(id, { id, repo: r.name, place: join(dir, m[1] + (m[9] ?? "")), other: p, at: `${m[2]}-${m[3]}-${m[4]}T${m[5]}:${m[6]}:${m[7]}`, machine: m[8] });
        }
      };
      for (const { dir, deep } of this.places(r)) walk(dir, deep);
    }
    this.last = { at: this.now(), cut: seen > ENTRIES_MOST, found: [...found.values()].sort((a, b) => a.at.localeCompare(b.at) || a.other.localeCompare(b.other)) };
    return this.last.found;
  }

  /** whose each file is: the conflict's name says who made the one IN PLACE (Syncthing names the change that won), so
   *  with two machines the one set aside is the other's */
  private sides(f: Found): { here: string; other: string } {
    const all = this.machines(), here = all.get(f.machine), rest = [...all].filter(([id]) => id !== f.machine);
    return { here: here ?? "The one in place", other: here && rest.length === 1 ? rest[0][1] : "The one set aside" };
  }

  /** whether there was too much to look through, so there may be more */
  cut(): boolean { this.find(); return this.last!.cut; }
  count(): number { return this.find().length; }
  list(): Listed[] {
    return this.find().map((f) => ({ id: f.id, repo: f.repo, path: f.place.slice(this.repos.find((r) => r.name === f.repo)!.root.length + 1), at: f.at, ...this.sides(f) }));
  }

  private get(id: string): Found {
    const f = this.find().find((x) => x.id === id);
    if (!f || !isFile(f.other)) { this.last = null; throw new Refused("That one is no longer in conflict.", 404); }
    if (existsSync(f.place) && !isFile(f.place)) throw new Refused("What is in its place is not a file.");
    return f;
  }
  private both(f: Found) { return { here: isFile(f.place) ? readFileSync(f.place) : null, other: readFileSync(f.other) }; }

  /** both files: their words when both are text and not too long, and what each was, to be sent back with a choice */
  view(id: string) {
    const f = this.get(id), b = this.both(f), here = b.here ? textOf(b.here) : "", other = textOf(b.other), text = here !== null && other !== null;
    return { ...this.list().find((x) => x.id === id)!, gone: !b.here, text, hereText: text ? here : null, otherText: text ? other : null,
             hereSize: b.here?.length ?? 0, otherSize: b.other.length, hereWas: sha(b.here), otherWas: sha(b.other) };
  }

  /** one file put back: a side taken whole, or words of the admin's own choosing. Refused if either changed meanwhile. */
  settle(id: string, body: { take?: unknown; text?: unknown; hereWas?: unknown; otherWas?: unknown }): { left: number } {
    const f = this.get(id), b = this.both(f);
    const unchanged = () => {
      if (!isFile(f.other) || body.hereWas !== sha(isFile(f.place) ? readFileSync(f.place) : null) || body.otherWas !== sha(readFileSync(f.other)))
        throw new Refused("One of them has changed since you opened it. Open it again.", 409);
    };
    if (body.hereWas !== sha(b.here) || body.otherWas !== sha(b.other)) throw new Refused("One of them has changed since you opened it. Open it again.", 409);
    let put: Buffer | null;
    if (body.take === "here") put = null;
    else if (body.take === "other") put = b.other;
    else if (body.take === undefined && typeof body.text === "string") {
      if ((b.here && textOf(b.here) === null) || textOf(b.other) === null) throw new Refused("That isn't a text file: take one of the two.");
      put = Buffer.from(body.text, "utf8");
      if (put.length > 2 * TEXT_MOST) throw new Refused("That is too long.", 413);
    } else throw new Refused("Take one of the two, or send the words.");

    const dir = join(this.kept, `${new Date(this.now()).toISOString().replace(/[:.]/g, "-")}-${id}-${randomBytes(3).toString("hex")}`);
    mkdirSync(this.kept, { recursive: true, mode: 0o700 });
    mkdirSync(dir, { mode: 0o700 });
    if (b.here) writeFileSync(join(dir, basename(f.place)), b.here, { mode: 0o600, flag: "wx", flush: true });
    writeFileSync(join(dir, basename(f.other)), b.other, { mode: 0o600, flag: "wx", flush: true });
    if (put) {
      const tmp = join(dirname(f.place), `~syncthing~eudaimonia-${randomBytes(6).toString("hex")}.tmp`);   // a name Syncthing never shares
      try {
        writeFileSync(tmp, put, { mode: 0o600, flag: "wx", flush: true });
        chmodSync(tmp, statSync(b.here ? f.place : f.other).mode & 0o777);
        unchanged();   // again, at the last moment: keeping both took a while
        renameSync(tmp, f.place);
      } catch (e) { rmSync(tmp, { force: true }); throw e; }
    }
    else unchanged();
    if (sha(readFileSync(f.other)) !== body.otherWas) { this.last = null; throw new Refused("The one set aside has just changed. Open it again.", 409); }
    unlinkSync(f.other);
    this.last = null;
    return { left: this.count() };
  }
}
