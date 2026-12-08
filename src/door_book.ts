// E-11: THE DOOR'S BOOK, made once from Redmine before the switch: what the door (door.ts) must go on answering that is no
// ticket -- each project's fields and members, the statuses, the priorities, each person, and whose key is whose.
//   node src/door_book.ts OUT.json        on roverbyteseer, where Redmine's container is
// A key is never kept, only its hash, taken inside the container. The file names people, so it is 0600 and in no repository.
import { execFileSync } from "node:child_process";
import { chmodSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { redmineGet } from "./mirror.ts";
import { PROJECTS, redmineEnv } from "./redmine.ts";
import type { Book } from "./door.ts";

const out = process.argv[2];
if (!out) { console.error("door_book: where to?"); process.exit(64); }
const rm = redmineEnv(readFileSync(process.env.REDMINE_ENV || join(homedir(), ".redmine.env"), "utf8"));
if (!rm) { console.error("door_book: no REDMINE_URL and REDMINE_KEY_PLAYGROUND"); process.exit(78); }
const get = redmineGet(rm.url, rm.key);
type Any = Record<string, any>;

const RUBY = `require 'json'; require 'digest'
u = User.logged.to_a  # a locked account still wrote what it wrote; only an active one has a key
puts 'BOOK' + JSON.generate({
  users: u.map { |x| {id: x.id, login: x.login, admin: false, firstname: x.firstname, lastname: x.lastname, created_on: x.created_on.utc.iso8601,
    custom_fields: x.visible_custom_field_values.map { |v| {id: v.custom_field.id, name: v.custom_field.name, value: v.value} }} },
  keys: Token.where(action: 'api', user_id: u.select { |x| x.active? && !x.admin? }.map(&:id)).map { |t| [Digest::SHA256.hexdigest(t.value), t.user_id] },
  floor: {issue: Issue.maximum(:id), journal: Journal.maximum(:id), version: Version.maximum(:id), relation: IssueRelation.maximum(:id)}})`;
const said = execFileSync("docker", ["exec", "-i", "redmine-app", "bash", "-c",
  'f=$(mktemp) && cat > $f && chmod 644 $f && export SECRET_KEY_BASE="$REDMINE_SECRET_KEY_BASE" && gosu redmine bundle exec rails runner -e production $f; rm -f $f'],
  { input: RUBY, encoding: "utf8", stdio: ["pipe", "pipe", "ignore"] });
const inside = JSON.parse(said.split("\n").find((l) => l.startsWith("BOOK"))!.slice(4)) as Any;

const book: Book = {
  projects: {}, members: {},
  statuses: (await get<Any>("/issue_statuses.json")).issue_statuses,
  priorities: (await get<Any>("/enumerations/issue_priorities.json")).issue_priorities,
  trackers: (await get<Any>("/trackers.json")).trackers,
  users: inside.users, keys: Object.fromEntries(inside.keys), floor: inside.floor,
};
for (const p of PROJECTS) {
  book.projects[p.ident] = (await get<Any>(`/projects/${p.ident}.json?include=trackers,issue_custom_fields`)).project;
  book.members[p.ident] = (await get<Any>(`/projects/${p.ident}/memberships.json?limit=100`)).memberships;
}
writeFileSync(out + ".tmp", JSON.stringify(book, null, 1) + "\n", { mode: 0o600 });
chmodSync(out + ".tmp", 0o600);
renameSync(out + ".tmp", out);
console.log(`door_book: ${book.users.length} people, ${Object.keys(book.keys).length} keys, ${book.statuses.length} statuses -> ${out}`);
