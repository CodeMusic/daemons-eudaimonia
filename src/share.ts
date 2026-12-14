// THE MANIFOLD WORKSPACE's sharing (d-Suite stage 3.4; spec section 5): ONE function decides who may open a thing, and every
// workspace route asks it. A thing is shared with: only its maker; people and daemons by name; a Field; an employer;
// everyone signed in; or a public link. A public link is a person's to give; a daemon's thing goes public only by an
// admin (the user's yes, asked in WAITING ON YOU). An admin opens everything. Every word DRAFT.

/** who is asking: their actor ("person:rowan", "agent:game"), whether an admin, their Fields and employers */
export type Viewer = { actor: string; admin: boolean; fields: readonly string[]; employers: readonly string[] } | null;

export type Share = {
  /** everyone signed in */ everyone: boolean;
  /** anyone with the link, signed in or not */ public: boolean;
  /** people and daemons, by actor */ actors: string[];
  /** Fields, by id (WORLDS) */ fields: string[];
  /** employers, by id (manifold, callow) */ employers: string[];
  /** of those who may open it, who may also edit it (by actor); the rest read, comment and suggest */ editors: string[];
};

export const ONLY_ME: Share = { everyone: false, public: false, actors: [], fields: [], employers: [], editors: [] };

export type Thing = { maker: string; share: Share };

const isPerson = (actor: string) => actor.startsWith("person:");
const list = (v: unknown, most = 50): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z]+:?[\w .@-]{1,60}$/i.test(x)))].slice(0, most) : [];

/** a share as asked for, made safe: unknown keys dropped, lists of names only */
export function shareOf(v: unknown): Share {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { everyone: o.everyone === true, public: o.public === true, actors: list(o.actors), fields: list(o.fields), employers: list(o.employers), editors: list(o.editors) };
}

/** THE one question: may this viewer open this thing? */
export function mayOpen(v: Viewer, t: Thing): boolean {
  if (t.share.public) return true;
  if (!v) return false;
  if (v.admin || v.actor === t.maker) return true;
  const s = t.share;
  return s.everyone || s.actors.includes(v.actor) || s.fields.some((f) => v.fields.includes(f)) || s.employers.some((e) => v.employers.includes(e));
}

/** may they change it? Its maker, an admin, or an editor it is shared with (a visitor never) */
export function mayEdit(v: Viewer, t: Thing): boolean {
  if (!v || !mayOpen(v, t)) return false;
  return v.admin || v.actor === t.maker || t.share.editors.includes(v.actor);
}

/** may they choose who it is shared with? Its maker or an admin */
export const mayShare = (v: Viewer, t: Thing) => !!v && (v.admin || v.actor === t.maker);

/** why a share cannot be set as asked, or null. A public link is a person's; a daemon's thing goes public by an admin. */
export function refuseShare(v: Viewer, t: Thing, next: Share): string | null {
  if (!mayShare(v, t)) return "Only its maker or an admin chooses who it is shared with.";
  if (next.public && !t.share.public && !isPerson(t.maker) && !v!.admin) return "A daemon's thing goes public only on the project lead's yes.";
  if (next.public && !t.share.public && !isPerson(v!.actor) && !v!.admin) return "A public link is a person's to give.";
  return null;
}

/** the employers a viewer works for (the daemon apps, stage 2): every lane's daemon is MANIFOLD's, and CALLOW SCHOOL's too
 *  when it holds a job there. A person works for no employer here: they open a thing shared with one only as its maker,
 *  by name, by Field, or as an admin. */
export function employersOf(kind: string, otherJobs: readonly string[] = []): string[] {
  return kind === "agent" ? [...new Set(["manifold", ...otherJobs])] : [];
}
