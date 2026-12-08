// E-41: the lossless check, against a made-up Redmine: what the mirror brings is kept, and whatever it does not is said.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { compare, words } from "../src/lossless.ts";
import { Mirror, MIRROR, type Get } from "../src/mirror.ts";

type Any = Record<string, any>;
const IDS: Record<string, number> = { daemons: 2, companion: 3, eudaimonia: 4, embodied: 5 };
const LATER = "2027-01-01T00:00:00Z";
const ticket = (id: number, key: string, more: Any = {}): Any => ({
  id, subject: `${key} A title`, description: "Words.", project: { id: 2, name: "DAEMONS" }, tracker: { id: 1, name: "Job" }, status: { id: 1, name: "Backlog", is_closed: false },
  priority: { id: 2, name: "Normal" }, author: { id: 1, name: "Claude sessions" }, assigned_to: { id: 10, name: "Lane game" }, done_ratio: 0, is_private: false, due_date: null,
  custom_fields: [{ id: 1, name: "Ticket", value: key }, { id: 3, name: "Order", value: "4" }, { id: 9, name: "Where", value: "" }],
  created_on: "2026-11-01T00:00:00Z", updated_on: "2026-11-02T00:00:00Z", closed_on: null, journals: [], relations: [], attachments: [], watchers: [], ...more });
const note = (id: number, notes: string, more: Any = {}) => ({ id, user: { id: 10, name: "Lane game" }, notes, created_on: "2026-11-02T00:00:00Z", details: [], ...more });

const redmine = (issues: Any[], versions: Any[] = [], permissions = ["view_private_notes"], modules = ["issue_tracking"]): Get => async <T>(path: string) => {
  const u = new URL("http://redmine" + path), one = /^\/issues\/(\d+)\.json$/.exec(u.pathname);
  if (u.pathname === "/trackers.json") return { trackers: [{ name: "Job" }] } as T;
  if (u.pathname === "/issue_statuses.json") return { issue_statuses: [{ name: "Backlog" }, { name: "In progress" }, { name: "Closed", is_closed: true }] } as T;
  if (one) return { issue: structuredClone(issues.find((i) => i.id === Number(one[1]))) } as T;
  if (u.pathname === "/issues.json") {
    const l = issues.filter((i) => i.project.id === IDS[u.searchParams.get("project_id")!]);
    return { issues: structuredClone(l), total_count: l.length } as T;
  }
  const project = /^\/projects\/([a-z]+)\.json$/.exec(u.pathname);
  if (project) return { project: { id: IDS[project[1]], enabled_modules: modules.map((name) => ({ name })) } } as T;
  if (u.pathname === "/users/current.json") return { user: { memberships: Object.values(IDS).map((id) => ({ project: { id }, roles: [{ id: 4 }] })) } } as T;
  if (u.pathname === "/roles/4.json") return { role: { permissions } } as T;
  if (/issue_categories\.json$/.test(u.pathname)) return { issue_categories: [] } as T;
  if (u.pathname === "/projects/daemons/versions.json") return { versions } as T;
  if (/versions\.json$/.test(u.pathname)) return { versions: [] } as T;
  throw new Error(`Redmine answered 403 to ${u.pathname}`);
};
async function mirrored(issues: Any[], versions: Any[] = []) {
  const p = new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: MIRROR });
  await new Mirror(p, redmine(issues, versions)).run({ whole: true });
  return p;
}
const short = (r: Awaited<ReturnType<typeof compare>>) => Object.entries(r.sorts).filter(([, s]) => s.missing.length).map(([k]) => k).sort();

test("what the mirror brings is all kept", async () => {
  const a = ticket(1, "T-1", { journals: [note(1, "Said once."), note(2, "Said twice.", { id: 2 })] }), b = ticket(2, "T-2");
  a.relations = b.relations = [{ id: 1, issue_id: 1, issue_to_id: 2, relation_type: "precedes", delay: null }];
  const r = await compare(await mirrored([a, b]), redmine([a, b]), LATER);
  assert.deepEqual(short(r), []);
  assert.deepEqual([r.sorts.ticket.held, r.sorts.note.held, r.sorts["relation: precedes"].held], [2, 2, 1]);
  assert.equal(r.lossless, true);
  assert.match(words(r), /Nothing is missing\.$/);
});

