// FIELDS. node src/main.ts [--port 4743] [--data DIR]. EUDAIMONIA is $EUDAIMONIA_URL, or port 4741 on this machine.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Answerer } from "./dmail/answerer.ts";
import { Letters } from "./dmail/letters.ts";
import { DMail, laneOf } from "./dmail/routes.ts";
import { postman } from "./dmail/postman.ts";
import { opener } from "./dmail/tickets.ts";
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
const store = new Store(join(data, "fields.db")), eud = new Eudaimonia(url), say = hubSay(hub), engine = new Engine(store, eud, say);
const tickets = process.env.FIELDS_TICKETS || join(homedir(), "Projects/DAEMONS/tools/tickets.py");
// real email (T-793) goes only with FIELDS_EMAIL=on, from Rover's inbox (the companion's seer/hermes/plugin/mail_setup.py)
const letters = new Letters(join(data, "fields.db")), emailOn = process.env.FIELDS_EMAIL === "on", dmail = new DMail(letters, laneOf(url), emailOn, existsSync(tickets) ? opener(tickets) : null);
const answerer = hub ? new Answerer({ letters, eud, say, log }) : undefined;
if (emailOn) postman(letters, log);
makeServer({ store, eud, engine, dmail, answerer, web: join(ROOT, "web"), signIn: Number(new URL(url).port || 80), log }).listen(port, () => log(`http://localhost:${port}/`));
