// E-41: THE LOSSLESS CHECK, before E-11's cut-over: is everything Redmine holds in PRAXIS? It reads both and writes neither.
//
// It fails closed. Every value of every ticket Redmine gives is walked; one PRAXIS is not known to hold is MISSING, so a
// field Redmine gains later is found, not forgotten. It never uses the mirror's own comparison, which would agree with its
// own mistakes. What it reports is ids, counts and the names of fields, never a ticket's words.
import { type Item, type Praxis } from "./praxis.ts";
import { PROJECTS } from "./redmine.ts";
import { fieldName, FORM_NAME, kindName, stateName } from "./work.ts";
import { actorOf, type Get } from "./mirror.ts";

type Any = Record<string, any>;
/** one sort of thing: how many Redmine holds, and which are not in PRAXIS, or not the same there */
export type Sort = { held: number; missing: string[] };
export type Report = { sorts: Record<string, Sort>; /** in PRAXIS and no longer in Redmine */ extra: Record<string, string[]>; moved: string[]; lossless: boolean };

const AT_ONCE = 6;
/** the links a relation may be, as [from, type, to] of the two Redmine ids */
const LINKS: Record<string, (a: number, b: number) => [number, string, number]> = {
  relates: (a, b) => [a, "relates", b], blocks: (a, b) => [a, "blocks", b], precedes: (a, b) => [b, "follows", a], copied_to: (a, b) => [b, "made-from", a],
};
/** Redmine's way of saying nothing */
const empty = (v: unknown) => v === null || v === undefined || v === "" || v === false || v === 0 || (Array.isArray(v) && (!v.length || v.every((x) => x === "")));
/** worked out from something else that is checked */
const DERIVED = new Set(["total_estimated_hours", "total_spent_hours", "children", "is_closed"]);

async function pages<T>(get: Get, path: string, key: string): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; ; offset += 100) {
    const r = await get<Any>(`${path}${path.includes("?") ? "&" : "?"}limit=100&offset=${offset}`), got = r[key] as T[];
    out.push(...got);
    if (!got.length || offset + 100 >= (r.total_count ?? 0)) return out;
  }
}

/** Everything compared. Pull PRAXIS first and ask Redmine after: `asOf` is when the pull began, and a ticket changed since is
 *  only said to have moved. */
