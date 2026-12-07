// E-27: the FRM's pages on this site (DAEMONS' FRM/README.md): every cycle's demo and retro, read from DAEMONS beside this
// repository and never kept here. Anyone reads them, unless an admin says in SETTINGS that a kind needs a sign-in. A
// signed-in admin gives a feature feedback, and SUBMIT opens a ticket for each change asked, related to the feature's own,
// or puts praise or a thought on the feature's ticket as a note. The tickets are opened by DAEMONS' tools/tickets.py, which
// alone gives out ids.
//
// What it will serve is a list, not a folder: DAEMONS also holds what is private (docs/private, qa/screenshots/private).
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { Refused } from "./accounts.ts";
import { LANES, PROJECTS, TICKET_ID } from "./redmine.ts";

export const KINDS = ["index", "demo", "retro"] as const;
export type Kind = (typeof KINDS)[number];
export type Public = Record<Kind, boolean>;
const CYCLE = String.raw`(R\d{1,3}C\d{1,2}[FH]) (?:Forward|Horizon)`;
const PAGE = new RegExp(`^FRM/(?:(index)|${CYCLE}/(demo|retro))\\.html$`);
const ASSETS: [RegExp, string][] = [
  [new RegExp(`^FRM/${CYCLE}/[TCEB]-\\d{1,5}\\.mp3$`), "audio/mpeg"],
  [/^gfx\/daemons\/[a-z0-9_]+_front\.png$/, "image/png"],
  [/^qa\/screenshots\/\d{4}-\d\d-\d\d\/[^/]+\.png$/, "image/png"],
  [/^qa\/screenshots\/\d{4}-\d\d-\d\d\/[^/]+\.jpe?g$/, "image/jpeg"],
  [/^qa\/screenshots\/\d{4}-\d\d-\d\d\/[^/]+\.gif$/, "image/gif"],
];
const TEXT_MOST = 2000, ITEMS_MOST = 40;

export type Found = { kind: Kind; path: string; type: string; page: boolean };
export type Feedback = { feature: string; wants: "change" | "note"; text: string };
export type Said = { feature: string; ok: boolean; ticket?: string; error?: string };
/** tools/tickets.py, run with these arguments: what it printed, or thrown */
export type Run = (args: string[]) => Promise<string>;

