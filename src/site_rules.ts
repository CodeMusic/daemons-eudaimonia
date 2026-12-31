// E-39: which real sites an automation's browser steps may touch (the user, 2026-11-30, by multiple choice). Each
// tenancy lists the sites its agents may use, and a level inherits its parents' list; reading and gathering there run
// freely; a submit, post or purchase waits for the user. Our own sites -- this house's names under daemons.codemusic.ca,
// the tailnet, this machine -- are free to test, writing included. A site on no list is not reached at all.
//
// The runner (E-190) asks step() before each step and request() for every request the page makes, so a click that
// turns out to send a form is caught at the wire as well as by its words. Nothing here opens a browser.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { Refused } from "./accounts.ts";
import { tailnetIp } from "./sandbox.ts";

/** this house's public names: every name under it is ours (site/status/sites.json lists them) */
export const OWN_DOMAIN = "daemons.codemusic.ca";
const TAILNET_NAME = /^([a-z0-9-]+\.)*[a-z0-9-]+\.ts\.net$/;
const BARE_NAME = /^[a-z0-9-]{1,63}$/;
const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
export const SITES_MOST = 100;

/** a site as a list keeps it: its host name, lower case, without scheme, port, path or "www."; null if it is no site */
export function siteOf(s: string): string | null {
  let h = String(s ?? "").trim().toLowerCase();
  if (!h) return null;
  h = h.replace(/^[a-z][a-z0-9+.-]*:\/\//, "").replace(/^\*\./, "").split(/[/?#]/)[0].replace(/:\d+$/, "").replace(/\.$/, "");
  if (h.includes("@")) return null;
  h = h.replace(/^www\./, "");
  return HOST.test(h) ? h : null;
}

/** the host a URL names, lower case; null for no http(s) URL */
export function hostOf(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
  } catch { return null; }
}

/** is this host one of ours: under daemons.codemusic.ca, on the tailnet (by address, *.ts.net or a plain machine name such
 *  as roverbyteseer, where PRAXIS answers), or this machine */
export function ownHost(host: string): boolean {
  const h = host.toLowerCase();
  if (h === OWN_DOMAIN || h.endsWith(`.${OWN_DOMAIN}`)) return true;
  if (h === "localhost" || h === "127.0.0.1" || h === "::1" || h.endsWith(".localhost")) return true;
  return tailnetIp(h) || TAILNET_NAME.test(h) || BARE_NAME.test(h);
}

/** is this host on the list: a listed site, or a name under one (example.com takes shop.example.com) */
export function listed(host: string, sites: readonly string[]): boolean {
  const h = host.toLowerCase().replace(/^www\./, "");
  return sites.some((s) => h === s || h.endsWith(`.${s}`));
}

// ---- a step: reading, or a write that waits --------------------------------------------------------------------------

/** a browser step as an automation holds it */
export type Step = {
  do: "goto" | "read" | "screenshot" | "scroll" | "hover" | "wait" | "click" | "fill" | "select" | "check" | "press" | "submit" | "upload";
  /** where it goes (goto), or the page it acts on */
  url?: string;
  /** what it acts on, as the page shows it: a button's or link's words */
  label?: string;
  /** a click that follows a link (an <a href>) rather than pressing a button */
  link?: boolean;
  /** a key pressed (press) */
  key?: string;
};
export type Write = "submit" | "post" | "purchase";

const READS = new Set(["goto", "read", "screenshot", "scroll", "hover", "wait", "fill", "select", "check"]);
const PURCHASE = /\b(buy|purchase|checkout|check out|pay|order|donate|subscribe|add to (cart|bag|basket)|place order|book now|reserve)\b/i;
const POST = /\b(post|publish|send|share|reply|comment|tweet|upload|delete|remove|sign up|register|confirm|save|submit|apply|vote|follow|like)\b/i;

