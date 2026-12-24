// E-97 (CEREMONIES, docs/superpowers/specs/2026-12-13-ceremonies-design.md section 7): a 1:1 with a person, live. Its
// opener is DAEMONS' tools/oneone.py's, made ahead; the rest is said here, the person typing and the daemon answering
// in its voice (speak.ts), and kept here, by the 1:1, so the call can be played back from the list. Ended, its notes go
// to the company log as the pair's ONEONE, written as the report's lane. An admin's alone, as every 1:1 is.
// E-98: a 1:1 asked for by hand (REQUESTED) is made by tools/oneone.py --request, run here in the background.
// E-100: a live PARALLAX with a person is kept here the same way, by `parallax:<cycle>/<pair>`.
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";

export type Said = { said: string; answer: string; at: string; id?: string; /** E-166: whoever said it, by account */ by?: string };
export type Live = { talk: Said[]; ended: string | null; notes: string };
const TALK_MOST = 60, NOTES_MOST = 900;

export class LiveOneOnes {
  private readonly file: string | null;
  private v: Record<string, Live> = {};
  constructor(file: string | null) {
    this.file = file;
    if (file) try { const r = JSON.parse(readFileSync(file, "utf8")); if (r && typeof r === "object") this.v = r; } catch { /* none yet */ }
  }
  of(key: string): Live { return this.v[key] ?? { talk: [], ended: null, notes: "" }; }
  say(key: string, s: Said) {
    const l = this.of(key);
    if (l.ended) throw new Refused("That 1:1 has ended.", 409);
    if (l.talk.length >= TALK_MOST) throw new Refused("That is a long 1:1: end it, and ask for another.", 409);
    this.v[key] = { ...l, talk: [...l.talk, s] };
    this.save();
  }
  end(key: string, notes: unknown, at: string): Live {
    const l = this.of(key);
    if (l.ended) throw new Refused("That 1:1 has ended.", 409);
    const n = typeof notes === "string" ? notes.replace(/\s+/g, " ").trim() : "";
    if (n.length > NOTES_MOST) throw new Refused(`The notes are ${NOTES_MOST} letters at most.`);
    this.v[key] = { ...l, ended: at, notes: n };
    this.save();
    return this.v[key];
  }
  private save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file + ".new", JSON.stringify(this.v), { mode: 0o600 }); renameSync(this.file + ".new", this.file);
  }
}

/** one of DAEMONS' ceremony tools (tools/oneone.py, tools/parallax.py), run with these arguments, in the background:
 *  resolves with what it printed */
export type RunOneOne = (args: string[]) => Promise<string>;
export function toolPy(root: string, tool: "oneone" | "parallax" | "adhoc"): RunOneOne {
  return (args) => new Promise((done, no) => execFile("python3", [`tools/${tool}.py`, ...args], { cwd: root, timeout: 30 * 60_000 },
    (e, out, err) => (e ? no(new Error((err || e.message).trim().split("\n").at(-1))) : done(out))));
}
export const oneonePy = (root: string) => toolPy(root, "oneone");
export const parallaxPy = (root: string) => toolPy(root, "parallax");   // E-100
export const adhocPy = (root: string) => toolPy(root, "adhoc");   // E-101
