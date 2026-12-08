// E-41: THE LOSSLESS CHECK, before E-11's cut-over: is everything Redmine holds in PRAXIS? It reads both and writes neither.
//
// It fails closed. Every value of every ticket Redmine gives is walked; one PRAXIS is not known to hold is MISSING, so a
// field Redmine gains later is found, not forgotten. It never uses the mirror's own comparison, which would agree with its
// own mistakes. What it reports is ids, counts and the names of fields, never a ticket's words.
import { type Item, type Praxis } from "./praxis.ts";
import { PROJECTS } from "./redmine.ts";
import { fieldName, FORM_NAME, kindName, stateName } from "./work.ts";
import { actorOf, SHELF, shelved, WHOLE, type Get } from "./mirror.ts";

type Any = Record<string, any>;
/** one sort of thing: how many Redmine holds, and which are not in PRAXIS, or not the same there */
export type Sort = { held: number; missing: string[] };
export type Report = { sorts: Record<string, Sort>; /** in PRAXIS and no longer in Redmine */ extra: Record<string, string[]>;
                       /** what could not be looked at, so cannot be said to be kept */ unseen: string[]; moved: string[]; lossless: boolean };

const AT_ONCE = 6;
/** the links a relation may be, as [from, type, to] of the two Redmine ids */
const LINKS: Record<string, (a: number, b: number) => [number, string, number]> = {
  relates: (a, b) => [a, "relates", b], blocks: (a, b) => [a, "blocks", b], precedes: (a, b) => [b, "follows", a], copied_to: (a, b) => [b, "made-from", a],
};
/** Redmine's way of saying nothing */
const empty = (v: unknown) => v === null || v === undefined || v === "" || v === false || v === 0 || (Array.isArray(v) && (!v.length || v.every((x) => x === "")));
/** worked out from something else that is checked */
const DERIVED = new Set(["total_estimated_hours", "total_spent_hours", "children", "is_closed"]);
/** the fields every mirrored ticket has a value in, each compared by itself */
const ALWAYS = new Set(["priority", "author", "tracker", "redmine", "opened", "updated"]);
/** what a journal is made of, each compared below */
const JOURNAL = new Set(["id", "user", "notes", "created_on", "private_notes", "details"]);
const history = (d: Any) => `history: ${d.property === "cf" ? "custom field" : d.property === "attr" ? d.name : d.property}`;
/** the same, whatever order their keys came in */
const alike = (a: unknown, b: unknown): boolean => a === b || (!!a && !!b && typeof a === "object" && typeof b === "object" && Array.isArray(a) === Array.isArray(b)
  && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => alike((a as Any)[k], (b as Any)[k])));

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
export async function compare(px: Praxis, get: Get, asOf: string, o: { /** an admin has looked: there are none */ noPrivateNotes?: boolean } = {}): Promise<Report> {
  const sorts: Record<string, Sort> = {}, extra: Record<string, string[]> = {}, moved: string[] = [], unseen: string[] = [];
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

  const shelf = px.spaces().find((s) => s.prefix === SHELF && s.form?.name === SHELF);
  const onShelf = shelf ? px.items(shelf.id, { archived: false }) : [];
  const kept = (kind: string, id: number) => onShelf.filter((x) => x.kind === kind && x.fields.redmine === id);

  const listed = new Map<number, string>();
  for (const p of PROJECTS)
    for (const i of await pages<Any>(get, `/issues.json?project_id=${p.ident}&subproject_id=!*&status_id=*&sort=id`, "issues")) listed.set(i.id, p.ident);
  for (const [id, it] of byRedmine) if (!listed.has(id)) over("ticket", it.handle);

  const ids = [...listed.keys()], issues: Any[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let k = next++; k < ids.length; k = next++)
      issues[k] = (await get<Any>(`/issues/${ids[k]}.json?include=${WHOLE}`)).issue;
  }));
  const fresh = new Set(issues.filter((i) => i.updated_on >= asOf).map((i) => i.id as number));
  const relations = new Map<number, Any>(), people = new Map<string, string>();
  const person = (u: Any | undefined) => { const a = u && actorOf(u as { id: number; name: string }); if (a?.startsWith("redmine:")) people.set(a, u!.name); };

  for (const i of issues) {
    const custom = (name: string) => (i.custom_fields as Any[] | undefined)?.find((f) => f.name === name)?.value;
    const ticket = String(custom("Ticket") || `#${i.id}`), it = byRedmine.get(i.id);
    if (fresh.has(i.id)) { moved.push(ticket); continue; }
    const past = kept("history", i.id), was = past.length === 1 ? (JSON.parse(String(past[0].fields.whole)) as Any[]) : [];
    const changed = ((i.journals ?? []) as Any[]).filter((j) => j.details?.length);
    for (const j of changed) {
      const w = was.find((x) => x.id === j.id);
      for (const d of j.details as Any[])
        see(history(d), !!w && w.created_on === j.created_on && alike(w.user, j.user) && w.details.length === j.details.length && w.details.some((x: Any) => alike(x, d)), ticket);
    }
    if (past.length > 1 || was.length !== changed.length && past.length) over("history", ticket);
    const odd = !it && kept("ticket", i.id);
    if (odd && odd.length === 1) {       // not a plain number: kept whole, so compared whole, but for its change history
      see("ticket", alike(JSON.parse(String(odd[0].fields.whole)), JSON.parse(shelved(i))), ticket);
      continue;
    }
    see("ticket", !!it, ticket);
    for (const r of i.relations ?? []) relations.set(r.id, r);
    const f = it?.fields ?? {}, is = (name: string, ok: boolean) => see(name, !!it && ok, ticket);

    // what Redmine has emptied, or no longer gives a ticket at all, PRAXIS holds nothing of either
    const given = new Set((i.custom_fields as Any[] | undefined ?? []).filter((c) => !empty(c.value)).map((c) => fieldName(c.name)));
    if (i.fixed_version) given.add("cycle");
    if (!empty(i.start_date)) given.add("start");
    if (i.assigned_to) given.add("lane");
    if (!empty(i.description)) given.add("description");
    if (!empty(i.closed_on)) given.add("closed");
    for (const [k, v] of Object.entries(f)) if (!given.has(k) && !ALWAYS.has(k) && !empty(v)) over(`value: ${k}`, ticket);
    if (it && !empty(it.due)) over("value: due", ticket);

    for (const [k, v] of Object.entries(i)) {
      switch (k) {
        case "id": case "relations": break;
        case "project": is(k, it?.home === home.get(listed.get(i.id)!)); break;
        case "tracker": is(k, f.tracker === v.name && it?.kind === kindName(v.name)); break;
        case "status": is(k, it?.state === stateName(v.name)); break;
        case "subject": is(k, v === it?.title || v === `${ticket} ${it?.title}`); break;
        case "description": if (!empty(v)) is(k, f.description === v); break;
        case "priority": is(k, f.priority === v.name); break;
        case "author": person(v); is(k, f.author === actorOf(v)); break;
        case "assigned_to": is(k, f.lane != null && v.name === `Lane ${f.lane}`); break;
        case "created_on": is(k, f.opened === v); break;
        case "updated_on": is(k, f.updated === v); break;
        case "closed_on": if (!empty(v)) is(k, f.closed === v); break;
        case "fixed_version": is(k, f.cycle === v.name); break;
        case "start_date": if (!empty(v)) is(k, f.start === v); break;
        case "custom_fields":
          for (const c of v as Any[]) if (!empty(c.value)) {
            const had = f[fieldName(c.name)], want = Array.isArray(c.value) ? c.value.join(", ") : c.value;
            is(`field: ${c.name}`, c.name === "Ticket" ? it?.handle === want && had === want : had === want || (typeof had === "number" && had === Number(want)));
          }
          break;
        case "journals": {
          const notes = px.notes(it?.id ?? "").map((n) => JSON.stringify([n.at, n.actor, n.text]));
          for (const j of v as Any[]) {
            person(j.user);
            for (const [name, x] of Object.entries(j)) if (!JOURNAL.has(name) && !empty(x) && !(name === "updated_on" && x === j.created_on)) is(`note's ${name}`, false);
            if (j.notes?.trim()) {
              const at = notes.indexOf(JSON.stringify([j.created_on, actorOf(j.user), j.notes]));
              is(j.private_notes ? "private note" : "note", at >= 0 && !j.private_notes);   // PRAXIS's notes are all plain
              if (at >= 0) notes.splice(at, 1);     // each note answers for one journal
            }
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

  for (const [a] of people) see("person's name", false, a);      // PRAXIS keeps their number only

  // what a project holds beside its tickets. A part switched off holds nothing to see; one that is on and refused is UNSEEN.
  for (const p of PROJECTS) {
    const on = new Set(((await get<Any>(`/projects/${p.ident}.json?include=enabled_modules`)).project.enabled_modules as Any[] | undefined)?.map((m) => m.name));
    for (const [module, path, key, sort] of [["issue_tracking", "versions", "versions", "version (a cycle)"], ["issue_tracking", "issue_categories", "issue_categories", "category"],
                                             ["wiki", "wiki/index", "wiki_pages", "wiki page"], ["files", "files", "files", "file"], ["news", "news", "news", "news"],
                                             ["documents", "documents", "documents", "document"], ["boards", "boards", "boards", "forum"], ["time_tracking", "time_entries", "time_entries", "time entry"]]) {
      if (!on.has(module)) { if (module === "issue_tracking") unseen.push(`${p.ident}/${path}`); continue; }
      try { for (const x of await pages<Any>(get, `/projects/${p.ident}/${path}.json`, key)) {
        const has = path === "versions" ? kept("cycle", x.id) : [];
        see(sort, has.length === 1 && has[0].fields.project === p.ident && alike(JSON.parse(String(has[0].fields.whole)), x), `${p.ident} #${x.id ?? "?"}`);
      } }
      catch (e) { if (!/ answered 40[346] /.test((e as Error).message)) throw e; unseen.push(`${p.ident}/${path}`); }
    }
  }
  // a private note another wrote is left out of a ticket, without a word, for a key that may not read it
  const me = (await get<Any>("/users/current.json?include=memberships")).user, mine = new Map<number, number[]>();
  for (const m of (me.memberships ?? []) as Any[]) mine.set(m.project.id, m.roles.map((x: Any) => x.id));
  const may = new Map<number, boolean>();
  for (const p of PROJECTS) {
    const roles = mine.get((await get<Any>(`/projects/${p.ident}.json`)).project.id) ?? [];
    for (const id of roles) if (!may.has(id)) may.set(id, ((await get<Any>(`/roles/${id}.json`)).role.permissions as string[]).includes("view_private_notes"));
    if (!o.noPrivateNotes && !me.admin && !roles.some((id) => may.get(id))) unseen.push(`${p.ident}'s private notes`);
  }
  const lossless = issues.length > 0 && !moved.length && !unseen.length && !Object.keys(extra).length && Object.values(sorts).every((x) => !x.missing.length);
  return { sorts, extra, unseen, moved, lossless };
}

/** the report, to read */
export function words(r: Report, most = 6): string {
  const some = (l: string[]) => l.slice(0, most).join(", ") + (l.length > most ? `, and ${l.length - most} more` : "");
  const rows = Object.entries(r.sorts).sort((a, b) => b[1].missing.length - a[1].missing.length || a[0].localeCompare(b[0]));
  return [
    ...rows.map(([k, s]) => `${s.missing.length ? "MISSING" : "kept   "}  ${k}: ${s.held - s.missing.length} of ${s.held}${s.missing.length ? ` -- ${some(s.missing)}` : ""}`),
    ...Object.entries(r.extra).map(([k, l]) => `EXTRA    ${k}: ${l.length} -- ${some(l)}`),
    ...(r.unseen.length ? [`UNSEEN   not readable with this key: ${r.unseen.join(", ")}`] : []),
    ...(r.moved.length ? [`MOVED    ${r.moved.length} changed while this ran, so run it again -- ${some(r.moved)}`] : []),
    r.lossless ? "Nothing is missing." : "Not lossless yet.",
  ].join("\n");
}