export function ticketsPy(root: string): Run {
  return (args) => new Promise((done, no) => execFile("python3", ["tools/tickets.py", ...args], { cwd: root, timeout: 90_000 },
    (e, out, err) => (e ? no(new Error((err || e.message).trim().split("\n").at(-1))) : done(out))));
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").replace(/\s\|(?=\s|$)/g, " /").trim();

export class Frm {
  private root: string; private file: string | null; private run: Run; private day: () => string;
  private busy = false;
  constructor(o: { root: string; file?: string | null; run?: Run; day?: () => string }) {
    this.root = o.root; this.file = o.file ?? null; this.run = o.run ?? ticketsPy(o.root);
    this.day = o.day ?? (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
  }

  /** What anyone may read; a file that cannot be read makes everything private, never public. */
  public(): Public {
    if (!this.file || !existsSync(this.file)) return { index: true, demo: true, retro: true };
    let v: Record<string, unknown> = {};
    try { v = JSON.parse(readFileSync(this.file, "utf8")) ?? {}; } catch { /* all private */ }
    return { index: v.index === true, demo: v.demo === true, retro: v.retro === true };
  }

  setPublic(kind: unknown, on: unknown): Public {
    if (!KINDS.includes(kind as Kind) || typeof on !== "boolean") throw new Refused("Send {kind: index | demo | retro, public: true | false}.");
    const v = { ...this.public(), [kind as Kind]: on };
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file + ".new", JSON.stringify(v), { mode: 0o600 });
      renameSync(this.file + ".new", this.file);
    }
    return v;
  }

  /** The file a path under /frm/ names, if it is one of the FRM's. */
  find(under: string): Found | null {
    let rel = "";
    try { rel = decodeURIComponent(under); } catch { return null; }
    if (rel.includes("..") || rel.includes("\\") || rel.includes("\0")) return null;
    const page = PAGE.exec(rel), type = page ? "text/html; charset=utf-8" : ASSETS.find(([re]) => re.test(rel))?.[1];
    if (!type) return null;
    const path = join(this.root, rel);
    if (!existsSync(path)) return null;
    // a link out of the folder it stands in is not followed
    if (realpathSync(path) !== join(realpathSync(this.root), ...rel.split("/")) || path.includes(`${sep}private${sep}`)) return null;
    return { kind: (page ? page[1] ?? page[3] : "demo") as Kind, path, type, page: !!page };
  }

  /** A page as it is sent, its own script allowed by its hash, and the feedback's script beside it on a demo. */
  html(f: Found): { body: string; csp: string } {
    let body = readFileSync(f.path, "utf8"), hashes = "";
    if (f.kind === "demo") {
      hashes = [...body.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => ` 'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`).join("");
      body = body.replace(/<\/body>\s*<\/html>\s*$/, '<script type="module" src="/frm.js"></script>\n</body>\n</html>\n');
    }
    return { body, csp: `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'${hashes}; frame-ancestors 'none'; base-uri 'none'; form-action 'self'` };
  }

  /** Each feature's feedback, in turn: a change is a ticket, anything else a note. One that fails does not stop the rest. */
  async submit(cycle: unknown, items: unknown): Promise<Said[]> {
    const c = String(cycle ?? "");
    const dir = /^R\d{1,3}C\d{1,2}[FH]$/.test(c) ? join(this.root, "FRM", `${c} ${c.endsWith("H") ? "Horizon" : "Forward"}`) : "";
    if (!dir || !existsSync(join(dir, "demo.html"))) throw new Refused("No such demo.", 404);
    if (!Array.isArray(items) || !items.length || items.length > ITEMS_MOST) throw new Refused("Say something about a feature first.");
    const all = items.map((i: Partial<Feedback> | null) => {
      const feature = String(i?.feature ?? ""), text = oneLine(String(i?.text ?? "")), wants = i?.wants;
      const about = TICKET_ID.test(feature) ? join(dir, `${feature}.json`) : "";
      if (!about || !existsSync(about)) throw new Refused("No such feature in that demo.", 404);
      if (!text || (wants !== "change" && wants !== "note")) throw new Refused("Say something about a feature first.");
      if (text.length > TEXT_MOST) throw new Refused("That is too long.");
      return { feature, text, wants, d: JSON.parse(readFileSync(about, "utf8")) as { name: string; lane: string; tickets: string[] } };
    });
    if (this.busy) throw new Refused("The last feedback is still being written. Try again in a minute.", 409);
    this.busy = true;
    try {
      const out: Said[] = [];
      for (const { feature, text, wants, d } of all) {
        const from = `the user, ${this.day()}, on the ${c} demo`, lane = (LANES as readonly string[]).includes(d.lane) ? d.lane : "playground";
        try {
          if (wants === "note") {
            await this.run(["note", feature, "--lane=playground", `--text=**Feedback** (*${from}*): ${text}`]);
            out.push({ feature, ok: true });
          } else {
            const made = await this.run(["new", "--lane=playground", `--to=${lane}`, `--project=${PROJECTS.find((p) => p.prefix === feature[0])!.ident}`,
              `--title=${c} demo, ${oneLine(String(d.name)).slice(0, 80)}: ${text.length > 90 ? text.slice(0, 90).replace(/\s+\S*$/, "") + "..." : text}`,
              `--body=${text}`, `--where=${d.tickets.join(", ")}`, `--from=${from}`, "--relate", ...d.tickets]);
            out.push({ feature, ok: true, ticket: /^([TCEB]-\d+): opened/m.exec(made)?.[1] });
          }
        } catch (e) { out.push({ feature, ok: false, error: `It could not be written: ${(e as Error).message}` }); }
      }
      return out;
    } finally { this.busy = false; }
  }
}