test("anything the mirror does not bring is missing, a thing Redmine never said before too", async () => {
  const a = ticket(1, "T-1", { fixed_version: { id: 1, name: "R1C1F" }, due_date: "2026-12-01", something_new: { id: 3 }, attachments: [{ id: 1 }], watchers: [{ id: 1 }],
                               journals: [note(1, "", { details: [{ property: "attr", name: "status_id", old_value: "1", new_value: "2" }] })] });
  const r = await compare(await mirrored([a, ticket(2, "T-2a")]), redmine([a, ticket(2, "T-2a", { description: "Others." })], [{ id: 1, name: "R1C1F" }]), LATER);
  for (const k of ["due_date", "something_new", "attachment", "watcher", "version (a cycle)", "ticket"]) assert.ok(short(r).includes(k), k);
  assert.deepEqual(r.sorts.ticket.missing, ["T-2a"]);
  assert.equal(r.lossless, false);
});

test("a value that differs is missing, even the same note said once for two", async () => {
  const a = ticket(1, "T-1", { journals: [note(1, "Same."), note(2, "Same.")] });
  const p = await mirrored([a]);
  const b = { ...a, subject: "T-1 Another", status: { id: 2, name: "In progress" }, assigned_to: { id: 3, name: "Someone" }, custom_fields: [...a.custom_fields.slice(0, 1), { id: 3, name: "Order", value: "5" }] };
  assert.deepEqual(short(await compare(p, redmine([b]), LATER)), ["assigned_to", "field: Order", "note", "status", "subject"]);
});

test("what Redmine no longer holds is extra, and what changed since the pull is only said to have moved", async () => {
  const a = ticket(1, "T-1", { journals: [note(1, "Taken back.")] }), b = ticket(2, "T-2"), c = ticket(3, "T-3", { updated_on: "2026-12-08T00:00:00Z" });
  a.relations = [{ id: 1, issue_id: 1, issue_to_id: 2, relation_type: "relates", delay: null }];
  const p = await mirrored([a, b]);
  const r = await compare(p, redmine([{ ...a, journals: [], relations: [] }, c]), "2026-12-08T00:00:00Z");
  assert.deepEqual([r.extra.ticket, r.extra.note, r.extra.link, r.moved], [["T-2"], ["T-1 (1)"], ["T-1"], ["T-3"]]);
  assert.deepEqual(short(r), []);
  assert.equal(r.lossless, false);
});

test("Redmine out of reach is an error, never an empty answer", async () => {
  const down: Get = async (path) => { if (/versions/.test(path)) throw new Error("Redmine answered 500 to it"); return redmine([])(path); };
  await assert.rejects(compare(await mirrored([]), down, LATER), /500/);
});

test("what Redmine has emptied is not still said by PRAXIS", async () => {
  const a = ticket(1, "T-1", { custom_fields: [{ id: 1, name: "Ticket", value: "T-1" }, { id: 9, name: "Where", value: "Somewhere" }] });
  const p = await mirrored([a]);
  const { assigned_to: _, ...b }: Any = { ...a, description: "", custom_fields: a.custom_fields.slice(0, 1) };
  const r = await compare(p, redmine([b]), LATER);
  assert.deepEqual(Object.keys(r.extra).sort(), ["value: description", "value: lane", "value: where"]);
  assert.equal(r.lossless, false);
});

test("a journal's own flags, and a person's name, are not kept by PRAXIS, and it says so", async () => {
  const a = ticket(1, "T-1", { author: { id: 7, name: "Someone" }, journals: [note(1, "Between us.", { private_notes: true }), note(2, "Plain.", { updated_on: LATER })] });
  const r = await compare(await mirrored([a]), redmine([a]), LATER);
  assert.deepEqual(short(r), ["note's updated_on", "person's name", "private note"]);
  assert.doesNotMatch(words(r), /Someone|Between/);
});

