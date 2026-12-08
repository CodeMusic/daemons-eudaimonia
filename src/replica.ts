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

const POSING = new Error("a space would pass for a mirrored one");
/** the answer to POST /px/receive, { events }: what the asker gives -- never what changes a space `mirrored` names, or
 *  anything in one, nor what makes a space under Redmine's prefixes (T, C, E, B), which only the mirror writes. An event
 *  says which space it is in, but PRAXIS folds it by its item, so it is the item's own space that is asked. */
export function receiveFrom(p: Praxis, body: unknown, mirrored: Set<string>): Received {
  const events = Array.isArray((body as { events?: unknown })?.events) ? (body as { events: PxEvent[] }).events.slice(0, BATCH_MOST) : [];
  const theirs = (id: unknown) => {
    if (typeof id !== "string") return false;
    const it = p.item(id);
    return mirrored.has(id) || (!!it && (mirrored.has(it.space) || mirrored.has(it.home)));
  };
  let links: Set<string> | null = null;   // every link of theirs: only an unlink asks, and it may name any item
  const linked = (id: unknown) => (links ??= new Set([...mirrored].flatMap((s) => p.items(s, { archived: false })).flatMap((i) => p.log(i.id))
    .flatMap((e) => (e.op === "link" ? [e.id] : [])))).has(String(id));
  const ours = (e: PxEvent) => {
    if (!e || typeof e !== "object" || mirrored.has(e.space) || theirs(e.item)) return false;
    const v = (e.value && typeof e.value === "object" ? e.value : {}) as Record<string, unknown>;
    if (e.op === "unlink") return !linked(v.link);
    if (e.op === "propose" && v.op === "unlink") return !linked((v.value as { link?: unknown } | null)?.link);
    if (e.op === "accept" || e.op === "decline") { const q = typeof v.proposal === "string" ? p.proposal(v.proposal) : null; return !q || !(theirs(q.item) || mirrored.has(q.space)); }
    return true;
  };
  // a prefix, or a join, can be said in more ways than can be listed, so it is what they come to that is asked: one space
  // that now passes for theirs, or that changes theirs, and none of it is taken
  const reserved = (x: unknown) => MIRRORED.includes(String(x)) || x === "REDMINE";   // mirror.ts's shelf too
  const posing = () => new Set(p.spaces().filter((s) => !mirrored.has(s.id) && (reserved(s.prefix) || mirrored.has(s.home)
    || Object.values(s.form?.kinds ?? {}).some((k) => reserved(k.prefix)))).map((s) => s.id));
  const real = () => JSON.stringify([...mirrored].map((id) => [p.space(id), p.items(id, { archived: false }).map((i) => [i, p.links(i.id), p.notes(i.id)])]));
  // one of a newer format would be kept unread, and folded unasked by a later build: the replica is upgraded before its sites
  if (events.some((e) => e && typeof e === "object" && px.formatOf(e as never) > px.FORMAT)) throw new Error("a newer format than this replica reads");
  const kept = events.filter(ours);
  if (!kept.length) return { applied: 0, known: 0, rejected: events.length, newer: 0, ahead: 0 };
  const was = posing(), stood = real();
  let r: Received | null = null;
  try {
    p.transaction(() => {
      r = p.receive(kept);
      if (real() !== stood || [...posing()].some((id) => !was.has(id))) throw POSING;
    });
  } catch (e) { if (e !== POSING) throw e; return { applied: 0, known: 0, rejected: events.length, newer: 0, ahead: 0 }; }
  return { ...r!, rejected: r!.rejected + events.length - kept.length };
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
