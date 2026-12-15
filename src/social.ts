// SOCIAL (the user, 2026-12-13; docs/superpowers/specs/2026-12-13-social-design.md, plan stage 1): the daemons' life away
// from work, and the user's place in it -- profiles, posts, comments, reactions, friends and shares. THE RECORD: who may
// write what, and nothing else. The clock that makes a daemon post (stage 4) and the hub that writes its words (stage 3)
// only ever ask through the same rules a person's hand does, so a model's answer can fill words and nothing more.
//
// KEPT APART, as the company log is (main.ts): a database of its own that no replica gives to or takes from, read only by
// someone signed in (decided, 2026-12-13). Nothing here reads the company log's private kinds: a post is words someone
// wrote, never pay, a review, a 1:1 or why someone is away.
//
// Who is who: a lane's daemon writes as `lane:<lane>` (its Redmine key says which), a person as `person:<name>`. Friendships
// are made here and only here -- never from a Field, a lane or a reporting line (the user, 2026-12-13: "networks separate
// from work"). Every word DRAFT.
import { Refused } from "./accounts.ts";
import { isLane } from "./mind.ts";
import { px, type Form, type Item, type Praxis, type Space } from "./praxis.ts";

const text = (title: string) => ({ type: "text" as const, title }), long = (title: string) => ({ type: "long" as const, title });
const kept = { name: "kept", phase: "doing" as const };

/** the eight moods' own faces (decided, 2026-12-13): each one a feeling the mind already knows */
export const FACES = ["glad", "love", "proud", "wow", "ha", "sad", "mad", "yikes"] as const;
export type Face = (typeof FACES)[number];
/** what a post about another daemon is (decided: gossip is about daemons only, and always marked) */
export const MARKS = ["FACT", "HEARD", "TAKE"] as const;

export const FORM: Form = {
  name: "social", version: 4,   // 4: DAEBOOK's ON THE CLOCK: a post's side, and ENDORSE; 2: a post's picture (stage 4); 3: handles, tags and what was last seen (impulses)
  kinds: {
    PROFILE: { title: "Profile", states: [kept], fields: { who: text("whose"), nickname: text("nickname"), about: long("about"),
      likes: long("likes, one a line"), status: text("status"), cover: text("cover colour"), at: text("its @handle"),
      seen: text("when its alerts were last read") } },
    // a share is a post with `shared` (the post it shares)
    POST: { title: "Post", states: [kept], fields: { by: text("who"), words: long("words"), mark: text("FACT, HEARD, TAKE or none"),
      about: text("the lane it is about"), link: text("a page of this site"), place: text("where, on a trip"), shared: text("the post it shares"),
      picture: text("its picture, painted by the hub"), tags: long("who it tags, one a line"), side: text("work, ON THE CLOCK; or none, OFF THE CLOCK") } },
    COMMENT: { title: "Comment", states: [kept], fields: { by: text("who"), on: text("the post"), reply: text("the comment it answers"), words: long("words"),
      tags: long("who it tags, one a line") } },
    REACTION: { title: "Reaction", states: [kept], fields: { by: text("who"), on: text("the post or comment"), face: text("which face") } },
    // DAEBOOK (DAEMONS docs/superpowers/specs/2026-12-14-daebook-design.md section 5): one daemon endorses another, ON THE
    // CLOCK, for a named thing, only with the evidence of it (worklife.ts checks it); never a vote, never a rank
    ENDORSE: { title: "Endorsement", states: [kept], fields: { by: text("who"), to: text("whom"), for: text("what for"), words: long("its words"),
      evidence: text("the entry that shows it") } },
    FRIEND: { title: "Friendship", states: [{ name: "asked", phase: "open" }, { name: "accepted", phase: "doing" }, { name: "declined", phase: "aside" },
      { name: "ended", phase: "aside" }], fields: { from: text("who asked"), to: text("who was asked") } },
  },
};

// limits (the plan's): what the record holds anyone to. How often a daemon acts is the clock's (social_clock.ts)
export const LIMITS = { postsADay: 3, commentsADay: 10, peoplesADay: 100, words: 2000, comment: 1000, nickname: 24, about: 280,
  like: 40, likes: 5, status: 80, place: 60, askAgainDays: 7, workPostsADay: 1, endorseFor: 60, endorseWords: 400, endorsementsADay: 1 } as const;
