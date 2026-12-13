// `node src/social_seed_main.ts [--data <dir>]`: SOCIAL's first posts (social_seed.ts), into the site's social.sqlite, only
// if SOCIAL is still empty. Run it once, beside the running site or with it stopped.
import { DatabaseSync } from "node:sqlite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { px, type Db } from "./praxis.ts";
import { Social } from "./social.ts";
import { seed } from "./social_seed.ts";

const at = process.argv.indexOf("--data");
const data = at > 0 ? process.argv[at + 1] : join(dirname(dirname(fileURLToPath(import.meta.url))), "data", "eudaimonia");
const db = new DatabaseSync(join(data, "social.sqlite"));
db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000");
console.log(seed(new Social(new px.Praxis(db as unknown as Db, { actor: "eudaimonia" }))) ? "SOCIAL: the first posts are in." : "SOCIAL has posts already: nothing written.");