/** what a step does to the world: nothing (read), or a write of some kind. A button pressed counts as a submit unless
 *  its words say more; only a link followed, whose words name no write, counts as reading. */
export function kindOf(st: Step): "read" | Write {
  const label = st.label ?? "";
  if (st.do === "upload") return "post";
  if (READS.has(st.do)) return "read";
  if (PURCHASE.test(label)) return "purchase";
  if (st.do === "click" && st.link && !POST.test(label)) return "read";
  if (st.do === "press" && st.key && !/^(enter|return|numpadenter)$/i.test(st.key)) return "read";
  return POST.test(label) ? "post" : "submit";
}

export type Verdict =
  | { go: "run" }
  | { go: "ask"; write: Write; why: string }
  | { go: "refuse"; why: string };

/** may this step run now: refused off the list, asked of the user for a write on a listed site, run otherwise */
export function step(st: Step, sites: readonly string[], page?: string): Verdict {
  const url = st.url ?? page ?? "";
  const host = hostOf(url);
  if (!host) return { go: "refuse", why: `${url || "No page"} is not a web address.` };
  if (ownHost(host)) return { go: "run" };
  if (!listed(host, sites)) return { go: "refuse", why: `${host} is not on this tenancy's list of sites.` };
  const k = kindOf(st);
  if (k === "read") return { go: "run" };
  const what = k === "purchase" ? "a purchase" : k === "post" ? "a post" : "a form sent";
  return { go: "ask", write: k, why: `${st.label ? `"${st.label}" on ` : ""}${host} would be ${what}, so it waits for you.` };
}

/** what the runner does with one request the page makes: a page itself (a navigation) only on a listed or own site;
 *  anything else it fetches to be read (scripts, pictures) from wherever; and nothing sent to a site not ours unless
 *  the step that sends it was approved. */
export function request(r: { method: string; url: string; navigation: boolean }, sites: readonly string[], approved = false): "continue" | "abort" {
  const host = hostOf(r.url);
  if (!host) return /^(data|blob):/i.test(r.url) ? "continue" : "abort";
  const mine = ownHost(host), ok = mine || listed(host, sites);
  const reads = /^(GET|HEAD|OPTIONS)$/i.test(r.method);
  if (r.navigation && !ok) return "abort";
  if (reads) return "continue";
  return mine || (approved && ok) ? "continue" : "abort";
}

// ---- the lists, one a tenancy level, carried down --------------------------------------------------------------------

/** each tenancy level's own list of sites, kept in a file beside the accounts */
export class SiteLists {
  private readonly file: string | null;
  private own: Record<string, string[]>;
  constructor(file: string | null = null) {
    this.file = file;
    this.own = file && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  }

  /** a level's own list */
  ownOf(level: string): string[] { return [...(this.own[level] ?? [])]; }

  /** the list a level's agents use: its own and every level above it (chain: the level, then its parents, nearest first) */
  of(chain: readonly string[]): string[] {
    const out = new Set<string>();
    for (const id of chain) for (const s of this.own[id] ?? []) out.add(s);
    return [...out].sort();
  }

  /** set a level's own list; each entry made a site, or the whole list refused */
  set(level: string, sites: unknown): string[] {
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(level)) throw new Refused("No such level.");
    if (!Array.isArray(sites)) throw new Refused("A list of sites, please.");
    if (sites.length > SITES_MOST) throw new Refused(`At most ${SITES_MOST} sites a level.`);
    const out = new Set<string>();
    for (const s of sites) {
      const site = siteOf(String(s));
      if (!site) throw new Refused(`${String(s).slice(0, 80)} is not a site.`);
      out.add(site);
    }
    if (out.size) this.own[level] = [...out].sort(); else delete this.own[level];
    if (this.file) {
      writeFileSync(`${this.file}.tmp`, JSON.stringify(this.own, null, 2));
      renameSync(`${this.file}.tmp`, this.file);
    }
    return this.ownOf(level);
  }
}
