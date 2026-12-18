// THE MANIFOLD WORKSPACE's sharing (d-Suite stage 3.4; spec section 5): ONE function decides who may open a thing, and every
// workspace route asks it. A thing is shared with: only its maker; people and daemons by name; a Field; a band (E-132); an
// employer; the org, which is everyone signed in; or a public link. A public link is a person's to give; a daemon's thing goes public only by an
// admin (the user's yes, asked in WAITING ON YOU). An admin opens everything. Every word DRAFT.

import { Refused } from "./accounts.ts";

/** who is asking: their actor ("person:rowan", "agent:game"), whether an admin, their Fields, bands and employers */
export type Viewer = { actor: string; admin: boolean; fields: readonly string[]; bands: readonly string[]; employers: readonly string[] } | null;

export type Share = {
  /** everyone signed in */ everyone: boolean;
  /** anyone with the link, signed in or not */ public: boolean;
  /** people and daemons, by actor */ actors: string[];
  /** Fields, by id (field-1) */ fields: string[];
  /** bands, by id (band-1) */ bands: string[];
  /** employers, by id (manifold, callow) */ employers: string[];
  /** of those it is shared with, who may also edit it: an actor, "everyone", "field:field-1", "band:band-1" or
   *  "employer:manifold"; the rest read, comment and suggest */ editors: string[];
};

export const ONLY_ME: Share = { everyone: false, public: false, actors: [], fields: [], bands: [], employers: [], editors: [] };

export type Thing = { maker: string; share: Share };

const isPerson = (actor: string) => actor.startsWith("person:");
const list = (v: unknown, most = 50): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z]+:?[\w .@-]{1,60}$/i.test(x)))].slice(0, most) : [];

/** a share as asked for, made safe: unknown keys dropped, lists of names only */
export function shareOf(v: unknown): Share {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { everyone: o.everyone === true, public: o.public === true, actors: list(o.actors), fields: list(o.fields), bands: list(o.bands), employers: list(o.employers), editors: list(o.editors) };
}

/** THE one question: may this viewer open this thing? */
export function mayOpen(v: Viewer, t: Thing): boolean {
  if (t.share.public) return true;
  if (!v) return false;
  if (v.admin || v.actor === t.maker) return true;
  return reaches(v, t.share).length > 0;
}

/** one line of a share: who it names, and whether they may edit */
export type Way = { kind: "actor" | "field" | "band" | "employer" | "org" | "public"; id: string; edit: boolean };
/** a share, line by line */
export function waysOf(s: Share): Way[] {
  const may = (key: string) => s.editors.includes(key);
  return [...s.actors.map((id): Way => ({ kind: "actor", id, edit: may(id) })), ...s.fields.map((id): Way => ({ kind: "field", id, edit: may(`field:${id}`) })),
          ...s.bands.map((id): Way => ({ kind: "band", id, edit: may(`band:${id}`) })), ...s.employers.map((id): Way => ({ kind: "employer", id, edit: may(`employer:${id}`) })),
          ...(s.everyone ? [{ kind: "org", id: "", edit: may("everyone") } as Way] : []), ...(s.public ? [{ kind: "public", id: "", edit: false } as Way] : [])];
}
/** the lines of a share that reach this viewer: how it came to be shared with them */
export function reaches(v: Viewer, s: Share): Way[] {
  if (!v) return waysOf(s).filter((w) => w.kind === "public");
  return waysOf(s).filter((w) => w.kind === "actor" ? w.id === v.actor : w.kind === "field" ? v.fields.includes(w.id) : w.kind === "band" ? v.bands.includes(w.id)
    : w.kind === "employer" ? v.employers.includes(w.id) : true);
}

/** YOURS or SHARED (E-132): is it theirs; if not, how it reached them (nothing: an admin sees it, and nobody shared it with
 *  them); and, to one who may share it, who it is shared with */
export type Standing = { yours: boolean; via: Way[]; with: Way[] };
export function standing(v: Viewer, t: Thing): Standing {
  const yours = !!v && v.actor === t.maker;
  return { yours, via: yours ? [] : reaches(v, t.share), with: mayShare(v, t) ? waysOf(t.share) : [] };
}

/** may they change it? Its maker, an admin, or an editor it is shared with (a visitor never) */
export function mayEdit(v: Viewer, t: Thing): boolean {
  if (!v || !mayOpen(v, t)) return false;
  return v.admin || v.actor === t.maker || t.share.editors.includes(v.actor) || reaches(v, t.share).some((w) => w.edit);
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

/** a share as someone wrote it, its Fields and bands by name or id, kept by id: a name is changed on THE COMPANY page. An
 *  id that is gone stays as it was; a name that is none of them is refused. */
export function placed(v: unknown, org: { bands: readonly { id: string; name: string }[]; fields: readonly { id: string; name: string }[] }): Share {
  const s = shareOf(v);
  const idOf = (what: "Field" | "band", x: string) => {
    const all = what === "Field" ? org.fields : org.bands, hit = all.find((f) => f.id === x) ?? all.find((f) => f.name.toLowerCase() === x.toLowerCase());
    if (hit) return hit.id;
    if (/^(field|band)-\d+$/.test(x)) return x;
    throw new Refused(`No ${what} is called ${x}.`);
  };
  const each = (what: "Field" | "band", xs: string[]) => [...new Set(xs.map((x) => idOf(what, x)))];
  return { ...s, fields: each("Field", s.fields), bands: each("band", s.bands),
           editors: [...new Set(s.editors.map((e) => e.startsWith("field:") ? `field:${idOf("Field", e.slice(6))}` : e.startsWith("band:") ? `band:${idOf("band", e.slice(5))}` : e))] };
}

/** the employers a viewer works for (the daemon apps, stage 2): every lane's daemon is MANIFOLD's, and CALLOW SCHOOL's too
 *  when it holds a job there. A person works for no employer here: they open a thing shared with one only as its maker,
 *  by name, by Field, or as an admin. */
export function employersOf(kind: string, otherJobs: readonly string[] = []): string[] {
  return kind === "agent" ? [...new Set(["manifold", ...otherJobs])] : [];
}