test("what could not be looked at is never called kept", async () => {
  const a = ticket(1, "T-1"), p = await mirrored([a]);
  assert.deepEqual((await compare(p, redmine([a], [], []), LATER)).unseen.length, 4);
  const r = await compare(p, redmine([a], [], undefined, ["issue_tracking", "wiki"]), LATER);
  assert.deepEqual(r.unseen[0], "daemons/wiki/index");
  assert.equal(r.lossless, false);
  assert.equal((await compare(await mirrored([]), redmine([]), LATER)).lossless, false);   // no tickets at all is not a pass
});

test("a cycle, a ticket's place in it and its first day, and a ticket whose id is not a plain number, are all kept", async () => {
  const cycles = [{ id: 1, name: "R1C1F", due_date: "2026-12-06" }], a = ticket(1, "T-1", { fixed_version: { id: 1, name: "R1C1F" }, start_date: "2026-11-01" });
  const odd = ticket(2, "T-2a", { journals: [note(1, "Words.", { details: [{ property: "attr", name: "status_id", old_value: "1", new_value: "a secret" }] })] });
  const p = await mirrored([a, odd], cycles), past = new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: MIRROR });
  assert.deepEqual(short(await compare(p, redmine([a, odd], cycles), LATER, { past })), ["history: status_id"]);   // not kept yet, and it says so
  await new Mirror(p, redmine([a, odd], cycles), { past }).run({ whole: true });
  const r = await compare(p, redmine([a, odd], cycles), LATER, { past });
  assert.deepEqual(short(r), []);
  assert.deepEqual(short(await compare(p, redmine([a, { ...odd, journals: [{ ...odd.journals[0], details: [{ property: "attr", name: "status_id", old_value: "1", new_value: "3" }] }] }], cycles), LATER, { past })), ["history: status_id"]);
  const tickets = p.spaces().find((s) => s.prefix === "T")!;
  assert.deepEqual(p.items(tickets.id).map((i) => [i.handle, i.fields.cycle, i.fields.start]), [["T-1", "R1C1F", "2026-11-01"]]);   // the odd one took no number of theirs
  // the history is kept apart, and nowhere a replica or a page reads
  assert.match(JSON.stringify(past.spaces().flatMap((x) => past.items(x.id, { archived: false }))), /a secret/);
  assert.doesNotMatch(JSON.stringify(p.missing({})), /a secret/);
  // again: nothing is made twice, and what leaves its cycle leaves it here
  const { fixed_version: _, ...left }: Any = a;
  const ran = await new Mirror(p, redmine([{ ...left, updated_on: "2026-11-03T00:00:00Z" }, odd], [{ ...cycles[0], due_date: "2026-12-07" }]), { past }).run({ whole: true });
  assert.deepEqual([ran.made, ran.changed], [0, 2]);
  assert.equal(p.numbered(tickets.id, 1)!.fields.cycle ?? null, null);
});

test("a relation made without marking its tickets changed is brought by a whole run, and a field a ticket loses is emptied", async () => {
  const a = ticket(1, "T-1", { custom_fields: [{ id: 1, name: "Ticket", value: "T-1" }, { id: 9, name: "Where", value: "Here" }] }), b = ticket(2, "T-2"), p = await mirrored([a, b]);
  const now = [{ ...a, custom_fields: a.custom_fields.slice(0, 1), relations: [{ id: 1, issue_id: 1, issue_to_id: 2, relation_type: "relates", delay: null }] }, b];
  await new Mirror(p, redmine(now)).run();
  assert.equal((await compare(p, redmine(now), LATER)).lossless, false);
  await new Mirror(p, redmine(now)).run({ whole: true });
  assert.equal((await compare(p, redmine(now), LATER)).lossless, true);
});
