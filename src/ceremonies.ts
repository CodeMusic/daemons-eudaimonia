// E-90 (CEREMONIES, docs/superpowers/specs/2026-12-13-ceremonies-design.md sections 2 and 3): what each item of the
// CEREMONIES fly-out lists, read from DAEMONS' FRM folders beside this repository and never kept here. One row a cycle,
// newest first: its long name and dates, its HEADING (FORWARD, HORIZON, later LATENT) with what it covered beneath, and
// when it was held. A row opens what exists today: a ShowCase its demo page, a Feedback Loop its retro page.
// SYNCUPS, 1:1s, PARALLAX and AD-HOC MEETINGS list nothing until their scripts write them (stages 2 to 6).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Feature } from "./frm.ts";

export const CEREMONIES = ["syncups", "showcases", "feedback", "oneones", "parallax", "adhoc"] as const;
export type Ceremony = (typeof CEREMONIES)[number];
export const isCeremony = (v: unknown): v is Ceremony => (CEREMONIES as readonly unknown[]).includes(v);
/** what the fly-out says, every word DRAFT */
export const ITEMS: Record<Ceremony, { name: string; line: string; one: string; many: string }> = {
  syncups: { name: "SYNCUPS", line: "Each Field, every working day", one: "SyncUp", many: "SyncUps" },
  showcases: { name: "SHOWCASES", line: "What each cycle finished, shown by its daemons", one: "ShowCase", many: "ShowCases" },
  feedback: { name: "FEEDBACK LOOPS", line: "Every retro: LevelUp++, Fine-Tuning, both", one: "Feedback Loop", many: "Feedback Loops" },
  oneones: { name: "1:1s", line: "A report and its manager, every other week", one: "1:1", many: "1:1s" },
  parallax: { name: "PARALLAX", line: "Two Fields side by side, once a month", one: "Parallax", many: "Parallaxes" },
  adhoc: { name: "AD-HOC MEETINGS", line: "Called by someone, about one thing", one: "Ad-Hoc meeting", many: "Ad-Hoc meetings" },
};
/** a 1:1 carries what HR keeps (pay, reviews): an admin's alone (spec section 7) */
export const ADMIN_ONLY: readonly Ceremony[] = ["oneones"];

export type Row = { id: string; kind: Ceremony; cycle: string; long: string; dates: string; heading: "FORWARD" | "HORIZON" | "LATENT";
                    covers: string; when: string; href: string };

const FOLDER = /^(R(\d{1,3})C(\d{1,2})([FHL])) (Forward|Horizon|Latent)$/;
const HEADINGS = { F: "FORWARD", H: "HORIZON", L: "LATENT" } as const;
const PAGES: Partial<Record<Ceremony, string>> = { showcases: "demo.html", feedback: "retro.html" };
const COVERS_MOST = 140;

const read = <T>(file: string): T | null => { try { return JSON.parse(readFileSync(file, "utf8")) as T; } catch { return null; } };

/** "14 tickets: the pier, demos on the site, the hub sync", from a ShowCase's features, with no model */
export function covers(features: Pick<Feature, "name" | "tickets">[]): string {
  if (!features.length) return "";
  const n = new Set(features.flatMap((f) => f.tickets ?? [])).size, head = `${n} ticket${n === 1 ? "" : "s"}: `;
  let out = head;
  for (const [i, f] of features.entries()) {
    const next = `${i ? ", " : ""}${f.name}`;
    if ((out + next).length > COVERS_MOST) return `${out}${i ? ", " : ""}and ${features.length - i} more`;
    out += next;
  }
  return out;
}

export class Ceremonies {
  private readonly root: string;
  constructor(o: { root: string }) { this.root = o.root; }

  /** a kind's rows, newest first */
  rows(kind: Ceremony): Row[] {
    const page = PAGES[kind], frm = join(this.root, "FRM");
    if (!page || !existsSync(frm)) return [];
    const out: Row[] = [];
    for (const name of readdirSync(frm)) {
      const m = FOLDER.exec(name), dir = join(frm, name), file = join(dir, page);
      if (!m || !existsSync(file)) continue;
      const g = read<{ long?: string; dates?: string; end?: string }>(join(dir, "grooming.json")) ?? {};
      const features = kind === "showcases"
        ? readdirSync(dir).filter((f) => /^[TCEB]-\d{1,5}\.json$/.test(f)).sort().map((f) => read<Feature>(join(dir, f))).filter((f): f is Feature => !!f?.name)
        : [];
      out.push({
        id: `${kind}:${m[1]}`, kind, cycle: m[1],
        long: (g.long ?? `Revolution ${m[2]}, Cycle ${m[3]}`).replace(/\s*\((Forward|Horizon|Latent)\)$/, ""),
        dates: g.dates ?? "", heading: HEADINGS[m[4] as "F" | "H" | "L"], covers: covers(features),
        when: statSync(file).mtime.toISOString(),
        href: `/frm/FRM/${encodeURIComponent(name)}/${page}`,
      });
    }
    const order = (r: Row) => { const [, rev, cyc] = /^R(\d+)C(\d+)/.exec(r.cycle)!; return Number(rev) * 100 + Number(cyc); };
    return out.sort((a, b) => order(b) - order(a));
  }
}
