// E-11: THE DOOR CHECKED: Redmine and the door are asked the same questions, every one a tool asks, and every answer compared.
//   node src/door_check.ts PRAXIS.sqlite HISTORY.sqlite BOOK.json       copies of the replica's two, brought up to date just before
// It changes nothing in Redmine. What it reports is ids and the names of fields, never a ticket's words. Exit 0: all the same.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "./praxis.ts";
import { Door, type Book } from "./door.ts";
import { Mirror, MIRROR, redmineGet } from "./mirror.ts";
import { PROJECTS, redmineEnv } from "./redmine.ts";

type Any = Record<string, any>;
const [a, b, c] = process.argv.slice(2);
const rm = redmineEnv(readFileSync(process.env.REDMINE_ENV || join(homedir(), ".redmine.env"), "utf8"))!;
const redmine = redmineGet(rm.url, rm.key), open = (f: string) => new px.Praxis(new DatabaseSync(f) as unknown as Db, { actor: MIRROR });
const p = open(a), past = open(b), book = JSON.parse(readFileSync(c, "utf8")) as Book;
const mirror = new Mirror(p, redmine, { past });
await mirror.run({ whole: true });
const me = book.users.find((u) => u.login === "lane-playground")!, door = new Door(p, past, mirror, book, { stamp: () => 1 });

/** ids of things nobody asks for by id; a field's nothing, which Redmine says two ways; the two names of one time */
const plain = (k: string, v: any, at: string): any => {
  if (Array.isArray(v)) {
    const list = v.map((x) => plain("", x, at));
    if (k === "relations") return list.map(({ id: _, ...x }: Any) => x).sort((x, y) => JSON.stringify(x) < JSON.stringify(y) ? -1 : 1);
    if (k === "journals") return list.map((j: Any) => { const { id, updated_on: _u, updated_by: _b, ...x } = j; return x.details.length ? { id, ...x } : x; });
    if (k === "custom_fields") return list.map((f: Any) => ({ ...f, value: f.value || null }));
    if (k === "versions") return list.sort((x: Any, y: Any) => x.id - y.id);
    return list;
  }
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((x) => [x, plain(x, v[x], at)]));
  return k === "notes" ? v ?? "" : v;
};
const differ = (x: any, y: any, at = ""): string[] => {
  if (JSON.stringify(x) === JSON.stringify(y)) return [];
  if (x && y && typeof x === "object" && typeof y === "object" && Array.isArray(x) === Array.isArray(y))
    return [...new Set([...Object.keys(x), ...Object.keys(y)])].flatMap((k) => differ(x[k], y[k], `${at}.${/^\d+$/.test(k) ? "#" : k}`));
  return [at || "itself"];
};
let asked = 0, wrong = 0;
const seen = new Map<string, string[]>();
const ask = async (path: string) => {
  asked++;
  const r = await redmine<Any>(path), d = door.answer("GET", path, me, null), diff = d.code === 200 ? differ(plain("", r, ""), plain("", JSON.parse(JSON.stringify(d.json)), "")) : [`answered ${d.code}`];
  if (diff.length) { wrong++; for (const x of new Set(diff)) seen.set(x, [...(seen.get(x) ?? []), path]); }
  return r;
};
for (const x of ["/issue_statuses.json", "/enumerations/issue_priorities.json", "/trackers.json"]) await ask(x);
const ids: number[] = [], lanes = book.users.filter((u) => /^lane-/.test(u.login));
for (const q of PROJECTS) {
  await ask(`/projects/${q.ident}.json?include=trackers,issue_custom_fields`);
  await ask(`/projects/${q.ident}/memberships.json?limit=100`);
  const { versions } = await ask(`/projects/${q.ident}/versions.json`);
  for (const v of versions as Any[]) await ask(`/issues.json?fixed_version_id=${v.id}&status_id=*&sort=id&limit=100&offset=0`);
  for (let offset = 0, total = 1; offset < total; offset += 100) {
    const r = await ask(`/issues.json?project_id=${q.ident}&subproject_id=!*&status_id=*&sort=id&limit=100&offset=${offset}`);
    total = r.total_count; ids.push(...r.issues.map((i: Any) => i.id));
  }
  await ask(`/issues.json?project_id=${q.ident}&status_id=open&limit=100&offset=0&sort=id`);
  await ask(`/issues.json?project_id=${q.ident}&status_id=closed&sort=closed_on:desc&limit=100`);
  await ask(`/issues.json?project_id=${q.ident}&assigned_to_id=me&status_id=open&sort=priority:desc,id&limit=100`);
  await ask(`/issues.json?project_id=${q.ident}&status_id=*&cf_1=${q.prefix}-1`);
}
for (const s of book.statuses) await ask(`/issues.json?status_id=${s.id}&sort=id&limit=100&offset=0`);
for (const u of lanes) for (const [s, o] of [["open", "id"], ["closed", "closed_on:desc"]]) await ask(`/issues.json?assigned_to_id=${u.id}&status_id=${s}&sort=${o}&limit=100&offset=0`);
for (const x of ["T-1", "T-184a", "E-85", "T-99999"]) await ask(`/issues.json?status_id=*&cf_1=${x}&limit=5`);
await ask("/issues.json?status_id=closed&closed_on=%3E%3D2026-12-01&limit=100&offset=0");
await ask("/issues.json?status_id=*&updated_on=%3E%3D2026-12-07T00:00:00Z&sort=updated_on,id&limit=100&offset=0");
await ask("/issues.json");
let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => { for (let k = next++; k < ids.length; k = next++) await ask(`/issues/${ids[k]}.json?include=journals,relations,attachments,watchers`); }));
console.log(`${asked} questions, ${wrong} answered differently`);
for (const [k, paths] of seen) console.log(`  ${k}: ${paths.length} (${paths.slice(0, 4).join(" ")})`);
process.exit(wrong ? 1 : 0);
