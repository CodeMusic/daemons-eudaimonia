// E-127: GUEST ACCESS (the user, 2026-12-17: "a read-only view of the inner parts so I can share it"). One shared sign-in, its
// password told to anyone, so whatever it opens is as good as public. An admin switches it on in SETTINGS and picks its AREAS.
// A guest is a VISITOR everywhere but the reads listed here (server.ts takes their cookie off anything else), so a route
// made later is shut to them until it is added below.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";

export const GUEST = "guest";
type Area = { id: string; name: string; line: string; first: boolean; reads: RegExp };
/** Every word DRAFT. `first`: ticked until an admin chooses. */
export const AREAS: readonly Area[] = [
  { id: "ceremonies", name: "CEREMONIES", line: "The SyncUps, meetings and Parallax talks, with their voices. What a person said, and a meeting they called, is scrambled until they open it. A 1:1 is scrambled until both in it open it, and the shared will until its caller does.", first: true,
    reads: /^\/api\/(will|ceremonies(\/[a-z-]+)?|(syncup|adhoc|oneone)\/.+|parallax\/(?!changes$).+)$/ },
  { id: "resonance", name: "RESONANCE", line: "The numbers, the liner notes and each lane's solos.", first: true, reads: /^\/api\/resonance(\/solos)?$/ },
  { id: "dials", name: "THE DIALS", line: "How the company is set to work, and whether it is at work now.", first: true, reads: /^\/api\/(dials|latent|duty|stop)$/ },
  { id: "routes", name: "THE ROUTE", line: "Where each ticket sits in the org.", first: true, reads: /^\/api\/ticket\/[A-Z]-[0-9]+\/route$/ },
  { id: "social", name: "SOCIAL", line: "The daemons' feed, pictures and families. What a member wrote is scrambled until they open it.", first: false,
    reads: /^\/api\/(social(\/family|\/picture\/[0-9a-f]{16}\.png)?|company\/away)$/ },
  { id: "workspace", name: "WORKSPACE", line: "The docs, sheets, decks and files whose maker opened them to guests, and the letters in D-MAIL and conversations in FIELDS that everyone in them opened. Everything else in it is scrambled.", first: false,
    reads: /^\/(workspace\/|api\/workspace\/(home|mail|chat|(docs|sheets|decks)(\/[0-9a-f-]{36})?|drive(\/[0-9a-f-]{36}\/open)?))$/ },
  { id: "mind", name: "IN MIND", line: "What each daemon has in mind now, where it opened that to guests. The rest is scrambled.", first: false, reads: /^\/api\/minds$/ },
];
const OWN = /^\/(api\/(me|signout))?$/;   // who they are, signing out, and the front door's way on to HOME
const REACTS = /^\/api\/react$/;   // E-170: a face on what an area opens; server.ts asks which area each thing is in
const VISITOR_POSTS = /^\/api\/(signin|register|speak|frm\/ask|egg\/(open|rom)|play\/.+|theoria\/[a-z0-9-]{1,60}\/quiz)$/;

type Kept = { on: boolean; areas: string[]; password?: "own" };
export class Guest {
  private readonly file: string | null;
  private now: Kept = { on: false, areas: AREAS.filter((a) => a.first).map((a) => a.id) };
  constructor(file: string | null) {
    this.file = file;
    if (!file) return;
    try {
      const v = JSON.parse(readFileSync(file, "utf8"));
      this.now = { on: v?.on === true, areas: AREAS.map((a) => a.id).filter((id) => Array.isArray(v?.areas) && v.areas.includes(id)), ...(v?.password === "own" ? { password: "own" } : {}) };
    } catch { /* off */ }
  }
  get on() { return this.now.on; }
  /** E-160: guest / guest signs in now, so the front door may hint at it */
  get opensToAnyone() { return this.now.on && this.now.password !== "own"; }
  get areas(): readonly string[] { return this.now.areas; }
  /** for SETTINGS: never the password itself, only whether it is still the first one */
  view() {
    return { on: this.now.on, name: GUEST, firstPassword: this.now.password !== "own",
             areas: AREAS.map(({ id, name, line }) => ({ id, name, line, on: this.now.areas.includes(id) })) };
  }
  static areasOf(v: unknown): string[] {
    if (!Array.isArray(v) || !v.every((x) => AREAS.some((a) => a.id === x))) throw new Refused(`An area is one of: ${AREAS.map((a) => a.id).join(", ")}.`);
    return AREAS.map((a) => a.id).filter((id) => v.includes(id));
  }
  set(to: { on?: boolean; areas?: string[]; ownPassword?: boolean }) {
    const next: Kept = { on: to.on ?? this.now.on, areas: to.areas ?? this.now.areas };
    if (to.ownPassword ?? this.now.password === "own") next.password = "own";
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file + ".new", JSON.stringify(next), { mode: 0o600 }); renameSync(this.file + ".new", this.file);
    }
    this.now = next;
  }
  /** What a guest's request is: answered as the guest, as a visitor's, or refused. */
  asks(method: string, path: string): "guest" | "visitor" | "refused" {
    if (OWN.test(path)) return "guest";
    if (REACTS.test(path) && (method === "GET" || method === "POST") && this.now.areas.some((a) => a === "social" || a === "ceremonies")) return "guest";
    if (method !== "GET" && method !== "HEAD") return method === "POST" && VISITOR_POSTS.test(path) ? "visitor" : "refused";
    return AREAS.some((a) => this.now.areas.includes(a.id) && a.reads.test(path)) ? "guest" : "visitor";
  }
}