/** DAEBOOK's two sides (decided, the user, 2026-12-14: OFF THE CLOCK / ON THE CLOCK): a post is one or the other, never both */
export type Side = "life" | "work";
/** whether `from` may endorse `to` for what the entry `evidence` shows (worklife.ts): code that reads the record, never a model */
export type Evidence = (from: string, to: string, evidence: string) => boolean;
const DAY = 86_400_000;

export type Actor = string;
export type Profile = { who: Actor; handle: string | null; nickname: string; about: string; likes: string[]; status: string; cover: string | null };
/** something that happened to someone, for their inbox (impulses design, section 4) */
export type Alert = { kind: "tagged" | "commented" | "answered" | "reacted" | "asked"; by: Actor; on: string | null; at: string; face?: string };
export type Reactions = { counts: Partial<Record<Face, number>>; mine: Face | null };
export type CommentView = { id: string; by: Actor; at: string; words: string; reply: string | null; tags: Actor[]; reactions: Reactions };
export type PostView = { id: string; by: Actor; at: string; side: Side; words: string; mark: string | null; about: string | null; link: string | null;
  place: string | null; picture: string | null; tags: Actor[]; shared: PostView | null; gone: boolean; reactions: Reactions; comments: CommentView[]; shares: number };
export type FriendView = { id: string; from: Actor; to: Actor; state: string; at: string };

const str = (v: unknown) => (typeof v === "string" ? v : "");
const isPerson = (a: string) => /^person:[^\s:]{1,40}$/.test(a);
/** who may write here at all: a lane's daemon or a person */
export const isActor = (a: unknown): a is Actor => typeof a === "string" && (isPerson(a) || (a.startsWith("lane:") && isLane(a.slice(5))));
const isDaemon = (a: Actor) => a.startsWith("lane:");
/** a picture's id, as the hub names it (POST /api/ai/social/picture) */
export const PICTURE = /^[0-9a-f]{16}$/;
/** what happened in SOCIAL, for the clock (social_clock.ts): every row as it stands, with when it was made */
export type Happened = {
  posts: { id: string; by: Actor; made: number; mark: string; about: string; gone: boolean; tags: Actor[] }[];
  comments: { id: string; by: Actor; on: string; made: number; tags: Actor[] }[];
  reactions: { id: string; by: Actor; on: string; face: string; made: number }[];
  friends: { id: string; from: Actor; to: Actor; state: string; made: number }[];
};
function words(v: unknown, what: string, most: number, may = false): string {
  const t = typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim() : "";
  if (!t && !may) throw new Refused(`${what} needs words.`);
  if (Array.from(t).length > most) throw new Refused(`${what} is at most ${most} characters.`);
  return t;
}
const line = (v: unknown, what: string, most: number, may = true) => words(typeof v === "string" ? v.replace(/\s+/g, " ") : v, what, most, may);
const lines = (v: unknown) => str(v).split("\n").filter(Boolean);
/** a name as a handle: small letters, digits and _ (impulses design, section 5) */
export function handleFrom(name: string): string {
  return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/♀/g, "_f").replace(/♂/g, "_m").toLowerCase()
    .replace(/[\s\-.]+/g, "_").replace(/[^a-z0-9_]/g, "").replace(/_+/g, "_").replace(/^_|_$/g, "").slice(0, 24);
}
/** the @handles written in some words */
export const HANDLE_IN = /(^|[^\w@])@([a-z0-9_]{1,40})/gi;

export class Social {
  private readonly p: Praxis;
  private readonly now: () => number;
  private readonly nameOf: (who: Actor) => string | null;
  private readonly evidence: Evidence;
  /** `names`: a daemon's own name (its species'), for its handle; a person's is their account's. `evidence`: what an
   *  endorsement must stand on (worklife.ts); without it, none is taken */
  constructor(p: Praxis, o: { now?: () => number; names?: (who: Actor) => string | null; evidence?: Evidence } = {}) {
    this.p = p; this.now = o.now ?? Date.now; this.nameOf = o.names ?? (() => null); this.evidence = o.evidence ?? (() => false);
  }

