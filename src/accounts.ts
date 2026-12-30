// C-436: EUDAIMONIA's accounts -- the admin first, then people and AI agents, each one a daemon (the user, 2026-11-20).
//
//   * The first sign-in is admin / admin, and it is changed at once: until it is, that password is taken only from home
//     (reach.ts), and the session it opens can do nothing but change it.
//   * The admin makes the rest. A PERSON signs in with a name and a password (the admin's is a one-time one, changed at
//     the first sign-in); an AGENT -- a lane, a model at work -- never has a password: it carries a key, shown once.
//     The two are kept apart, as the companion keeps its mind and its machine apart (C-387): a person is never given a
//     key, an agent never a password, and the admin's lists show them as two.
//   * Anyone may REGISTER (E-78, the user 2026-12-07): a name and their own password, kept apart from the accounts and good
//     for nothing until an admin approves it and picks its LEVEL -- admin, contributor (an ordinary person) or observer,
//     who changes nothing (server.ts) -- or refuses it. A name that is taken is answered as any other is.
//   * Every account picks a daemon as its avatar (avatars.ts): its sprite is the account's picture, and later its lane's
//     group on the dashboard (C-411).
//   * The admin sets THE EASTER EGG's password (C-437), kept here hashed like every other; its door gives a browser a
//     pass, kept as a hash too, to play the release's own ROM (egg.ts). Its answer is taken in any case (E-7, the user
//     2026-11-21: "any case"), so it is folded to small letters before it is hashed or checked. Until the admin sets
//     one, DAEMONS' private note on it is its source: a new value there replaces the old at the next start.
//   * A lane's daemon on THE DASHBOARD (E-1) is its agent account's avatar: an agent named for the lane.
//   * ONE DAEMON, ONE CHARACTER (E-36): no two agents hold one daemon, a registered daemon counting as an agent. Every way
//     an agent is given one is refused here when another holds it. A person's face is anyone's.
//
// Passwords are kept as scrypt hashes, sessions and keys as SHA-256 hashes of 32 random bytes: nothing here can be read
// back. The file is data/eudaimonia/accounts.json, written whole through a temporary file and renamed (mode 0600).
import type { Aliases } from "./alias.ts";
import { APP_TOKEN, isApp } from "./apps.ts";
import { createHash, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { LANES } from "./redmine.ts";

/** E-80: a DAEMON registered itself and an admin let it in: it carries a key as an agent does, but has a level and is never a
 *  lane nor the house's. A kind of its own, so that a build from before it opens nothing for one. */
export type Kind = "person" | "agent" | "daemon";
/** E-36: the kinds that hold a daemon of their own; a person's is only a face */
const holdsOne = (k: Kind) => k === "agent" || k === "daemon";
type Hashed = { salt: string; hash: string; n: number };
export type Account = {
  id: string; name: string; kind: Kind; admin: boolean; avatar: number | null;
  host?: boolean;             // E-66: a HOST, who may start a session at /play and is a visitor everywhere else (server.ts)
  observer?: boolean;         // E-78: an OBSERVER, who looks and changes nothing (server.ts)
  guest?: boolean;            // E-127: GUEST ACCESS's one shared sign-in (guest.ts)
  alias?: string;             // E-128: a person's second name: it signs in too, and is the one shown (alias.ts)
  first?: string; last?: string;   // E-144: a person's own names, said to them and to the admins alone
  picture?: string;           // E-145: the character that is their face (characters.ts); with none, their daemon
  player?: Player;            // E-8: a person's player in WAITING ON YOU, where no game of theirs is known
  password?: Hashed;          // a person's
  firstPassword?: boolean;    // admin / admin, not yet changed: taken from home only
  mustChange?: boolean;       // a password someone else chose: changed at the next sign-in
  key?: { hash: string; shown: string };   // an agent's: the hash, and its first characters to tell keys apart
  disabled?: boolean; made: string; madeBy: string | null; seen?: string;
};
type Session = { hash: string; account: string; until: string; limited: boolean; app?: string; relay?: string };   // app: an app's token (apps.ts), never a cookie; relay: the app token (its hash) a relay cookie stands in for
type Data = { accounts: Account[]; sessions: Session[];
              egg?: Hashed & { changed: string; by: string | null; seeded?: string; folded?: boolean };
              passes?: { hash: string; until: string }[];
              waiting?: Waiting[] };
type Waiting = { id: string; name: string; password?: Hashed; key?: Account["key"]; avatar?: number | null; at: string };   // E-78: registered, not yet an account

export const SESSION_MS = 30 * 24 * 60 * 60 * 1000, LIMITED_MS = 15 * 60 * 1000, EGG_PASS_MS = 30 * 24 * 60 * 60 * 1000;
export const EGG_LEAST = 6;
export const NAME = /^[a-z0-9][a-z0-9._-]{1,31}$/;
export const PASSWORD_LEAST = 10, GUEST_LEAST = 5;
/** E-78: a person's level. HOST (E-66) is the admin's to give to someone who has an account. */
export const LEVELS = ["admin", "contributor", "observer", "host"] as const, APPROVED_AS = ["admin", "contributor", "observer"] as const;
export type Level = (typeof LEVELS)[number] | "guest";   // a guest's is never given: SETTINGS makes the one there is
export const levelOf = (a: Account): Level | null => (a.kind === "agent" ? null : a.guest ? "guest" : a.admin ? "admin" : a.host ? "host" : a.observer ? "observer" : "contributor");
const WORK_MOST = 8, SESSIONS_MOST = 20, GUESTS_MOST = 500, GUEST_MS = 24 * 60 * 60 * 1000;
const RELAY_MS = 60 * 60_000, RELAY_SLACK_MS = 5 * 60_000;   // stage 6.2: a COMMS relay cookie lives an hour, renewed with five minutes to spare
export const WAITING_MOST = 20, WAITING_MS = 30 * 24 * 60 * 60 * 1000;
// names nobody registers: the lanes', which are their daemons', and those that would read as the house's own
const OURS = new Set(["admin", "guest", "user", "you", "rover", "eudaimonia", "fields", "navigator", "claude", "system"]);
const kept = (name: string) => OURS.has(name) || (LANES as readonly string[]).includes(name);   // asked late: redmine.ts imports this file

export class Refused extends Error {
  readonly status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

/** The egg's answer, in any case: Example, EXAMPLE and example are one. */
export const fold = (pw: string) => String(pw || "").normalize("NFKC").toLowerCase();
const sha = (s: string) => createHash("sha256").update(s).digest("base64url");
const token = (prefix = "") => prefix + randomBytes(32).toString("base64url");
const scrypt = (pw: string, salt: Buffer, n: number) =>
  new Promise<Buffer>((res, rej) => scryptCb(pw.normalize("NFKC"), salt, 32, { N: n, r: 8, p: 1, maxmem: 256 * n * 8 + 1024 * 1024 },
    (e, k) => (e ? rej(e) : res(k))));

/** What an account shows to the page: never a hash. */
/** E-8: the game's two players, the monkey in the hat, told apart by the tail */
export const PLAYERS = ["REASON", "INSTINCT"] as const;
export type Player = (typeof PLAYERS)[number];
export const isPlayer = (v: unknown): v is Player => typeof v === "string" && (PLAYERS as readonly string[]).includes(v);

/** E-145: the picture of the character they chose for a face, or null: then it is their daemon */
export const faceOf = (a: Account) => (a.picture ? `/face/${a.picture}.png` : null);

export function shown(a: Account) {
  return { id: a.id, name: a.name, alias: a.alias ?? null, kind: a.kind, admin: a.admin, avatar: a.avatar, picture: faceOf(a), player: a.player ?? null, mustChange: !!(a.mustChange || a.firstPassword), host: !!a.host, level: levelOf(a),
           first: !!a.firstPassword,
           key: a.key?.shown ?? null, disabled: !!a.disabled, made: a.made, seen: a.seen ?? null };
}

/** E-128: an account as its own person, and their apps, see it: called by its alias, `login` its own name */
export const shownToSelf = (a: Account) => ({ ...shown(a), name: calledOf(a), login: a.name, names: namesOf(a) });
/** E-144: first and last, for the person themself and for ACCOUNTS */
export const namesOf = (a: Account) => ({ first: a.first ?? "", last: a.last ?? "" });
export const calledOf = (a: Account) => a.alias ?? a.name;

export class Accounts {
  private data: Data;
  private readonly file: string | null;
  private readonly cost: number;
  private readonly now: () => number;
  private readonly relays = new Map<string, { cookie: string; until: number }>();   // stage 6.2: COMMS token hash -> its relay cookie, never saved
  /** `file` null keeps them in memory (the tests); `cost` is scrypt's N. */
  constructor(file: string | null, cost = 1 << 15, now = () => Date.now()) {
    this.file = file; this.cost = cost; this.now = now;
    let data: Data | null = null;
    if (file) {
      try { data = JSON.parse(readFileSync(file, "utf8")); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
    }
    this.data = data ?? { accounts: [], sessions: [] };
  }

  /** The first run: no account yet, so admin / admin, to be changed at once. */
  async open(): Promise<boolean> {
    if (this.data.accounts.length) return false;
    this.data.accounts.push({ id: randomUUID(), name: "admin", kind: "person", admin: true, avatar: null,
                              password: await this.hash("admin"), firstPassword: true, made: this.iso(), madeBy: null });
    this.save();
    return true;
  }

  list() { return this.data.accounts.map((a) => ({ ...shown(a), names: namesOf(a) })); }
  /** THE DASHBOARD's lanes (E-1): each agent account that is open, by its name, with its daemon. Nothing else of it. */
  agents(): Map<string, number | null> {
    return new Map(this.data.accounts.filter((a) => a.kind === "agent" && !a.disabled).map((a) => [a.name, a.avatar]));
  }
  get(id: string) { return this.data.accounts.find((a) => a.id === id) ?? null; }
  /** by its name or its alias (E-128): no two accounts share either */
  byName(name: string) { const n = name.trim().toLowerCase(); return this.data.accounts.find((a) => a.name === n || a.alias === n) ?? null; }
  aliases(): Aliases {
    const has = this.data.accounts.filter((a) => a.alias);
    return { shown: new Map(has.map((a) => [a.name, a.alias!])), real: new Map(has.map((a) => [a.alias!, a.name])) };
  }

  /** A person's sign-in. `home` is whether the request came from home with no proxy between (reach.ts). */
  async signIn(name: string, password: string, home: boolean) {
    return this.working(home, () => this.signInNow(name, password, home));
  }
  private async signInNow(name: string, password: string, home: boolean) {
    const a = this.byName(String(name || ""));
    // the same work whether or not the name exists, so the time taken does not tell
    const w = a ? null : this.waitingBy(String(name || ""));
    const ok = a?.password ? await this.check(password, a.password) : w?.password ? await this.check(password, w.password) : (await this.hash(String(password || "")), false);
    if (w && ok) throw new Refused("An admin hasn't approved this account yet.", 403);   // said only to whoever registered it
    if (!a || !ok || a.kind !== "person" || a.disabled) throw new Refused("That name and password don't match.", 401);
    if (a.firstPassword && !home)
      throw new Refused("The first password works only from home or the tailnet, until it is changed.", 403);
    const limited = !!(a.firstPassword || a.mustChange);
    return { session: this.session(a, limited), account: shown(a) };
  }

  /** the daemon apps, stage 1 (apps.ts): a person signs in from an app, and the app is given a token for its own part of the
   *  site. A password that must be changed first is changed on the site: an app's token is never a limited one. */
  async signInApp(name: string, password: string, app: string, home: boolean) {
    if (!isApp(app)) throw new Refused("No such app.", 404);
    const r = await this.signIn(name, password, home);
    const a = this.byName(String(name || ""))!;
    this.data.sessions = this.data.sessions.filter((s) => s.hash !== sha(r.session));   // the site's own session is not the app's
    if (a.guest) { this.save(); throw new Refused("A guest looks round the site, not the apps.", 403); }
    if (r.account.mustChange || a.firstPassword) { this.save(); throw new Refused("Change this account's password on the site first.", 403); }
    const t = token(APP_TOKEN), own = this.data.sessions.filter((s) => s.account === a.id && s.app === app);
    const old = new Set(own.slice(0, Math.max(0, own.length + 1 - SESSIONS_MOST)));
    this.data.sessions = this.data.sessions.filter((s) => !old.has(s));
    this.data.sessions.push({ hash: sha(t), account: a.id, limited: false, app, until: new Date(this.now() + SESSION_MS).toISOString() });
    this.save();
    return { token: t, account: r.account, app };
  }
  /** One sign-in (daemons-kit 1.4): an app that found another app's token in the shared keychain, and asked the person
   *  "Sign in as @name?", trades it for a token of its own. The token shown must be alive; it stays alive (signing out
   *  of every app is the kit's, a sign out for each token). The new token opens only its own app's routes. */
  handOffApp(bearer: string | null, app: string) {
    if (!isApp(app)) throw new Refused("No such app.", 404);
    const was = this.who(null, bearer);
    if (!was?.app) throw new Refused("Sign in from an app.", 401);
    const a = was.account, t = token(APP_TOKEN), own = this.data.sessions.filter((s) => s.account === a.id && s.app === app);
    const old = new Set(own.slice(0, Math.max(0, own.length + 1 - SESSIONS_MOST)));
    this.data.sessions = this.data.sessions.filter((s) => !old.has(s));
    this.data.sessions.push({ hash: sha(t), account: a.id, limited: false, app, until: new Date(this.now() + SESSION_MS).toISOString() });
    this.save();
    return { token: t, app };
  }
  /** an app signs out: its token, and only it, ends */
  signOutApp(bearer: string | null) {
    if (!bearer?.startsWith(APP_TOKEN)) return;
    const h = sha(bearer);
    this.data.sessions = this.data.sessions.filter((s) => !(s.hash === h && s.app) && s.relay !== h);
    this.relays.delete(h);
    this.save();
  }

  /** the daemon apps, stage 6.2: COMMS reaches Fields' server only through the site's relay, which asks Fields with a
   *  person's own sign-in cookie (fields.ts). An app has a token, not a cookie, so the site keeps one short cookie for each
   *  COMMS token, in memory only (its hash in the sessions, as any), and never gives it to the app. It ends with the token,
   *  at sign out, and within the hour; the person's browser sessions never count it. */
  relayCookie(bearer: string): string | null {
    const w = this.who(null, bearer);
    if (!w?.app || w.app !== "comms") return null;
    const h = sha(bearer), now = this.now(), held = this.relays.get(h);
    if (held && held.until - RELAY_SLACK_MS > now && this.data.sessions.some((s) => s.hash === sha(held.cookie) && s.relay === h)) return held.cookie;
    this.data.sessions = this.data.sessions.filter((s) => s.relay !== h);
    const t = token(), until = now + RELAY_MS;
    this.data.sessions.push({ hash: sha(t), account: w.account.id, limited: false, relay: h, until: new Date(until).toISOString() });
    this.relays.set(h, { cookie: t, until });
    this.save();
    return t;
  }

  /** The account a session cookie, an app's token or an agent's key opens, or null. */
  who(cookie: string | null, bearer: string | null): { account: Account; limited: boolean; session: string | null; app?: string } | null {
    this.sweep();
    if (bearer?.startsWith(APP_TOKEN)) {
      const h = sha(bearer), s = this.data.sessions.find((x) => x.hash === h && x.app), a = s && this.get(s.account);
      if (!s || !a || a.disabled || a.kind !== "person") return null;
      this.seen(a);
      return { account: a, limited: false, session: h, app: s.app };
    }
    if (bearer) {
      const h = sha(bearer), a = this.data.accounts.find((x) => x.kind !== "person" && x.key?.hash === h && !x.disabled);
      if (a) { this.seen(a); return { account: a, limited: false, session: null }; }
      return null;
    }
    if (!cookie) return null;
    const h = sha(cookie), s = this.data.sessions.find((x) => x.hash === h && !x.app);
    const a = s && this.get(s.account);
    if (!s || !a || a.disabled) return null;
    this.seen(a);
    return { account: a, limited: s.limited, session: h };
  }

  /** E-78: someone asks for an account. True when it is kept to wait; a name that is taken is not, and nobody is told. */
  /** throws when it could never be an account's name and password */
  couldRegister(name: string, password: string) { this.strong(password, this.named(name)); }
  async register(name: string, password: string): Promise<boolean> {
    this.couldRegister(name, password);
    name = this.named(name);
    if (this.waiting().length >= WAITING_MOST) throw new Refused("Too many people are waiting for an answer. Try again another day.", 429);
    const hashed = await this.working(false, () => this.hash(password));   // the same work whether or not the name is taken
    if (kept(name) || this.byName(name) || this.waitingBy(name) || this.waiting().length >= WAITING_MOST) return false;
    const live = new Set(this.waiting().map((w) => w.id));
    (this.data.waiting = (this.data.waiting ?? []).filter((w) => live.has(w.id))).push({ id: randomUUID(), name, password: hashed, at: this.iso() });
    this.save();
    return true;
  }

  /** E-80, experimental: a daemon asks for an account. Its key is shown this once and opens nothing until an admin approves
   *  it; a name that is taken is given a key like any other, which never will. */
  registerDaemon(name: string, avatar: number | null): { key: string; kept: boolean } {
    name = this.named(name);
    if (this.waiting().length >= WAITING_MOST) throw new Refused("Too many people are waiting for an answer. Try again another day.", 429);
    this.mustBeFree("daemon", avatar, undefined, false);
    const key = token("eud_");
    if (kept(name) || this.byName(name) || this.waitingBy(name)) return { key, kept: false };
    const live = new Set(this.waiting().map((w) => w.id));
    (this.data.waiting = (this.data.waiting ?? []).filter((w) => live.has(w.id)))
      .push({ id: randomUUID(), name, key: { hash: sha(key), shown: key.slice(0, 8) }, avatar, at: this.iso() });
    this.save();
    return { key, kept: true };
  }
  /** throws when it could never be an account's name */
  couldName(name: string) { this.named(name); }

  signOut(cookie: string | null) {
    if (!cookie) return;
    const h = sha(cookie);
    this.data.sessions = this.data.sessions.filter((s) => s.hash !== h);
    this.save();
  }

  /** A person changes their own password; every other session of theirs ends, and this one is no longer limited. */
  async changePassword(a: Account, old: string, next: string) {
    if (a.kind !== "person" || !a.password) throw new Refused("An agent has a key, not a password.");
    if (a.guest) throw new Refused("The guest's password is an admin's to set, in SETTINGS.", 403);
    if (!(await this.check(old, a.password))) throw new Refused("The present password is not that.", 401);
    this.strong(next, a.name);
    if (a.alias) this.strong(next, a.alias);
    if (await this.check(next, a.password)) throw new Refused("Choose a new password, not the same one.");
    a.password = await this.hash(next);
    delete a.firstPassword;
    delete a.mustChange;
    this.data.sessions = this.data.sessions.filter((s) => s.account !== a.id);
    const session = this.session(a, false);
    return { session, account: shown(a) };
  }

  /** E-8: a person's own player, or none (null): it draws them where no game of theirs is known */
  setPlayer(a: Account, player: Player | null) {
    if (a.kind !== "person") throw new Refused("Only a person has a player.");
    if (player) a.player = player; else delete a.player;
    this.save();
    return shown(a);
  }

  /** E-128: a person's alias, or none (null). Never anybody's name or alias, nor one that waits; an admin may take back another's. */
  setAlias(by: Account, id: string, alias: unknown) {
    const a = this.mustChangeable(id);
    if (by.id !== a.id) { this.mustBeAdmin(by); if (alias !== null) throw new Refused("An alias is its own person's to choose.", 403); }
    if (a.kind !== "person") throw new Refused("Only a person has an alias.");
    if (alias === null) delete a.alias;
    else {
      const n = this.named(alias), has = this.byName(n);
      if (n === a.name) throw new Refused("That is your account's name already.");
      if (kept(n) || (has && has.id !== a.id) || this.waitingBy(n)) throw new Refused("That name is taken.", 409);
      a.alias = n;
    }
    this.save();
    return a;
  }

  /** E-144: a person's first and last name; an empty one is none */
  setNames(a: Account, b: { first?: unknown; last?: unknown }) {
    if (a.kind !== "person" || a.guest) throw new Refused("Only a person has a first and a last name.");
    const said = (v: unknown, now?: string) => {
      if (v === undefined) return now ?? "";
      const s = String(v ?? "").replace(/\s+/g, " ").trim();
      if (s.length > 40 || /[<>\p{Cc}]/u.test(s)) throw new Refused("A name is plain letters, 40 at most.");
      return s;
    };
    const first = said(b.first, a.first), last = said(b.last, a.last);
    if (first) a.first = first; else delete a.first;
    if (last) a.last = last; else delete a.last;
    this.save();
    return a;
  }

  /** E-145: a character for a face, or none; a daemon chosen later takes its place */
  setPicture(a: Account, picture: string | null) {
    if (a.kind !== "person" || a.guest) throw new Refused("Only a person has a character.");
    if (picture) a.picture = picture; else delete a.picture;
    this.save();
    return a;
  }

  /** E-36: the agent or daemon that holds this daemon, other than the account `but` */
  holder(species: number | null, but?: string): Account | null {
    if (species == null) return null;
    return this.data.accounts.find((a) => a.id !== but && a.avatar === species && holdsOne(a.kind)) ?? null;
  }
  /** E-36: every daemon an agent or a daemon holds, and its holder's name */
  holders(): Map<number, string> {
    return new Map(this.data.accounts.filter((a) => a.avatar != null && holdsOne(a.kind)).map((a) => [a.avatar!, a.name]));
  }
  /** `named`: say who holds it; never to someone not signed in */
  private mustBeFree(kind: Kind, species: number | null, but?: string, named = true) {
    const h = holdsOne(kind) ? this.holder(species, but) : null;
    if (h) throw new Refused(`That daemon is held by ${named ? h.name : "another agent"}. No two agents hold the same daemon.`, 409);
  }

  setAvatar(a: Account, species: number | null) {
    this.mustBeFree(a.kind, species, a.id);
    a.avatar = species; delete a.picture;
    this.save();
    return shown(a);
  }

  // ---- the admin's ---------------------------------------------------------------------------------------------------

  /** A new account: a person gets a one-time password, an agent its key; either is shown this once. */
  async make(by: Account, name: string, kind: Kind, admin = false, avatar: number | null = null, host = false, observer = false) {
    this.mustBeAdmin(by);
    name = this.named(name);
    if (this.byName(name)) throw new Refused(`There is already an account called ${name}.`, 409);
    if (kind !== "person" && kind !== "agent") throw new Refused("An account is a person or an agent.");
    if (kind === "agent" && admin) throw new Refused("An agent is never an admin.");
    this.mustBeFree(kind, avatar);
    const a: Account = { id: randomUUID(), name, kind, admin: kind === "person" && !!admin, avatar, made: this.iso(), madeBy: by.id };
    if (host && kind === "person" && !a.admin) a.host = true;   // from the first: never an ordinary account, even for a moment
    else if (observer && kind === "person" && !a.admin) a.observer = true;
    const secret = await this.renew(a);
    if (this.byName(name)) throw new Refused(`There is already an account called ${name}.`, 409);   // made or approved meanwhile
    this.data.accounts.push(a);
    this.save();
    return { account: shown(a), secret };
  }

  /** E-78: who waits for an account. A request nobody answers is let go after thirty days. */
  waiting() {
    const since = new Date(this.now() - WAITING_MS).toISOString();
    return (this.data.waiting ?? []).filter((w) => w.at > since).map(({ id, name, at, key, avatar }) => ({ id, name, at, kind: (key ? "daemon" : "person") as Kind, avatar: avatar ?? null }));
  }
  /** An admin's yes, with the level they picked: there is no other. */
  approve(by: Account, id: string, level: unknown) {
    this.mustBeAdmin(by);
    if (!(APPROVED_AS as readonly unknown[]).includes(level)) throw new Refused("Pick a level: admin, contributor or observer.");
    const w = this.mustWait(id);
    if (w.key && level === "admin") throw new Refused("A daemon is a contributor or an observer.");
    if (this.byName(w.name)) throw new Refused(`There is already an account called ${w.name}.`, 409);
    if (w.key) this.mustBeFree("daemon", w.avatar ?? null);   // taken by another while it waited
    const a: Account = { id: randomUUID(), name: w.name, kind: w.key ? "daemon" : "person", admin: level === "admin", avatar: w.avatar ?? null,
                         ...(w.key ? { key: w.key } : { password: w.password }), made: this.iso(), madeBy: by.id };
    if (level === "observer") a.observer = true;
    this.data.accounts.push(a);
    this.data.waiting = this.data.waiting!.filter((x) => x.id !== id);
    this.save();
    return shown(a);
  }
  refuse(by: Account, id: string) {
    this.mustBeAdmin(by);
    const w = this.mustWait(id);
    this.data.waiting = this.data.waiting!.filter((x) => x.id !== id);
    this.save();
    return w.name;
  }
  setLevel(by: Account, id: string, level: unknown) {
    this.mustBeAdmin(by);
    const a = this.mustChangeable(id);
    if (a.kind === "agent") throw new Refused("An agent has no level.");
    if (a.kind === "daemon" && level !== "contributor" && level !== "observer") throw new Refused("A daemon is a contributor or an observer.");
    if (!(LEVELS as readonly unknown[]).includes(level)) throw new Refused("A level is admin, contributor, observer or host.");
    if (a.id === by.id) throw new Refused("You can't change your own level.");
    a.admin = level === "admin";
    delete a.host; delete a.observer;
    if (level === "host") a.host = true;
    if (level === "observer") a.observer = true;
    this.save();
    return shown(a);
  }

  /** A new one-time password for a person, or a new key for an agent; the old one stops working. */
  async reset(by: Account, id: string) {
    this.mustBeAdmin(by);
    const a = this.mustChangeable(id);
    const secret = await this.renew(a);
    this.data.sessions = this.data.sessions.filter((s) => s.account !== a.id);
    this.save();
    return { account: shown(a), secret };
  }

  /** the daemon apps (the user, 2026-12-15, card: members delete from ME; App Review 5.1.1(v)): a member deletes their own
   *  account from an app, with their password again. The account, its sessions, keys and relay cookies are gone; the lead's
   *  is never deleted this way (there must always be an admin). Their DAEBOOK side and learning are erased by the caller. */
  async deleteOwn(a: Account, password: string): Promise<void> {
    if (a.kind !== "person") throw new Refused("Only a person's own account is deleted here.", 403);
    if (a.admin) throw new Refused("The lead's account isn't deleted from an app.", 403);
    if (!a.password || !(await this.check(String(password ?? ""), a.password))) throw new Refused("That password doesn't match.", 401);
    const gone = new Set(this.data.sessions.filter((s) => s.account === a.id).map((s) => s.hash));
    for (const h of gone) this.relays.delete(h);
    this.data.sessions = this.data.sessions.filter((s) => s.account !== a.id);
    this.data.accounts = this.data.accounts.filter((x) => x.id !== a.id);
    this.save();
  }

  setDisabled(by: Account, id: string, disabled: boolean) {
    this.mustBeAdmin(by);
    const a = this.mustChangeable(id);
    if (a.id === by.id) throw new Refused("You can't close your own account.");
    if (disabled && a.admin && this.data.accounts.filter((x) => x.admin && !x.disabled).length === 1)
      throw new Refused("There must always be an admin.");
    a.disabled = disabled;
    if (disabled) this.data.sessions = this.data.sessions.filter((s) => s.account !== a.id);
    this.save();
    return shown(a);
  }

  setAdmin(by: Account, id: string, admin: boolean) {
    this.mustBeAdmin(by);
    const a = this.mustChangeable(id);
    if (a.kind !== "person") throw new Refused("An agent is never an admin.");
    if (!admin && a.admin && this.data.accounts.filter((x) => x.admin && !x.disabled).length === 1)
      throw new Refused("There must always be an admin.");
    a.admin = admin;
    if (admin) { delete a.host; delete a.observer; }
    this.save();
    return shown(a);
  }

  /** E-66: a HOST is a person who may start a session at /play, and sees only what a visitor sees of the rest. */
  setHost(by: Account, id: string, host: boolean) {
    this.mustBeAdmin(by);
    const a = this.mustChangeable(id);
    if (a.kind !== "person") throw new Refused("An agent does not host.");
    if (host && a.admin) throw new Refused("An admin may start a session already.");
    if (host) { a.host = true; delete a.observer; } else delete a.host;
    this.save();
    return shown(a);
  }

  /** A lane's daemon, from Redmine (lanedaemons.ts): its agent account's avatar, the account made if there is none. Its key
   *  is made and not kept anywhere -- the admin makes a NEW KEY in ACCOUNTS when the lane needs one. */
  async laneDaemon(lane: string, species: number): Promise<"made" | "changed" | "same"> {
    const a = this.byName(lane);
    if (a && a.kind !== "agent") throw new Refused(`${lane} is another account, not a channel's.`, 409);
    if (a?.avatar === species) return "same";
    this.mustBeFree("agent", species, a?.id);
    if (a) { a.avatar = species; this.save(); return "changed"; }
    const made: Account = { id: randomUUID(), name: lane, kind: "agent", admin: false, avatar: species, made: this.iso(), madeBy: null };
    await this.renew(made);
    this.data.accounts.push(made);
    this.save();
    return "made";
  }

  /** E-127: GUEST ACCESS on or off, and its password when one is given. Off, or a new password, ends every guest's session. */
  async setGuest(by: Account, on: boolean, password?: string) {
    this.mustBeAdmin(by);
    if (password !== undefined && (password.length < GUEST_LEAST || password.length > 100)) throw new Refused(`The guest's password is ${GUEST_LEAST} to 100 characters.`);
    let a = this.byName("guest");
    if (a && !a.guest) throw new Refused("Somebody's own account is called guest, so GUEST ACCESS can't be.", 409);
    if (!a && !on && password === undefined) return;
    const hashed = password !== undefined || !a ? await this.hash(password ?? "guest") : null;
    a = this.byName("guest");   // made meanwhile
    if (!a) this.data.accounts.push(a = { id: randomUUID(), name: "guest", kind: "person", admin: false, guest: true, avatar: null, made: this.iso(), madeBy: by.id });
    if (hashed) a.password = hashed;
    a.disabled = !on;
    const ended = a.id;
    if (!on || hashed) this.data.sessions = this.data.sessions.filter((s) => s.account !== ended);
    this.save();
  }

  /** E-127: an account gone for good, and its name free again. Only one already closed, so never by one click. */
  remove(by: Account, id: string) {
    this.mustBeAdmin(by);
    const a = this.mustChangeable(id);
    if (a.kind === "agent") throw new Refused("A channel's account stays: close it instead.");
    if (!a.disabled) throw new Refused("Close the account first.", 409);
    this.data.sessions = this.data.sessions.filter((s) => s.account !== a.id);
    this.data.accounts = this.data.accounts.filter((x) => x.id !== a.id);
    this.save();
    return shown(a);
  }

  adminAvatar(by: Account, id: string, species: number | null) {
    this.mustBeAdmin(by);
    return this.setAvatar(this.mustGet(id), species);
  }

  /** THE EASTER EGG's password (C-437): set by the admin, kept hashed. A new one closes every pass the old one gave. */
  async setEgg(by: Account, password: string) {
    this.mustBeAdmin(by);
    if (String(password || "").length < EGG_LEAST) throw new Refused(`The easter egg's password is at least ${EGG_LEAST} characters.`);
    this.data.egg = { ...(await this.hash(fold(password))), changed: this.iso(), by: by.id, folded: true };
    this.data.passes = [];
    this.save();
    return this.egg();
  }
  /** Its value from DAEMONS' private note (main.ts, at every start): the first one, or a new one there, until the admin
   *  sets their own in ACCOUNTS -- after that the note is never read again. A new value closes every pass. */
  async seedEgg(password: string, from: string): Promise<false | "first" | "again"> {
    if (String(password || "").length < EGG_LEAST) return false;
    const e = this.data.egg;
    // an old seeded hash, made before the fold, is made again even when the note has not changed: so it takes any case
    if (e && (e.by !== null || !e.seeded || (e.folded && (await this.eggOpens(password))))) return false;
    this.data.egg = { ...(await this.hash(fold(password))), changed: this.iso(), by: null, seeded: from, folded: true };
    if (e) this.data.passes = [];
    this.save();
    return e ? "again" : "first";
  }
  egg() { return { set: !!this.data.egg, changed: this.data.egg?.changed ?? null, seeded: this.data.egg?.seeded ?? null }; }
  async eggOpens(password: string) {
    const e = this.data.egg;
    return !!e && this.check(e.folded ? fold(password) : password, e);
  }

  /** The egg's door: the password opens it, and gives this browser a pass (a cookie) to play the release's own ROM. */
  async eggPass(password: string) {
    if (!this.data.egg) throw new Refused("It is shut: no password is set yet.", 403);
    if (!(await this.working(false, () => this.eggOpens(password)))) throw new Refused("That isn't it.", 401);
    const t = token(), now = this.iso();
    this.data.passes = (this.data.passes ?? []).filter((p) => p.until > now);
    this.data.passes.push({ hash: sha(t), until: new Date(this.now() + EGG_PASS_MS).toISOString() });
    this.save();
    return t;
  }
  hasEggPass(t: string | null) {
    if (!t) return false;
    const h = sha(t), now = this.iso();
    return (this.data.passes ?? []).some((p) => p.hash === h && p.until > now);
  }

  /** E-78: a password checked for someone not signed in costs this machine real work, so only so many are at once; from
   *  home there is always room for more, so nobody away can keep the house out. */
  private busy = 0;
  private async working<T>(home: boolean, fn: () => Promise<T>): Promise<T> {
    if (!home && this.busy >= WORK_MOST) throw new Refused("The site is busy. Try again in a moment.", 503);
    if (!home) this.busy++;
    try { return await fn(); } finally { if (!home) this.busy--; }
  }

  // ---- inside ---------------------------------------------------------------------------------------------------------

  private async renew(a: Account) {
    if (a.kind !== "person") {
      const key = token("eud_");
      a.key = { hash: sha(key), shown: key.slice(0, 8) };
      delete a.password;
      return key;
    }
    const pw = randomBytes(9).toString("base64url");   // twelve characters, used once
    a.password = await this.hash(pw);
    a.mustChange = true;
    delete a.firstPassword;
    delete a.key;
    return pw;
  }

  private strong(pw: string, name: string) {
    const p = String(pw || "");
    if (p.length < PASSWORD_LEAST) throw new Refused(`A password is at least ${PASSWORD_LEAST} characters.`);
    if (p.toLowerCase() === "admin" || p.toLowerCase().includes(name)) throw new Refused("A password can't be or hold the account's name.");
  }

  private session(a: Account, limited: boolean) {
    const t = token(), own = this.data.sessions.filter((s) => s.account === a.id && !s.relay), old = new Set(own.slice(0, Math.max(0, own.length + 1 - (a.guest ? GUESTS_MOST : SESSIONS_MOST))));
    if (old.size) this.data.sessions = this.data.sessions.filter((s) => !old.has(s));   // the oldest go
    this.data.sessions.push({ hash: sha(t), account: a.id, limited,
                              until: new Date(this.now() + (limited ? LIMITED_MS : a.guest ? GUEST_MS : SESSION_MS)).toISOString() });
    this.seen(a, true);
    this.save();
    return t;
  }

  private seen(a: Account, force = false) {
    const day = this.iso().slice(0, 10);
    if (force || a.seen?.slice(0, 10) !== day) { a.seen = this.iso(); if (!force) this.save(); }
  }

  private sweep() {
    const now = this.iso(), before = this.data.sessions.length;
    this.data.sessions = this.data.sessions.filter((s) => s.until > now);
    if (this.data.sessions.length !== before) this.save();
  }

  private mustBeAdmin(a: Account) { if (!a.admin || a.kind !== "person" || a.disabled) throw new Refused("Only an admin can do that.", 403); }
  private named(v: unknown) {
    const name = String(v || "").trim().toLowerCase();
    if (!NAME.test(name)) throw new Refused("A name is 2 to 32 letters, digits, dots, dashes or underscores, starting with a letter or digit.");
    return name;
  }
  private waitingBy(name: string) {
    const w = this.waiting().find((x) => x.name === name.trim().toLowerCase());
    return w ? this.data.waiting!.find((x) => x.id === w.id)! : null;
  }
  private mustWait(id: string) {
    const w = this.waiting().some((x) => x.id === id) && this.data.waiting!.find((x) => x.id === id);
    if (!w) throw new Refused("Nobody is waiting by that name now.", 404);
    return w;
  }
  /** E-127: the guest is SETTINGS' alone: nothing here makes it more than a guest */
  private mustChangeable(id: string) { const a = this.mustGet(id); if (a.guest) throw new Refused("The guest is set in SETTINGS, under GUEST ACCESS.", 409); return a; }
  private mustGet(id: string) { const a = this.get(id); if (!a) throw new Refused("No such account.", 404); return a; }
  private iso() { return new Date(this.now()).toISOString(); }

  private async hash(pw: string): Promise<Hashed> {
    const salt = randomBytes(16);
    return { salt: salt.toString("base64url"), hash: (await scrypt(pw, salt, this.cost)).toString("base64url"), n: this.cost };
  }
  private async check(pw: string, h: Hashed) {
    const k = await scrypt(String(pw || ""), Buffer.from(h.salt, "base64url"), h.n);
    const want = Buffer.from(h.hash, "base64url");
    return k.length === want.length && timingSafeEqual(k, want);
  }

  /** E-163: told whenever anything here changes, so a name is known before it can go */
  changed: (() => void) | null = null;
  private save() {
    this.changed?.();
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    const tmp = this.file + ".writing";
    writeFileSync(tmp, JSON.stringify(this.data, null, 1), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
}
