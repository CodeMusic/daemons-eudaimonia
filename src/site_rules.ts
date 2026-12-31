// E-39: which real sites an automation's browser steps may touch (the user, 2026-11-30, by multiple choice). Each
// tenancy lists the sites its agents may use, and a level inherits its parents' list; reading and gathering there run
// freely; a submit, post or purchase waits for the user. Our own sites -- this house's names under daemons.codemusic.ca,
// the tailnet, the house's machines, this machine -- are read freely without being listed; writing runs freely only on a
// test site the runner is given (a host, or host:port), because PRAXIS, n8n's webhooks and Hermes live on our own hosts
// too and act on the world. Any other write waits for the user. A site on no list is not reached at all.
//
// A page not ours may not fetch from our own machines, not even to read: a picture, script or frame on someone else's
// page cannot reach PRAXIS, n8n or Hermes; only the runner's own navigation, or a page of ours, may.
//
// The runner (E-190) asks step() before each step and request() for every request the page makes, so a click that
// turns out to send a form is caught at the wire as well as by its words. Nothing here opens a browser.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { BlockList, isIP } from "node:net";
import { Refused } from "./accounts.ts";
import { tailnetIp } from "./sandbox.ts";

/** this house's public names: every name under it is ours (site/status/sites.json lists them) */
export const OWN_DOMAIN = "daemons.codemusic.ca";
const TAILNET_NAME = /^([a-z0-9-]+\.)*[a-z0-9-]+\.ts\.net$/;
/** the house's machines, called by their plain tailnet names; any other dotless name is no one's */
export const HOUSE_MACHINES: readonly string[] = ["roverbyteseer", "m2cbook", "im1ac", "daemons-hearth"];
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

/** the port a URL names, its scheme's own when it names none; 0 for no http(s) URL */
export function portOf(url: string): number {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return 0;
    return Number(u.port) || (u.protocol === "https:" ? 443 : 80);
  } catch { return 0; }
}

/** what the runner counts as ours: the house's machines by name, and the test sites where a write runs freely */
export type Own = { machines: readonly string[]; tests: readonly string[] };
export const OWN: Own = { machines: HOUSE_MACHINES, tests: [] };

/** is this host one of ours: under daemons.codemusic.ca, on the tailnet (by address or *.ts.net), one of the house's
 *  machines by name (roverbyteseer, where PRAXIS answers), or this machine */
export function ownHost(host: string, machines: readonly string[] = HOUSE_MACHINES): boolean {
  const h = host.toLowerCase();
  if (h === OWN_DOMAIN || h.endsWith(`.${OWN_DOMAIN}`)) return true;
  if (h === "localhost" || h === "127.0.0.1" || h === "::1" || h.endsWith(".localhost")) return true;
  return tailnetIp(h) || TAILNET_NAME.test(h) || machines.some((m) => m.toLowerCase() === h);
}

/** loopback, private, link-local and unspecified addresses, and their ::ffff: forms: this machine and the house's LAN
 *  however they are written (0.0.0.0, 127.0.0.2, [::ffff:127.0.0.1], 10.0.0.143) */
const PRIVATE = new BlockList();
for (const [a, n] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16]] as const) PRIVATE.addSubnet(a, n, "ipv4");
for (const [a, n] of [["::", 128], ["::1", 128], ["::", 96], ["fc00::", 7], ["fe80::", 10]] as const) PRIVATE.addSubnet(a, n, "ipv6");

/** is this host an address on this machine or the house's LAN? Such an address is guarded as ours from a page not ours,
 *  but is not a site of ours: the runner does not go there unlisted. A name that resolves to one (localtest.me,
 *  127.0.0.1.nip.io, DNS rebinding) is not caught here: the runner checks the address it connects to (E-190). */
export function privateAddr(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase(), v = isIP(h);
  return v !== 0 && PRIVATE.check(h, v === 4 ? "ipv4" : "ipv6");
}

/** is this URL on a test site: one of ours named in tests, as a host (any port) or host:port */
export function testSite(url: string, own: Own = OWN): boolean {
  const host = hostOf(url), port = portOf(url);
  if (!host || !ownHost(host, own.machines)) return false;
  return own.tests.some((t) => {
    const e = String(t).trim().toLowerCase();
    const m = e.match(/^\[([^\]]+)\](?::(\d+))?$/) ?? e.match(/^([^:]+)(?::(\d+))?$/) ?? [e, e];
    return m[1] === host && (!m[2] || Number(m[2]) === port);
  });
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

/** may this step run now: refused off the list and off our own sites, run for a read or on a test site, asked of the
 *  user for any other write */
export function step(st: Step, sites: readonly string[], page?: string, own: Own = OWN): Verdict {
  const url = st.url ?? page ?? "";
  const host = hostOf(url);
  if (!host) return { go: "refuse", why: `${url || "No page"} is not a web address.` };
  if (!ownHost(host, own.machines) && !listed(host, sites)) return { go: "refuse", why: `${host} is not on this tenancy's list of sites.` };
  const k = kindOf(st);
  if (k === "read" || testSite(url, own)) return { go: "run" };
  const what = k === "purchase" ? "a purchase" : k === "post" ? "a post" : "a form sent";
  return { go: "ask", write: k, why: `${st.label ? `"${st.label}" on ` : ""}${host} would be ${what}, so it waits for you.` };
}

/** what the runner does with one request the page makes: a page itself (a navigation) only on a listed or own site;
 *  anything else it fetches to be read (scripts, pictures) from wherever but our own machines; and nothing sent anywhere
 *  but a test site unless the step that sends it was approved, and then only to a listed or own site. Our own machines
 *  are reached only by a navigation the runner itself started (runner: the step's goto, or a link the step follows) or
 *  from a page of ours (page: the URL of the page making it): a frame, a script setting location, a picture or a fetch
 *  on someone else's page may not reach them, not even to read, since a GET webhook acts on the world; nor any
 *  loopback or private address, by whatever spelling.
 *
 *  A read goes anywhere else, so a page's own script can carry what a step filled in to a site on no list, in a query
 *  string, without asking: until E-190 settles it, an automation must not fill in anything personal. */
export function request(r: { method: string; url: string; navigation: boolean; page?: string; runner?: boolean }, sites: readonly string[], approved = false, own: Own = OWN): "continue" | "abort" {
  const host = hostOf(r.url);
  if (!host) return /^(data|blob):/i.test(r.url) ? "continue" : "abort";
  const mine = ownHost(host, own.machines);
  const ok = mine || listed(host, sites);
  const reads = /^(GET|HEAD|OPTIONS)$/i.test(r.method);
  if (r.navigation && !ok) return "abort";
  if ((mine || privateAddr(host)) && !(r.navigation && r.runner)) {
    const from = hostOf(r.page ?? "");
    if (!from || !ownHost(from, own.machines)) return "abort";
  }
  if (reads) return "continue";
  return testSite(r.url, own) || (approved && ok) ? "continue" : "abort";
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
