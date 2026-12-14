// THE d-SUITE, stage 5 (DAEMONS plan 2026-12-14-d-suite.md; spec section 3): every daemon an address in the house,
// <its name>@daemons.codemusic.ca, by its daemon's name; aliases lane-<lane>@ for a lane, a Field's (to its Resolution
// Conductor), and a role at an employer (the-board@, CALLOW SCHOOL's head). A member may have one, given by an admin.
// The directory is made by code from the record (who a lane's daemon is, who conducts a Field, who heads the school),
// never by a model, and it is kept nowhere but the members' own (a file beside the accounts).
//
// NOTHING LEAVES THE HOUSE (5.4): an address outside the house's domain is refused in a To line until stage 8, and even
// then is only ever a draft. D-MAIL itself lives in Fields' own server: `refuseOutside` is the rule it takes. Every word
// DRAFT.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { Refused } from "./accounts.ts";

export const DOMAIN = "daemons.codemusic.ca";
export type AddressKind = "daemon" | "lane" | "field" | "role" | "member";
/** one address: whom it reaches (an actor: "agent:game", "person:rowan"), and what kind of address it is */
export type Address = { address: string; to: string; kind: AddressKind; about: string };

/** a name made fit for the part before the @: lower case, letters, digits and dashes, at most 40 */
export const localOf = (name: string): string =>
  name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

/** what the directory is made from: the lanes and their daemons, the Fields and who conducts each, the school's head, members */
export type DirectoryIn = {
  lanes: readonly { lane: string; daemon: string | null }[];
  fields: readonly { name: string; conductor: string | null }[];
  /** the lane or "daemon:<id>" at the head of CALLOW SCHOOL, or null */
  schoolHead?: string | null;
  /** a person's name -> the part before the @ an admin gave them */
  members?: Readonly<Record<string, string>>;
};

const RESERVED = new Set(["postmaster", "abuse", "admin", "root", "hostmaster", "webmaster", "noreply", "no-reply", "security"]);

/** the house's directory, every address once: a daemon's own first, then its lane's, the Fields', the roles, the members' */
export function directory(d: DirectoryIn): Address[] {
  const out: Address[] = [], taken = new Set(RESERVED);
  const add = (local: string, to: string, kind: AddressKind, about: string) => {
    if (!local || taken.has(local)) return false;
    taken.add(local);
    out.push({ address: `${local}@${DOMAIN}`, to, kind, about });
    return true;
  };
  // a daemon's own, by its name; two daemons of one name are told apart by their lanes
  const names = new Map<string, number>();
  for (const l of d.lanes) if (l.daemon) names.set(localOf(l.daemon), (names.get(localOf(l.daemon)) ?? 0) + 1);
  for (const l of d.lanes) {
    if (!l.daemon) continue;
    const own = localOf(l.daemon);
    if (!add(names.get(own)! > 1 ? `${own}-${l.lane}` : own, `agent:${l.lane}`, "daemon", `the ${l.lane} lane's daemon`)) add(`${own}-${l.lane}`, `agent:${l.lane}`, "daemon", `the ${l.lane} lane's daemon`);
  }
  for (const l of d.lanes) add(`lane-${l.lane}`, `agent:${l.lane}`, "lane", `the ${l.lane} lane`);
  for (const f of d.fields) if (f.conductor) add(localOf(f.name), `agent:${f.conductor}`, "field", `${f.name}, to its Resolution Conductor`);
  if (d.schoolHead) add("the-board", d.schoolHead.startsWith("daemon:") ? d.schoolHead : `agent:${d.schoolHead}`, "role", "CALLOW SCHOOL's head");
  for (const [name, local] of Object.entries(d.members ?? {}).sort(([a], [b]) => a.localeCompare(b))) add(localOf(local), `person:${name}`, "member", "a member of the house");
  return out;
}

/** the address an actor is known by: its own (a daemon's or a member's), or null */
export const addressOf = (dir: readonly Address[], actor: string): string | null =>
  dir.find((a) => a.to === actor && (a.kind === "daemon" || a.kind === "member"))?.address ?? null;

/** whom an address reaches, or null: case and spaces do not matter */
export function resolve(dir: readonly Address[], address: string): Address | null {
  const a = address.trim().toLowerCase();
  return dir.find((x) => x.address === a) ?? null;
}

/** is it the house's own? */
export const isInside = (address: string) => {
  const m = /^[^@\s]+@([^@\s]+)$/.exec(address.trim().toLowerCase());
  return !!m && m[1] === DOMAIN;
};

/** 5.4: why a To line cannot be sent, or null. Nothing leaves the house until stage 8; an unknown house address is refused too. */
export function refuseOutside(dir: readonly Address[], to: readonly string[]): string | null {
  const out = to.filter((t) => !isInside(t));
  if (out.length) return `Nothing leaves the house yet: ${out.join(", ")} is outside ${DOMAIN}.`;
  const unknown = to.filter((t) => !resolve(dir, t));
  return unknown.length ? `No one here has ${unknown.join(", ")}.` : null;
}

/** the members' addresses an admin has given, kept in a file beside the accounts */
export class MemberAddresses {
  private readonly file: string | null;
  private said: Record<string, string> = {};
  constructor(file: string | null = null) {
    this.file = file;
    if (file && existsSync(file)) { try { this.said = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>; } catch { this.said = {}; } }
  }
  view(): Readonly<Record<string, string>> { return { ...this.said }; }
  /** give a member an address (or take it back with an empty one); the directory decides whether it is free */
  give(person: string, local: unknown, dir: readonly Address[]) {
    if (!/^[a-z0-9][a-z0-9._-]{1,31}$/i.test(person)) throw new Refused("No such member.");
    const l = localOf(typeof local === "string" ? local : "");
    if (!l) { delete this.said[person]; this.keep(); return null; }
    if (RESERVED.has(l)) throw new Refused(`${l}@ is kept for the house.`);
    const had = resolve(dir, `${l}@${DOMAIN}`);
    if (had && had.to !== `person:${person}`) throw new Refused(`${l}@${DOMAIN} is taken.`);
    this.said[person] = l;
    this.keep();
    return `${l}@${DOMAIN}`;
  }
  private keep() {
    if (!this.file) return;
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.said, null, 2));
    renameSync(`${this.file}.tmp`, this.file);
  }
}
