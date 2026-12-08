// E-41: the lossless check, run by hand. It reads Redmine and the always-on replica, into memory, and changes neither.
//   node src/lossless_main.ts            exit 0 when nothing is missing, 1 when something is
//   --db FILE            the replica's own database, copied aside and read: the change history never leaves it, so only this sees it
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
const at = process.argv.indexOf("--db"), file = at > 0 ? process.argv[at + 1] : null, aside = file ? mkdtempSync(join(tmpdir(), "lossless-")) : null;
process.on("exit", () => { if (aside) rmSync(aside, { recursive: true, force: true }); });
const last = async () => ((await (await fetch(replica + "/px/status")).json()) as { last: { at: string; ok: boolean } | null }).last;
const ran = await last();
if (!ran?.ok) { console.error("lossless: the mirror's last run failed, so there is nothing to compare"); process.exit(1); }
if (file && aside) await backup(new DatabaseSync(file, { readOnly: true }), join(aside, "copy.sqlite"));
const local = new px.Praxis(new DatabaseSync(aside ? join(aside, "copy.sqlite") : ":memory:") as unknown as Db);
if (!file) await pull(local, replica);
const report = await compare(local, redmineGet(rm.url, rm.key), ran.at.slice(0, 19) + "Z", { noPrivateNotes: process.argv.includes("--no-private-notes") });   // Redmine's times have no milliseconds
console.log(words(report));
process.exit(report.lossless ? 0 : 1);
