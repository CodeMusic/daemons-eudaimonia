// E-11: THE WAY BACK. If the switch goes wrong before Redmine is retired: what the door took since the switch, put into Redmine.
//   node src/door_back.ts DOOR_URL REDMINE_URL SINCE            says what it would do, and changes nothing
//   node src/door_back.ts DOOR_URL REDMINE_URL SINCE --write    does it
// SINCE is the moment of the switch (data/praxis/cutover's first line). Keys are ~/.redmine.env's (or $REDMINE_ENV): each note goes
// back as the lane that wrote it where this machine has that lane's key, else as the sessions with the lane's name before it. Each is
// marked with its own time, so run twice it adds nothing twice. Relations are not taken back. Stop the door's changes first, and the mirror starts only after.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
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
for (const p of PROJECTS) {
  // the cycles first, since a ticket may be in one
  const cycles = async () => new Map(((await call(redmine, "GET", `/projects/${p.ident}/versions.json`)).versions as Any[]).map((v) => [v.name as string, v.id as number]));
  let there = await cycles();
  for (const v of (await call(door, "GET", `/projects/${p.ident}/versions.json`)).versions as Any[]) if (!there.has(v.name))
    await act(`${p.ident}: the cycle ${v.name}`, () => call(redmine, "POST", `/projects/${p.ident}/versions.json`, { version: { name: v.name, status: v.status, sharing: "none", due_date: v.due_date, description: v.description } }));
  there = await cycles();
  const said = (i: Any) => ({ subject: i.subject, description: i.description, status_id: i.status.id, priority_id: i.priority?.id, assigned_to_id: i.assigned_to?.id ?? "",
    fixed_version_id: i.fixed_version ? there.get(i.fixed_version.name) ?? "" : "", custom_fields: i.custom_fields.map((f: Any) => ({ id: f.id, value: f.value ?? "" })) });
  const mine = new Map((await pages(redmine, `project_id=${p.ident}&status_id=*&sort=id`)).map((i) => [ticketOf(i), i]));
  const moved = (await pages(door, `project_id=${p.ident}&status_id=*&updated_on=${encodeURIComponent(">=" + from)}&sort=id`))
    .filter((i) => !ticketOf(i)?.includes("-clash-"));   // a number two sessions took at once: the door's own, and nobody's ticket
  for (const i of moved) {
    const t = ticketOf(i), whole = (await call(door, "GET", `/issues/${i.id}.json?include=journals`)).issue as Any;
    let had = mine.get(t);
    const want = said(i);
    if (!had) await act(`${t}: opened`, async () => {
      had = (await call(redmine, "POST", "/issues.json", { issue: { project_id: i.project.id, tracker_id: i.tracker.id, ...want } }, keys.get(i.author.name.replace(/^Lane /, "")) ?? sessions)).issue;
    });
    if (!had) continue;   // only said
    const now = (await call(redmine, "GET", `/issues/${had.id}.json?include=journals`)).issue as Any, w = said(now);
    const changed = Object.fromEntries(Object.entries(want).filter(([k, v]) => k === "custom_fields" ? JSON.stringify(v) !== JSON.stringify(w.custom_fields) : String(v ?? "") !== String((w as Any)[k] ?? "")));
    if (Object.keys(changed).length && mine.has(t) && now.updated_on >= from && !(now.journals as Any[]).some((j) => j.notes?.includes("(PRAXIS, "))) {
      console.error(`${t}: FAILED: Redmine's own changed since the switch too: left for a person`); failed++; continue;
    }
    if (Object.keys(changed).length) await act(`${t}: ${Object.keys(changed).join(", ")}`, () => call(redmine, "PUT", `/issues/${now.id}.json`, { issue: changed }));
    for (const j of whole.journals as Any[]) {
      if (!j.notes || j.created_on < from || (now.journals as Any[]).some((x) => x.notes === j.notes || (x.notes?.includes(mark(j.created_on)) && x.notes.includes(j.notes)))) continue;
      const lane = j.user.name.replace(/^Lane /, ""), key = keys.get(lane);
      await act(`${t}: a note by ${j.user.name}`, () => call(redmine, "PUT", `/issues/${now.id}.json`, { issue: { notes: `${key || j.user.name === "Claude sessions" ? "" : `${j.user.name}: `}${j.notes}\n\n${mark(j.created_on)}` } }, key ?? sessions));
    }
  }
}
console.log(`${did} changes${write ? "" : " to make"}, ${failed} failed`);
process.exit(failed ? 1 : 0);
