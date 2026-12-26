// FIELDS. ./bindEudaimonia.sh fields, or node fields/src/main.ts [--port 4743] [--data DIR]. EUDAIMONIA is $EUDAIMONIA_URL, or port 4741 on this machine.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Letters } from "./dmail/letters.ts";
import { DMail, laneOf } from "./dmail/routes.ts";
import { postman } from "./dmail/postman.ts";
import { book } from "./dmail/book.ts";
import { Engine } from "./engine.ts";
import { Eudaimonia } from "./eudaimonia.ts";
import { hubEnv, hubSay } from "./hub.ts";
import { makeServer } from "./server.ts";
import { Store } from "./store.ts";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url))), args = process.argv.slice(2);
const opt = (n: string, d: string) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const port = Number(opt("--port", "4743")), data = opt("--data", join(ROOT, "data")), url = process.env.EUDAIMONIA_URL || "http://127.0.0.1:4741";
const envFile = process.env.FIELDS_ENV || join(homedir(), ".fields.env");
mkdirSync(data, { recursive: true, mode: 0o700 });
const hub = existsSync(envFile) ? hubEnv(readFileSync(envFile, "utf8")) : null;
const log = (l: string) => console.log("fields: " + l);
if (!hub) log("no key to the hub (FIELDS_HUB_URL and FIELDS_HUB_KEY in ~/.fields.env): the daemons cannot answer yet");
const store = new Store(join(data, "fields.db")), eud = new Eudaimonia(url), engine = new Engine(store, eud, hubSay(hub));
// real email (T-793) goes only with FIELDS_EMAIL=on, from Rover's inbox (daemons-hermes plugin/mail_setup.py)
const letters = new Letters(join(data, "fields.db")), emailOn = process.env.FIELDS_EMAIL === "on", contacts = book(process.env.DAEMONS_PEOPLE_KEY || join(homedir(), ".daemons-people.json"));
const dmail = new DMail(letters, laneOf(url), emailOn, contacts);
if (emailOn) postman(letters, contacts, log);
makeServer({ store, eud, engine, dmail, web: join(ROOT, "web"), signIn: Number(new URL(url).port || 80), log }).listen(port, () => log(`http://localhost:${port}/`));
