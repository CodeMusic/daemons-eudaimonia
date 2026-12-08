// E-11: THE WAY BACK. If the switch goes wrong before Redmine is retired: what the door took since the switch, put into Redmine.
//   node src/door_back.ts DOOR_URL REDMINE_URL SINCE            says what it would do, and changes nothing
//   node src/door_back.ts DOOR_URL REDMINE_URL SINCE --write    does it
// SINCE is the moment of the switch (data/praxis/cutover's first line). Keys are ~/.redmine.env's (or $REDMINE_ENV): each note goes
// back as the lane that wrote it, and with any of those lanes' keys missing here nothing is written. Each note is marked with its own
// time, so run twice it adds nothing twice. Stop the door's changes first; the mirror starts again only once this says 0 changes, 0 failed.
// What going back costs: a note since the switch shows twice in PRAXIS (its own, and the marked copy the mirror brings); a ticket
// opened or closed since gets the day it was put back; its changes arrive as one, the sessions'. Relations are not taken back.
// A note taken back for good (unsay) that Redmine still has comes back with it.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { OURS } from "./mirror.ts";
import { PROJECTS } from "./redmine.ts";

type Any = Record<string, any>;
const [door, redmine, since] = process.argv.slice(2), write = process.argv.includes("--write");
if (!door || !redmine || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(since ?? "")) { console.error("door_back: DOOR_URL REDMINE_URL SINCE [--write]"); process.exit(64); }
const from = since.slice(0, 19) + "Z", keys = new Map<string, string>();
for (const l of readFileSync(process.env.REDMINE_ENV || join(homedir(), ".redmine.env"), "utf8").split("\n")) {
  const m = /^\s*(?:export\s+)?REDMINE_(?:KEY_([A-Z0-9_]+)|API_KEY)\s*=\s*["']?([^"'\s]+)/.exec(l);
  if (m) keys.set(m[1] ? m[1].toLowerCase().replace(/_/g, "-") : "", m[2]);
}
const sessions = keys.get("") ?? "";
async function call<T = Any>(base: string, method: string, path: string, body?: unknown, key = sessions): Promise<T> {
  const r = await fetch(base.replace(/\/+$/, "") + path, { method, headers: { "X-Redmine-API-Key": key, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return (t.trim() ? JSON.parse(t) : {}) as T;
}
const pages = async (base: string, q: string) => {
  const out: Any[] = [];
  for (let offset = 0, total = 1; offset < total; offset += 100) { const r = await call(base, "GET", `/issues.json?${q}&limit=100&offset=${offset}`); out.push(...r.issues); total = r.total_count; }
  return out;
};
const ticketOf = (i: Any) => i.custom_fields.find((f: Any) => f.name === "Ticket")?.value as string;
const mark = (at: string) => `(PRAXIS, ${at})`;

let did = 0, failed = 0;
const act = async (what: string, f: () => Promise<unknown>) => {
  did++;
  console.log(`${write ? "" : "would: "}${what}`);
  if (write) try { await f(); } catch (e) { failed++; console.error(`  FAILED: ${(e as Error).message}`); }
};
type Work = { p: (typeof PROJECTS)[number]; mine: Map<string, Any>; moved: { i: Any; t: string; notes: Any[] }[] };
const work: Work[] = [], stop: string[] = [], writers = new Set<string>();
for (const p of PROJECTS) {   // all of it read, and refused, before any of it is written
  const mine = new Map((await pages(redmine, `project_id=${p.ident}&status_id=*&sort=id`)).map((i) => [ticketOf(i), i]));
  const moved: Work["moved"] = [];
  for (const i of await pages(door, `project_id=${p.ident}&status_id=*&updated_on=${encodeURIComponent(">=" + from)}&sort=id`)) {
    const t = ticketOf(i);
    if (t?.includes("-clash-")) continue;   // a number two sessions took at once: the door's own, and nobody's ticket
    const whole = (await call(door, "GET", `/issues/${i.id}.json?include=journals`)).issue as Any;
    const notes = (whole.journals as Any[]).filter((j) => j.notes && j.created_on >= from);
    // the same number is not yet the same ticket: one Redmine had before has its id, one put back by an earlier run its subject
    const had = mine.get(t);
    if (had && (i.id > OURS ? had.subject !== i.subject : had.id !== i.id)) stop.push(`Redmine's ${t} (#${had.id}) is another ticket than the door's (#${i.id}): give one another number first`);
    if (!had) writers.add(i.author.name);
    for (const j of notes) writers.add(j.user.name);
    if (moved.some((m) => m.t === t)) stop.push(`two of the door's tickets are ${t}: give one another number first`);
    moved.push({ i, t, notes });
  }
  work.push({ p, mine, moved });
}
const keyOf = (name: string) => name === "Claude sessions" ? sessions : keys.get(name.replace(/^Lane /, "").toLowerCase());
for (const w of writers) if (!keyOf(w)) stop.push(`no key here for ${w}`);
for (const s of stop) console.error(`door_back: ${s}`);
if (write && stop.length) { console.error("door_back: nothing is written"); process.exit(1); }

for (const { p, mine, moved } of work) {
  // the cycles first, since a ticket may be in one
  const cycles = async () => new Map(((await call(redmine, "GET", `/projects/${p.ident}/versions.json`)).versions as Any[]).map((v) => [v.name as string, v.id as number]));
  let there = await cycles();
  for (const v of (await call(door, "GET", `/projects/${p.ident}/versions.json`)).versions as Any[]) if (!there.has(v.name))
    await act(`${p.ident}: the cycle ${v.name}`, () => call(redmine, "POST", `/projects/${p.ident}/versions.json`, { version: { name: v.name, status: v.status, sharing: "none", due_date: v.due_date, description: v.description } }));
  there = await cycles();
  const said = (i: Any): Any => ({ subject: i.subject, description: i.description, status_id: i.status.id, priority_id: i.priority?.id, assigned_to_id: i.assigned_to?.id ?? "",
    ...(i.fixed_version && !there.has(i.fixed_version.name) ? {} : { fixed_version_id: i.fixed_version ? there.get(i.fixed_version.name) : "" }),   // a cycle not made yet: left as it is
    custom_fields: i.custom_fields.map((f: Any) => ({ id: f.id, value: f.value ?? "" })) });
  const unlike = (want: Any, now: Any) => Object.fromEntries(Object.entries(want).filter(([k, v]) =>
    k === "custom_fields" ? JSON.stringify(v) !== JSON.stringify(now.custom_fields) : String(v ?? "") !== String(now[k] ?? "")));
  const read = async (id: number) => (await call(redmine, "GET", `/issues/${id}.json?include=journals`)).issue as Any;
  const fail = (why: string) => { failed++; console.error(`  FAILED: ${why}`); };
  for (const { i, t, notes } of moved) {
    let had = mine.get(t);
    const want = said(i);
    if (write && i.fixed_version && !there.has(i.fixed_version.name)) fail(`${t}: Redmine has no cycle ${i.fixed_version.name}`);
    if (!had) await act(`${t}: opened`, async () => {
      had = (await call(redmine, "POST", "/issues.json", { issue: { project_id: i.project.id, tracker_id: i.tracker.id, ...want } }, keyOf(i.author.name))).issue;
    });
    if (!had) continue;   // only said
    const now = await read(had.id), journals = now.journals as Any[], changed = unlike(want, said(now)), what = Object.keys(changed).join(", ");
    // someone changed it in Redmine itself since the switch: theirs is a change with no mark of this on it
    const theirs = what && journals.some((j) => j.created_on >= from && j.details?.length && !j.notes?.includes("(PRAXIS, "));
    if (theirs) fail(`${t}: Redmine's own changed since the switch too (${what}): left for a person`);
    else if (what) await act(`${t}: ${what}`, () => call(redmine, "PUT", `/issues/${now.id}.json`, { issue: { ...changed, notes: `Brought back from PRAXIS ${mark(i.updated_on)}` } }));
    for (const j of notes) {
      if (journals.some((x) => x.notes?.replace(/\r/g, "").trimEnd().endsWith(mark(j.created_on)) && !x.notes.startsWith("Brought back from PRAXIS"))) continue;   // a ticket's notes never share a second
      await act(`${t}: a note by ${j.user.name}`, () => call(redmine, "PUT", `/issues/${now.id}.json`, { issue: { notes: `${j.notes}\n\n${mark(j.created_on)}` } }, keyOf(j.user.name)));
    }
    if (write && !theirs) {   // Redmine says yes to a status its workflow forbids, and leaves it
      const left = Object.keys(unlike(want, said(await read(now.id))));
      if (left.length) fail(`${t}: Redmine did not take its ${left.join(", ")}`);
    }
  }
}
console.log(`${did} changes${write ? "" : " to make"}, ${failed} failed`);
process.exit(failed ? 1 : 0);
