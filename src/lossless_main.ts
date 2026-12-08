// E-41: the lossless check, run by hand. It reads Redmine and the always-on replica, into memory, and changes neither.
//   node src/lossless_main.ts            exit 0 when nothing is missing, 1 when something is
//   --history FILE       the change history's own database (data/praxis/history.sqlite), copied aside and read: no replica sends it
//   --no-private-notes   this key cannot see private notes, and someone who looked as Redmine's admin says there are none
// Redmine's address and key come from ~/.redmine.env (or $REDMINE_ENV), the replica's address from $PRAXIS_REPLICA.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { px, type Db } from "./praxis.ts";
import { compare, words } from "./lossless.ts";
import { redmineGet } from "./mirror.ts";
import { redmineEnv } from "./redmine.ts";
import { pull } from "./replica.ts";

const rm = redmineEnv(readFileSync(process.env.REDMINE_ENV || join(homedir(), ".redmine.env"), "utf8"));
if (!rm) { console.error("lossless: no REDMINE_URL and REDMINE_KEY_PLAYGROUND"); process.exit(78); }
const replica = process.env.PRAXIS_REPLICA || "http://127.0.0.1:4742";
const at = process.argv.indexOf("--history"), file = at > 0 ? process.argv[at + 1] : null, aside = file ? mkdtempSync(join(tmpdir(), "lossless-")) : null;
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => process.exit(1));
process.on("exit", () => { if (aside) rmSync(aside, { recursive: true, force: true }); });
const last = async () => ((await (await fetch(replica + "/px/status")).json()) as { last: { at: string; ok: boolean } | null }).last;
const ran = await last();
if (!ran?.ok) { console.error("lossless: the mirror's last run failed, so there is nothing to compare"); process.exit(1); }
if (file && aside) await backup(new DatabaseSync(file, { readOnly: true }), join(aside, "copy.sqlite"));
const past = aside ? new px.Praxis(new DatabaseSync(join(aside, "copy.sqlite")) as unknown as Db) : undefined;
const local = new px.Praxis(new DatabaseSync(":memory:") as unknown as Db);
await pull(local, replica);
const report = await compare(local, redmineGet(rm.url, rm.key), ran.at.slice(0, 19) + "Z", { past, noPrivateNotes: process.argv.includes("--no-private-notes") });   // Redmine's times have no milliseconds
console.log(words(report));
process.exit(report.lossless ? 0 : 1);