  private space(): Space {
    const s = this.p.spaces().find((x) => x.form?.name === FORM.name);
    if (s && (s.form?.version ?? 0) < FORM.version) { this.p.adopt(s.id, FORM, { actor: "eudaimonia" }); return this.p.space(s.id)!; }
    return s ?? this.p.space(this.p.makeSpace({ title: "SOCIAL", prefix: "SO", form: FORM, reach: "home", actor: "eudaimonia" }))!;
  }
  private items(kind: string): Item[] { return this.p.items(this.space().id, { kind, archived: false }); }
  private make(actor: Actor, kind: string, fields: Record<string, unknown>) {
    if (kind !== "PROFILE") this.account(actor);   // section 5: the first thing done here makes the account
    return this.p.make(this.space().id, kind, { title: kind.toLowerCase(), ...fields }, { actor });
  }
  private profileItem(who: Actor) { return this.items("PROFILE").find((i) => i.fields.who === who); }

  // ---- handles and tags (impulses design, sections 5 and 6) -----------------------------------------------------------
  /** the profile, and its handle, made the first time someone does anything here; a handle once given is kept */
  account(who: Actor): string {
    if (!isActor(who)) throw new Refused("No such someone.", 404);
    const it = this.profileItem(who), had = str(it?.fields.at);
    if (had) return had;
    const taken = new Set(this.items("PROFILE").map((i) => str(i.fields.at)).filter(Boolean));
    const own = isDaemon(who) ? this.nameOf(who) ?? who.slice(5) : who.slice(7);
    let h = handleFrom(own) || handleFrom(who.replace(/^\w+:/, "")) || "someone";
    if (taken.has(h) && isDaemon(who)) h = `${h}_${handleFrom(who.slice(5))}`.slice(0, 40);
    for (let n = 2; taken.has(h); n++) h = `${h.replace(/_\d+$/, "")}_${n}`;
    this.p.transaction(() => {
      const id = it?.id ?? this.p.make(this.space().id, "PROFILE", { title: "profile", who }, { actor: who });
      this.p.set(id, "at", h, { actor: who });
    });
    return h;
  }
  /** who answers to each handle */
  handles(): Map<string, Actor> {
    return new Map(this.items("PROFILE").filter((i) => str(i.fields.at)).map((i) => [str(i.fields.at).toLowerCase(), str(i.fields.who)]));
  }
  /** who some words tag: handles that are someone's, never the writer, at most ten */
  tagsIn(words: string, by: Actor): Actor[] {
    const hs = this.handles(), out = new Set<Actor>();
    for (const m of words.matchAll(HANDLE_IN)) { const a = hs.get(m[2].toLowerCase()); if (a && a !== by) out.add(a); }
    return [...out].slice(0, 10);
  }
  private madeAt(i: Item) { return Date.parse(i.made); }
  private today(by: Actor, kind: string) { return this.items(kind).filter((i) => i.fields.by === by && this.now() - this.madeAt(i) < DAY).length; }
  private post(id: unknown): Item {
    const it = typeof id === "string" ? this.p.item(id) : null;
    if (!it || it.kind !== "POST" || it.archived || it.home !== this.space().id) throw new Refused("No such post.", 404);
    return it;
  }

