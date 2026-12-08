// E-9: PRAXIS between machines. The always-on replica runs on roverbyteseer (the user, 2026-11-22), mirroring Redmine
// (mirror.ts); EUDAIMONIA on the laptop keeps a replica of its own and pulls what it lacks, so the dashboard still shows
// the tickets when the laptop is away from home, as they stood at the last pull. The exchange is PRAXIS's own (have,
// then missing): this file only carries it over HTTP. The mirrored spaces have one writer, the mirror, so the laptop
// only takes theirs; E-10: a space made on the site is the site's own, and the laptop gives its changes back, so the
// always-on replica holds them too. It refuses anything in a mirrored space, or a new space under Redmine's prefixes.
import { timingSafeEqual, createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { px, type Have, type Peer, type Praxis, type PxEvent, type Reach, type Received } from "./praxis.ts";
import { MIRRORED } from "./redmine.ts";

/** what a replica answers another: what it has seen, and what the other lacks (never a space kept on one phone) */
export const SENT: readonly Reach[] = ["home", "shared", "public"];
const BATCH_MOST = 2000;

/** the answer to GET /px/have */
export const haveOf = (p: Praxis): Have => p.have();
/** the answer to POST /px/missing, { have, limit? } */
export function missingFor(p: Praxis, body: unknown): PxEvent[] {
  const b = (body ?? {}) as { have?: unknown; limit?: unknown };
  const have = b.have && typeof b.have === "object" ? (b.have as Have) : {};
  const limit = typeof b.limit === "number" && b.limit > 0 ? Math.min(b.limit, BATCH_MOST) : 500;
  return p.missing(have, { limit, reaches: SENT });
}

/** the answer to POST /px/receive, { events }: what the asker gives -- never an event in a space `mirrored` names, nor
 *  one making a space under Redmine's prefixes (T, C, E), which only the mirror writes */
export function receiveFrom(p: Praxis, body: unknown, mirrored: Set<string>): Received {
  const events = Array.isArray((body as { events?: unknown })?.events) ? (body as { events: PxEvent[] }).events.slice(0, BATCH_MOST) : [];
  const ours = (e: PxEvent) => {
    if (!e || typeof e !== "object" || mirrored.has(e.space)) return false;
    const v = e.value as { kind?: unknown; prefix?: unknown } | undefined;
    const theirs = (prefix: unknown) => MIRRORED.includes(String(prefix)) || prefix === "REDMINE" || prefix === "HISTORY";   // mirror.ts's shelves too
    if (e.op === "make" && e.item === e.space && v?.kind === "space" && theirs(v.prefix)) return false;
    if (e.op === "set" && e.item === e.space && e.field === "prefix" && theirs(e.value)) return false;
    return true;
  };
  const kept = events.filter(ours);
  const r = p.receive(kept);
  return { ...r, rejected: r.rejected + events.length - kept.length };
}

// E-53: what changes the always-on replica (/px/receive, /px/mirror) asks a key, one for each site that writes to it, in
// ~/.eudaimonia-replica.env (or $EUDAIMONIA_REPLICA_ENV; 0600, never in a repository). Reading is the network's, as it was.
//   PRAXIS_KEY=<the key this machine's site sends>
//   PRAXIS_KEY_<SITE>=<a key the replica on this machine takes>, one line for each site; none, and it takes no changes
export const replicaEnvFile = () => process.env.EUDAIMONIA_REPLICA_ENV || join(homedir(), ".eudaimonia-replica.env");
export function replicaEnv(text: string): { mine: string | null; taken: Map<string, string> } {
  let mine: string | null = null;
  const taken = new Map<string, string>();
  for (const line of text.split("\n")) {
    const m = /^\s*(?:export\s+)?PRAXIS_KEY(?:_([A-Z0-9_]+))?\s*=\s*(.*?)\s*$/.exec(line);
    const v = m?.[2].replace(/^(["'])(.*)\1$/, "$2");
    if (!m || !v || v.length < 20) continue;   // a key is a long random secret, or it is nothing
    if (m[1]) taken.set(m[1], v); else mine = v;
  }
  return { mine, taken };
}
/** read again each time it is asked, so a site is let in, or put out, with no restart */
export const readReplicaEnv = () => { const f = replicaEnvFile(); return replicaEnv(existsSync(f) ? readFileSync(f, "utf8") : ""); };
/** the site whose key a request carries (Authorization: Bearer ...), or null */
export function whoseKey(authorization: string | undefined, taken: Map<string, string>): string | null {
  const key = /^Bearer (\S+)$/.exec(authorization ?? "")?.[1];
  if (!key) return null;
  const hash = (s: string) => createHash("sha256").update(s).digest();
  let who: string | null = null;
  for (const [site, k] of taken) if (timingSafeEqual(hash(k), hash(key))) who = site;
  return who;
}
export const keyHeader = (key?: string | null): Record<string, string> => (key ? { Authorization: `Bearer ${key}` } : {});

/** another replica, over HTTP, as one side of an exchange */
export function remote(url: string, o: { fetch?: typeof fetch; timeout?: number; key?: string | null } = {}): Peer {
  const base = url.replace(/\/+$/, ""), f = o.fetch ?? fetch, timeout = o.timeout ?? 30_000;
  const call = async <T>(path: string, body?: unknown): Promise<T> => {
    const r = await f(base + path, body === undefined
      ? { method: "GET", signal: AbortSignal.timeout(timeout) }
      : { method: "POST", headers: { "Content-Type": "application/json", ...keyHeader(o.key) }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout) });
    if (!r.ok) throw new Error(`${base} answered ${r.status} to ${path}`);
    return (await r.json()) as T;
  };
  return {
    have: () => call<Have>("/px/have"),
    missing: (have, m) => call<PxEvent[]>("/px/missing", { have, limit: m?.limit }),
    receive: (events) => call<Received>("/px/receive", { events }),
  };
}

/** what `local` lacks of the replica at `url`, taken: how many events, and how many wait for the clock (AHEAD) */
export async function pull(local: Praxis, url: string, o: { fetch?: typeof fetch } = {}) {
  return px.push(remote(url, o), px.local(local), { batch: 1000, reaches: SENT, blobs: false });
}

/** E-10: what the replica at `url` lacks of these spaces of the site's own, given to it */
export async function give(local: Praxis, url: string, spaces: string[], o: { fetch?: typeof fetch; key?: string | null } = {}) {
  if (!spaces.length) return { sent: 0, ahead: 0 };
  // E-80: long words make a batch more than the replica takes at once, so it is sent in smaller ones (it may hang up before it says so)
  for (const batch of [500, 50, 5]) {
    try { return await px.push(px.local(local), remote(url, o), { batch, reaches: SENT, blobs: false, spaces }); }
    catch (e) { if (batch === 5 || !/ answered 413 |fetch failed/.test((e as Error).message)) throw e; }
  }
  throw new Error("unreachable");
}