export async function compare(px: Praxis, get: Get, asOf: string): Promise<Report> {
  const sorts: Record<string, Sort> = {}, extra: Record<string, string[]> = {}, moved: string[] = [];
  const see = (sort: string, ok: boolean, where: string) => {
    const s = (sorts[sort] ??= { held: 0, missing: [] });
    s.held++;
    if (!ok) s.missing.push(where);
  };
  const over = (sort: string, where: string) => { (extra[sort] ??= []).push(where); };

  const byRedmine = new Map<number, Item>(), home = new Map<string, string>();
  for (const p of PROJECTS) {
    const s = px.spaces().find((x) => x.prefix === p.prefix && x.form?.name === FORM_NAME);
    see("project", !!s, p.ident);
    if (!s) continue;
    home.set(p.ident, s.id);
    for (const it of px.items(s.id, { archived: false })) {
      const id = it.fields.redmine;
      if (typeof id !== "number") over("item with no Redmine id", it.handle);
      else if (byRedmine.has(id)) over("item twice", it.handle);
      else byRedmine.set(id, it);
    }
  }

  const listed = new Map<number, string>();
  for (const p of PROJECTS)
    for (const i of await pages<Any>(get, `/issues.json?project_id=${p.ident}&subproject_id=!*&status_id=*&sort=id`, "issues")) listed.set(i.id, p.ident);
  for (const [id, it] of byRedmine) if (!listed.has(id)) over("ticket", it.handle);

  const ids = [...listed.keys()], issues: Any[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let k = next++; k < ids.length; k = next++)
      issues[k] = (await get<Any>(`/issues/${ids[k]}.json?include=journals,relations,attachments,watchers,changesets`)).issue;
  }));
  const fresh = new Set(issues.filter((i) => i.updated_on >= asOf).map((i) => i.id as number));
  const relations = new Map<number, Any>();

  for (const i of issues) {
    const custom = (name: string) => (i.custom_fields as Any[] | undefined)?.find((f) => f.name === name)?.value;
    const ticket = String(custom("Ticket") || `#${i.id}`), it = byRedmine.get(i.id);
    if (fresh.has(i.id)) { moved.push(ticket); continue; }
    see("ticket", !!it, ticket);
    for (const r of i.relations ?? []) relations.set(r.id, r);
    const f = it?.fields ?? {}, is = (name: string, ok: boolean) => see(name, !!it && ok, ticket);

    for (const [k, v] of Object.entries(i)) {
      switch (k) {
        case "id": case "relations": break;
        case "project": is(k, it?.home === home.get(listed.get(i.id)!)); break;
        case "tracker": is(k, f.tracker === v.name && it?.kind === kindName(v.name)); break;
        case "status": is(k, it?.state === stateName(v.name)); break;
        case "subject": is(k, v === it?.title || v === `${ticket} ${it?.title}`); break;
        case "description": if (!empty(v)) is(k, f.description === v); break;
        case "priority": is(k, f.priority === v.name); break;
        case "author": is(k, f.author === actorOf(v)); break;
        case "assigned_to": is(k, f.lane != null && v.name === `Lane ${f.lane}`); break;
        case "created_on": is(k, f.opened === v); break;
        case "updated_on": is(k, f.updated === v); break;
        case "closed_on": if (!empty(v)) is(k, f.closed === v); break;
        case "custom_fields":
          for (const c of v as Any[]) if (!empty(c.value)) {
            const had = f[fieldName(c.name)], want = Array.isArray(c.value) ? c.value.join(", ") : c.value;
            is(`field: ${c.name}`, c.name === "Ticket" ? it?.handle === want && had === want : had === want || (typeof had === "number" && had === Number(want)));
          }
          break;
        case "journals": {
          const notes = px.notes(it?.id ?? "").map((n) => JSON.stringify([n.at, n.actor, n.text]));
          for (const j of v as Any[]) {
            if (j.notes?.trim()) {
              const at = notes.indexOf(JSON.stringify([j.created_on, actorOf(j.user), j.notes]));
              is(j.private_notes ? "private note" : "note", at >= 0);
              if (at >= 0) notes.splice(at, 1);     // each note answers for one journal
            }
            for (const d of (j.details ?? []) as Any[]) is(`history: ${d.property === "cf" ? "custom field" : d.property === "attr" ? d.name : d.property}`, false);
          }
          if (notes.length) over("note", `${ticket} (${notes.length})`);
          break;
        }
        case "attachments": case "watchers": case "changesets":
          for (const _ of v as Any[]) is(k.slice(0, -1), false);
          break;
        default: if (!DERIVED.has(k) && !empty(v)) is(k, false);
      }
    }
  }

  // the relations, each once, and the links that answer to none
  const wanted = new Set<string>();
  for (const r of relations.values()) {
    const to = LINKS[r.relation_type]?.(r.issue_id, r.issue_to_id), a = to && byRedmine.get(to[0]), b = to && byRedmine.get(to[2]);
    const there = !!a && !!b && px.links(a.id, to![1]).some((l) => l.to === b.id);
    if (there) wanted.add(`${a!.id} ${to![1]} ${b!.id}`);
    see(`relation: ${r.relation_type}`, there && !r.delay, `#${r.issue_id} to #${r.issue_to_id}`);
  }
  for (const [id, it] of byRedmine)
    if (listed.has(id) && !fresh.has(id)) for (const l of px.links(it.id)) if (!wanted.has(`${it.id} ${l.type} ${l.to}`)) over("link", it.handle);

  // what a project holds beside its tickets: an answer refused is said, not taken for nothing
  for (const p of PROJECTS)
    for (const [path, key, sort] of [["versions", "versions", "version (a cycle)"], ["issue_categories", "issue_categories", "category"],
                                     ["wiki/index", "wiki_pages", "wiki page"], ["files", "files", "file"], ["news", "news", "news"], ["time_entries", "time_entries", "time entry"]]) {
      try { for (const x of await pages<Any>(get, `/projects/${p.ident}/${path}.json`, key)) see(sort, false, `${p.ident}: ${x.name ?? x.title ?? x.filename ?? x.id}`); }
      catch (e) {
        if (!/ 40[34] /.test((e as Error).message)) throw e;       // a part the project does not use, or this key may not see
        over("not readable with this key", `${p.ident}/${path}`);
      }
    }
  const lossless = !moved.length && Object.values(sorts).every((s) => !s.missing.length) && !Object.keys(extra).some((k) => k !== "not readable with this key");
  return { sorts, extra, moved, lossless };
}

/** the report, to read */
export function words(r: Report, most = 6): string {
  const some = (l: string[]) => l.slice(0, most).join(", ") + (l.length > most ? `, and ${l.length - most} more` : "");
  const rows = Object.entries(r.sorts).sort((a, b) => b[1].missing.length - a[1].missing.length || a[0].localeCompare(b[0]));
  return [
    ...rows.map(([k, s]) => `${s.missing.length ? "MISSING" : "kept   "}  ${k}: ${s.held - s.missing.length} of ${s.held}${s.missing.length ? ` -- ${some(s.missing)}` : ""}`),
    ...Object.entries(r.extra).map(([k, l]) => `${k.startsWith("not ") ? "UNSEEN " : "EXTRA  "}  ${k}: ${l.length} -- ${some(l)}`),
    ...(r.moved.length ? [`MOVED    ${r.moved.length} changed while this ran, so run it again -- ${some(r.moved)}`] : []),
    r.lossless ? "Nothing is missing." : "Not lossless yet.",
  ].join("\n");
}