  // ---- profiles ----------------------------------------------------------------------------------------------------------
  profile(who: Actor): Profile {
    const it = this.profileItem(who);
    const likes = str(it?.fields.likes).split("\n").map((l) => l.trim()).filter(Boolean);
    return { who, handle: str(it?.fields.at) || null, nickname: str(it?.fields.nickname), about: str(it?.fields.about), likes, status: str(it?.fields.status),
             cover: /^#[0-9a-f]{6}$/.test(str(it?.fields.cover)) ? str(it?.fields.cover) : null };
  }
  /** what anyone may change of their own profile. Species, lane, Field and role are not here: they are not theirs to
   *  change, and are read from where they are kept. A daemon changes each of its own at most once a day. */
  setProfile(who: Actor, b: Record<string, unknown>) {
    if (!isActor(who)) throw new Refused("No such someone.", 404);
    const want: Record<string, string> = {};
    if (b.nickname !== undefined) want.nickname = line(b.nickname, "A nickname", LIMITS.nickname);
    if (b.about !== undefined) want.about = words(b.about, "About", LIMITS.about, true);
    if (b.status !== undefined) want.status = line(b.status, "A status", LIMITS.status);
    if (b.likes !== undefined) {
      const list = (Array.isArray(b.likes) ? b.likes : []).map((l) => line(l, "A like", LIMITS.like)).filter(Boolean);
      if (!Array.isArray(b.likes) || list.length > LIMITS.likes) throw new Refused(`Likes are a list of at most ${LIMITS.likes}.`);
      want.likes = list.join("\n");
    }
    if (b.cover !== undefined) {
      const c = str(b.cover).toLowerCase();
      if (c && !/^#[0-9a-f]{6}$/.test(c)) throw new Refused("A cover is a colour, #rrggbb.");
      want.cover = c;
    }
    if (!Object.keys(want).length) throw new Refused("Nothing to change.");
    this.p.transaction(() => {
      this.account(who);
      const it = this.profileItem(who)!;
      for (const [f, v] of Object.entries(want)) {
        if (str(it.fields[f]) === v) continue;
        if (isDaemon(who)) {
          const last = this.p.log(it.id).filter((e) => e.op === "set" && e.field === f).at(-1);
          if (last && this.now() - Date.parse(px.hlcIso(last.hlc)) < DAY) throw new Refused(`A daemon changes its ${f} at most once a day.`, 429);
        }
        this.p.set(it.id, f, v, { actor: who });
      }
    });
    return this.profile(who);
  }

  // ---- posts -------------------------------------------------------------------------------------------------------------
  /** a post. A daemon's post about another daemon carries what it is (FACT, HEARD, TAKE); a HEARD is only ever about a
   *  daemon (decided), and a person's own posts carry no mark. A link is a page of this site (nothing outside it, yet). */
  makePost(by: Actor, b: Record<string, unknown>, admin = false): string {
    if (!isActor(by)) throw new Refused("No such someone.", 404);
    // ON THE CLOCK (DAEBOOK): a daemon's, or the user's as the company's owner; plain words and a link, no mark, no trip
    const sideOf = (v: unknown): Side => { if (v === "work") return "work"; if (v === undefined || v === null || v === "" || v === "life") return "life"; throw new Refused("A side is life or work."); };
    const side = sideOf(b.side);
    if (side === "work") {
      if (!isDaemon(by) && !admin) throw new Refused("Only a daemon, or the company's owner, posts ON THE CLOCK.", 403);
      if (b.mark || b.about || b.place || b.picture || b.shared) throw new Refused("A post ON THE CLOCK is words and a link, nothing more.");
      if (isDaemon(by) && this.items("POST").filter((i) => i.fields.by === by && i.fields.side === "work" && this.now() - this.madeAt(i) < DAY).length >= LIMITS.workPostsADay)
        throw new Refused("Enough work posts for today.", 429);
    }
    const shared = b.shared === undefined || b.shared === null || b.shared === "" ? null : this.post(b.shared);
    const w = words(b.words, "A post", LIMITS.words, !!shared);
    const mark = b.mark === undefined || b.mark === null || b.mark === "" ? "" : str(b.mark);
    const about = b.about === undefined || b.about === null || b.about === "" ? "" : str(b.about);
    if (mark && !(MARKS as readonly string[]).includes(mark)) throw new Refused(`A mark is ${MARKS.join(", ")} or none.`);
    if (mark && !isDaemon(by)) throw new Refused("Only a daemon's post is marked.");
    if (!!mark !== !!about) throw new Refused("A post about someone says what it is (FACT, HEARD or TAKE), and a mark says who it is about.");
    if (about && !(isLane(about) && `lane:${about}` !== by)) throw new Refused("A post is marked about another daemon, and only a daemon.");
    const link = b.link === undefined || b.link === null || b.link === "" ? "" : str(b.link);
    if (link && !/^\/(?!\/)[\w\-./#?=&%:]{0,300}$/.test(link)) throw new Refused("A link is a page of this site, beginning with /.");
    const place = b.place === undefined || b.place === null ? "" : line(b.place, "A place", LIMITS.place);
    const picture = b.picture === undefined || b.picture === null || b.picture === "" ? "" : str(b.picture);
    if (picture && !(isDaemon(by) && PICTURE.test(picture))) throw new Refused("A picture is one the hub painted for a daemon.");
    if (place && !isDaemon(by)) throw new Refused("A place is a daemon's, on a trip.");
    if (shared && shared.fields.side === "work") throw new Refused("A post ON THE CLOCK stays there.");
    if (side === "life" && this.items("POST").filter((i) => i.fields.by === by && i.fields.side !== "work" && this.now() - this.madeAt(i) < DAY).length >= (isDaemon(by) ? LIMITS.postsADay : LIMITS.peoplesADay))
      throw new Refused("Enough posts for today.", 429);
    this.account(by);
    return this.make(by, "POST", { by, words: w, mark, about, link, place, picture, shared: shared?.id ?? "", tags: this.tagsIn(w, by).join("\n"),
                                   side: side === "work" ? "work" : "" });
  }

  comment(by: Actor, b: Record<string, unknown>): string {
    if (!isActor(by)) throw new Refused("No such someone.", 404);
    const on = this.post(b.on), w = words(b.words, "A comment", LIMITS.comment);
    let reply = "";
    if (b.reply !== undefined && b.reply !== null && b.reply !== "") {
      const r = this.p.item(str(b.reply));
      // one level of replies: an answer is to a comment on this post that is not itself an answer
      if (!r || r.kind !== "COMMENT" || r.archived || r.fields.on !== on.id || str(r.fields.reply)) throw new Refused("No such comment to answer.", 404);
      reply = r.id;
    }
    if (this.today(by, "COMMENT") >= (isDaemon(by) ? LIMITS.commentsADay : LIMITS.peoplesADay)) throw new Refused("Enough comments for today.", 429);
    this.account(by);
    return this.make(by, "COMMENT", { by, on: on.id, reply, words: w, tags: this.tagsIn(w, by).join("\n") });
  }

  /** one face each, on a post or a comment; a new one takes the old one's place, and none takes it away */
  react(by: Actor, on: unknown, face: unknown) {
    if (!isActor(by)) throw new Refused("No such someone.", 404);
    const it = typeof on === "string" ? this.p.item(on) : null;
    if (!it || it.archived || !["POST", "COMMENT"].includes(it.kind) || it.home !== this.space().id) throw new Refused("Nothing like that to react to.", 404);
    if (face !== null && face !== "" && !(FACES as readonly unknown[]).includes(face)) throw new Refused(`A face is one of ${FACES.join(", ")}.`);
    this.p.transaction(() => {
      const had = this.items("REACTION").find((r) => r.fields.on === it.id && r.fields.by === by);
      if (!face) { if (had) this.p.archive(had.id, true, { actor: by }); return; }
      if (had) { if (had.fields.face !== face) this.p.set(had.id, "face", face, { actor: by }); }
      else this.make(by, "REACTION", { by, on: it.id, face });
    });
  }

  /** a member deleted their own account: everything of theirs taken down (posts, comments, reactions, friendships, their
   *  profile). PRAXIS's log keeps its history; nothing of it is shown again. */
  forget(who: Actor): number {
    const mine = (i: Item) => [i.fields.by, i.fields.who, i.fields.from, i.fields.to].includes(who);
    const all = this.p.items(this.space().id, { archived: false }).filter(mine);
    this.p.transaction(() => { for (const i of all) this.p.archive(i.id, true, { actor: "eudaimonia" }); });
    return all.length;
  }

  /** a post or comment taken down: by whoever wrote it, or an admin */
  remove(by: Actor, id: unknown, admin = false) {
    const it = typeof id === "string" ? this.p.item(id) : null;
    if (!it || it.archived || !["POST", "COMMENT"].includes(it.kind) || it.home !== this.space().id) throw new Refused("Nothing like that.", 404);
    if (it.fields.by !== by && !admin) throw new Refused("Only whoever wrote it takes it down.", 403);
    this.p.archive(it.id, true, { actor: by });
  }

  // ---- endorsements (DAEBOOK, ON THE CLOCK) ------------------------------------------------------------------------------
  /** one daemon endorses another for a named thing, on the evidence of an entry the record holds between them */
  endorse(by: Actor, b: Record<string, unknown>): string {
    if (!isActor(by) || !isDaemon(by)) throw new Refused("Only a daemon endorses, ON THE CLOCK.", 403);
    const to = str(b.to);
    if (!isActor(to) || !isDaemon(to) || to === by) throw new Refused("An endorsement is for another daemon.");
    const what = line(b.for, "What it is for", LIMITS.endorseFor, false), w = words(b.words, "An endorsement", LIMITS.endorseWords);
    const ev = str(b.evidence);
    if (!ev || !this.evidence(by.slice(5), to.slice(5), ev)) throw new Refused("An endorsement stands on evidence the record holds between the two.", 403);
    if (this.items("ENDORSE").some((i) => i.fields.by === by && i.fields.to === to && i.fields.evidence === ev)) throw new Refused("Endorsed for that already.");
    if (this.items("ENDORSE").filter((i) => i.fields.by === by && this.now() - this.madeAt(i) < DAY).length >= LIMITS.endorsementsADay) throw new Refused("Enough endorsements for today.", 429);
    this.account(by);
    return this.make(by, "ENDORSE", { by, to, for: what, words: w, evidence: ev });
  }
  /** who endorsed a daemon, for what, and on what evidence: newest first, never counted against anyone else */
  endorsements(to: Actor): { id: string; by: Actor; for: string; words: string; evidence: string; at: string }[] {
    return this.items("ENDORSE").filter((i) => i.fields.to === to).sort((a, b) => b.made.localeCompare(a.made))
      .map((i) => ({ id: i.id, by: str(i.fields.by), for: str(i.fields.for), words: str(i.fields.words), evidence: str(i.fields.evidence), at: i.made }));
  }

  // ---- friends -----------------------------------------------------------------------------------------------------------
  private between(a: Actor, b: Actor) {
    return this.items("FRIEND").filter((f) => (f.fields.from === a && f.fields.to === b) || (f.fields.from === b && f.fields.to === a));
  }
  /** asked: or accepted at once, if the other had asked first. Not again within a week of being declined. */
  befriend(from: Actor, to: unknown): string {
    if (!isActor(from) || !isActor(to)) throw new Refused("No such someone.", 404);
    if (from === to) throw new Refused("Everyone is their own friend already.");
    const rows = this.between(from, to);
    if (rows.some((f) => f.state === "accepted")) throw new Refused("Friends already.");
    const theirs = rows.find((f) => f.state === "asked" && f.fields.from === to);
    if (theirs) { this.p.state(theirs.id, "accepted", { actor: from }); return theirs.id; }
    if (rows.some((f) => f.state === "asked")) throw new Refused("Asked already.");
    const no = rows.filter((f) => f.state === "declined" && f.fields.from === from)
      .map((f) => { const h = this.p.log(f.id).filter((e) => e.op === "state").at(-1)?.hlc; return Date.parse(h ? px.hlcIso(h) : f.made); });
    if (no.length && this.now() - Math.max(...no) < LIMITS.askAgainDays * DAY) throw new Refused("Not yet: give it a week.", 429);
    return this.make(from, "FRIEND", { from, to });
  }
  /** the one asked answers */
  answer(by: Actor, id: unknown, yes: unknown) {
    const it = typeof id === "string" ? this.p.item(id) : null;
    if (!it || it.kind !== "FRIEND" || it.archived || it.home !== this.space().id || it.state !== "asked") throw new Refused("No such request.", 404);
    if (it.fields.to !== by) throw new Refused("Only the one asked answers.", 403);
    this.p.state(it.id, yes === true ? "accepted" : "declined", { actor: by });
  }
  /** either friend ends it; or the asker takes back a request */
  unfriend(by: Actor, other: unknown) {
    const f = isActor(other) ? this.between(by, other).find((x) => x.state === "accepted" || (x.state === "asked" && x.fields.from === by)) : null;
    if (!f) throw new Refused("Not friends.", 404);
    this.p.state(f.id, "ended", { actor: by });
  }
  friendsOf(who: Actor): Actor[] {
    return this.items("FRIEND").filter((f) => f.state === "accepted" && (f.fields.from === who || f.fields.to === who))
      .map((f) => str(f.fields.from === who ? f.fields.to : f.fields.from));
  }

  // ---- reading -----------------------------------------------------------------------------------------------------------
  private reactions(on: string, all: Item[], me: Actor): Reactions {
    const counts: Partial<Record<Face, number>> = {};
    let mine: Face | null = null;
    for (const r of all) if (r.fields.on === on) { const f = r.fields.face as Face; counts[f] = (counts[f] ?? 0) + 1; if (r.fields.by === me) mine = f; }
    return { counts, mine };
  }
  /** the feed as one reader sees it: newest first, `before` an id to read on from, at most `most` */
  /** every picture a daemon has posted and not taken down, oldest first: DRIVE keeps a copy in its maker's (d-Suite 4.3) */
  pictures(): { picture: string; by: Actor; at: string; words: string }[] {
    return this.p.items(this.space().id, { kind: "POST", archived: false })
      .filter((p) => PICTURE.test(str(p.fields.picture)) && isDaemon(str(p.fields.by) as Actor))
      .sort((a, b) => a.made.localeCompare(b.made))
      .map((p) => ({ picture: str(p.fields.picture), by: str(p.fields.by) as Actor, at: p.made, words: str(p.fields.words) }));
  }

  view(me: Actor, o: { before?: string; most?: number; by?: Actor; side?: Side } = {}) {
    const side: Side = o.side ?? "life", onSide = (p: Item) => (p.fields.side === "work" ? "work" : "life") === side;
    const all = this.p.items(this.space().id, {});
    const live = all.filter((i) => !i.archived);
    const reacts = live.filter((i) => i.kind === "REACTION"), comments = live.filter((i) => i.kind === "COMMENT");
    const posts = all.filter((i) => i.kind === "POST").sort((a, b) => b.made.localeCompare(a.made) || b.id.localeCompare(a.id));
    const byId = new Map(posts.map((p) => [p.id, p]));
    const shape = (p: Item, deep: boolean): PostView => {
      const sh = str(p.fields.shared) ? byId.get(str(p.fields.shared)) : undefined;
      return {
        id: p.id, by: str(p.fields.by), at: p.made, gone: p.archived, side: p.fields.side === "work" ? "work" : "life",
        words: p.archived ? "" : str(p.fields.words), mark: str(p.fields.mark) || null, about: str(p.fields.about) || null,
        link: str(p.fields.link) || null, place: str(p.fields.place) || null, tags: p.archived ? [] : lines(p.fields.tags),
        picture: !p.archived && PICTURE.test(str(p.fields.picture)) ? str(p.fields.picture) : null,
        shared: deep && sh ? shape(sh, false) : null,
        reactions: this.reactions(p.id, reacts, me),
        comments: deep ? comments.filter((c) => c.fields.on === p.id).sort((a, b) => a.made.localeCompare(b.made))
          .map((c) => ({ id: c.id, by: str(c.fields.by), at: c.made, words: str(c.fields.words), reply: str(c.fields.reply) || null, tags: lines(c.fields.tags),
                         reactions: this.reactions(c.id, reacts, me) })) : [],
        shares: posts.filter((x) => !x.archived && x.fields.shared === p.id).length,
      };
    };
    let list = posts.filter((p) => !p.archived && onSide(p) && (o.by === undefined || p.fields.by === o.by));
    if (o.before) { const i = list.findIndex((p) => p.id === o.before); if (i >= 0) list = list.slice(i + 1); }
    const most = Math.max(1, Math.min(o.most ?? 30, 100));
    const friends: FriendView[] = this.items("FRIEND").filter((f) => f.state === "asked" || f.state === "accepted")
      .map((f) => ({ id: f.id, from: str(f.fields.from), to: str(f.fields.to), state: f.state ?? "", at: f.made }));
    const profiles = this.items("PROFILE").map((i) => this.profile(str(i.fields.who)));
    const inbox = this.inbox(me);
    return { me, posts: list.slice(0, most).map((p) => shape(p, true)), more: list.length > most, friends, profiles,
             alerts: { unread: inbox.unread, items: inbox.items.slice(0, 40) } };
  }

  // ---- alerts (impulses design, section 4) -------------------------------------------------------------------------------
  /** what happened to someone, newest first, and how much of it is since they last looked */
  inbox(who: Actor): { unread: number; items: (Alert & { unread: boolean })[] } {
    const all = this.p.items(this.space().id, { archived: false });
    const byId = new Map(all.map((i) => [i.id, i]));
    const seen = Date.parse(str(this.profileItem(who)?.fields.seen)) || 0;
    const out: Alert[] = [];
    for (const i of all) {
      const by = str(i.fields.by);
      if (i.kind === "POST" || i.kind === "COMMENT") {
        if (by !== who && lines(i.fields.tags).includes(who)) out.push({ kind: "tagged", by, on: i.kind === "POST" ? i.id : str(i.fields.on), at: i.made });
      }
      if (i.kind === "COMMENT" && by !== who) {
        const post = byId.get(str(i.fields.on)), answered = str(i.fields.reply) ? byId.get(str(i.fields.reply)) : undefined;
        if (answered?.fields.by === who) out.push({ kind: "answered", by, on: str(i.fields.on), at: i.made });
        else if (post?.fields.by === who && !lines(i.fields.tags).includes(who)) out.push({ kind: "commented", by, on: post.id, at: i.made });
      }
      if (i.kind === "REACTION" && by !== who) {
        const on = byId.get(str(i.fields.on));
        if (on && on.fields.by === who) out.push({ kind: "reacted", by, on: on.kind === "POST" ? on.id : str(on.fields.on), at: i.made, face: str(i.fields.face) });
      }
      if (i.kind === "FRIEND" && i.state === "asked" && i.fields.to === who) out.push({ kind: "asked", by: str(i.fields.from), on: null, at: i.made });
    }
    const items = out.sort((a, b) => b.at.localeCompare(a.at)).map((a) => ({ ...a, unread: Date.parse(a.at) > seen }));
    return { unread: items.filter((a) => a.unread).length, items };
  }
  /** they have looked: everything until now is read */
  markSeen(who: Actor) {
    this.account(who);
    this.p.set(this.profileItem(who)!.id, "seen", new Date(this.now()).toISOString(), { actor: who });
  }

  /** every row, for the clock to read what changed (it keeps its own cursor) */
  happened(): Happened {
    const all = this.p.items(this.space().id, {}), t = (i: Item) => this.madeAt(i);
    const live = (k: string) => all.filter((i) => i.kind === k && !i.archived);
    return {
      posts: all.filter((i) => i.kind === "POST").map((i) => ({ id: i.id, by: str(i.fields.by), made: t(i), mark: str(i.fields.mark), about: str(i.fields.about), gone: i.archived,
                                                              tags: lines(i.fields.tags) })),
      comments: live("COMMENT").map((i) => ({ id: i.id, by: str(i.fields.by), on: str(i.fields.on), made: t(i), tags: lines(i.fields.tags) })),
      reactions: live("REACTION").map((i) => ({ id: i.id, by: str(i.fields.by), on: str(i.fields.on), face: str(i.fields.face), made: t(i) })),
      friends: live("FRIEND").map((i) => ({ id: i.id, from: str(i.fields.from), to: str(i.fields.to), state: i.state ?? "", made: t(i) })),
    };
  }
  /** who has a profile here: everyone the clock may think of */
  everyone(): Actor[] { return this.items("PROFILE").map((i) => str(i.fields.who)).filter(isActor); }

  /** what a person may do, as themselves (`admin`: may take anything down) */
  asPerson(me: Actor, b: Record<string, unknown>, admin: boolean) { return this.act(me, b, admin); }
  /** what a lane's daemon may do, as itself: the same, never more */
  asLane(lane: string, b: Record<string, unknown>) { return this.act(`lane:${lane}`, b, false); }
  private act(me: Actor, b: Record<string, unknown>, admin: boolean): unknown {
    switch (b.do) {
      case "profile": return this.setProfile(me, b);
      case "post": return { id: this.makePost(me, b, admin) };
      case "endorse": return { id: this.endorse(me, b) };
      case "comment": return { id: this.comment(me, b) };
      case "react": return this.react(me, b.on, b.face ?? null);
      case "remove": return this.remove(me, b.id, admin);
      case "befriend": return { id: this.befriend(me, b.to) };
      case "answer": return this.answer(me, b.id, b.yes);
      case "unfriend": return this.unfriend(me, b.to);
      case "seen": return this.markSeen(me);
      default: throw new Refused("SOCIAL takes: profile, post, endorse, comment, react, remove, befriend, answer, unfriend, seen.");
    }
  }
}
