// A NEW CHANNEL on THE DOOR (door.ts): its PRAXIS user, its place in every project, and its key. Redmine made these until
// PRAXIS kept the tickets (E-11); it is stopped, and door_book.ts, which copied from it, can add nobody now.
//   node src/door_lane.ts writer LANGMUSAI                what it would do
//   node src/door_lane.ts writer LANGMUSAI --write        do it, on roverbyteseer, with the replica stopped
//   --book FILE      the door's book; data/praxis/door.json unless it is said
// The channel is named in redmine.ts first. The running replica holds the book in memory and would write this away again,
// so it is refused while the door answers. The key goes in ~/.redmine.env (0600, or $REDMINE_ENV) and is never printed;
// the book keeps only its hash. Every word DRAFT.
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Book, Person } from "./door.ts";
import { LANES, redmineEnv } from "./redmine.ts";

const hash = (key: string) => createHash("sha256").update(key).digest("hex");
export const keyName = (lane: string) => `REDMINE_KEY_${lane.toUpperCase().replace(/-/g, "_")}`;
const fieldOf = (u: Person, name: string) => u.custom_fields.find((f) => f.name === name)?.value;

/** the book with a channel added, made like the channels already in it. The book given is left as it is. */
export function withLane(book: Book, lane: string, daemon: string, key: string, now = new Date()): Book {
  if (!(LANES as readonly string[]).includes(lane)) throw new Error(`${lane} is no channel of this site: name it in src/redmine.ts first`);
  if (!/^[A-Z0-9][A-Z0-9 .'-]{0,39}$/.test(daemon)) throw new Error("a daemon's name is in capitals, as THE INDEX has it");
  if (!/^[0-9a-f]{40}$/.test(key)) throw new Error("a key is 40 letters and digits, 0 to 9 and a to f");
  const b = structuredClone(book), login = `lane-${lane}`, name = `Lane ${lane}`;
  if (b.users.some((u) => u.login === login)) throw new Error(`${login} is on the door already`);
  if (b.keys[hash(key)] !== undefined) throw new Error("that key is another's");
  const seated = b.users.find((u) => String(fieldOf(u, "Daemon") ?? "").trim().toUpperCase() === daemon);
  if (seated) throw new Error(`${daemon} works in ${seated.login} already: a daemon holds one seat`);
  const like = b.users.find((u) => /^lane-/.test(u.login) && Object.values(b.members).every((ms) => ms.some((m) => m.user?.id === u.id)));
  if (!like) throw new Error("no channel in the book is in every project, so there is none to make this one like");
  const ids = [...b.users.map((u) => u.id), ...Object.values(b.members).flat().map((m) => m.user?.id ?? 0)], id = Math.max(...ids) + 1;
  b.users.push({ ...like, id, login, firstname: "Lane", lastname: lane, ...("created_on" in like ? { created_on: now.toISOString().slice(0, 19) + "Z" } : {}),
    custom_fields: like.custom_fields.map((f) => ({ ...f, value: f.name === "Daemon" ? daemon : f.name === "Kind" ? f.value : "" })) });
  let member = Math.max(0, ...Object.values(b.members).flat().map((m) => Number(m.id) || 0));
  for (const ms of Object.values(b.members)) {
    const m = ms.find((x) => x.user?.id === like.id)!;
    ms.push({ ...structuredClone(m), ...(m.id === undefined ? {} : { id: ++member }), user: { ...m.user, id, name } });
  }
  b.keys[hash(key)] = id;
  return b;
}

/** a key for the channel: the one in the env file, if a run before this one got that far, or a new one */
export function keyFor(env: string, lane: string): { key: string; env: string } {
  const had = new RegExp(`^${keyName(lane)}=(\\S+)$`, "m").exec(env)?.[1];
  if (had) return { key: had, env };
  const key = randomBytes(20).toString("hex");
  return { key, env: `${env}${env === "" || env.endsWith("\n") ? "" : "\n"}${keyName(lane)}=${key}\n` };
}

/** only a connection refused says that nothing is there: a name not found or a slow answer may be a door still open */
export const refused = (e: unknown) => {
  const c = (e as { cause?: { code?: string; errors?: { code?: string }[] } })?.cause;
  return c?.code === "ECONNREFUSED" || Boolean(c?.errors?.length && c.errors.every((x) => x.code === "ECONNREFUSED"));
};

function put(file: string, words: string) {
  writeFileSync(file + ".new", words, { mode: 0o600 }); chmodSync(file + ".new", 0o600); renameSync(file + ".new", file);
}

export async function main(args: string[], answers = async (url: string) => { try { await fetch(url, { signal: AbortSignal.timeout(5_000) }); return true; } catch (e) { return !refused(e); } }): Promise<string> {
  const at = args.indexOf("--book"), root = dirname(dirname(realpathSync(fileURLToPath(import.meta.url))));
  const file = at >= 0 ? args[at + 1] : join(root, "data", "praxis", "door.json"), write = args.includes("--write");
  const [lane, daemon, more] = args.filter((a, i) => !a.startsWith("--") && !(at >= 0 && i === at + 1));
  if (!lane || !daemon || more || !file) throw new Error("node src/door_lane.ts CHANNEL DAEMON [--write] [--book FILE]");
  const named = process.env.REDMINE_ENV || join(homedir(), ".redmine.env"), envFile = existsSync(named) ? realpathSync(named) : named;
  const env = readFileSync(envFile, "utf8"), url = redmineEnv(env)?.url;
  if (!url) throw new Error(`${envFile} does not say where the door is`);
  const { key, env: told } = keyFor(env, lane);
  const book = withLane(JSON.parse(readFileSync(file, "utf8")) as Book, lane, daemon.toUpperCase(), key);
  const what = `lane-${lane}, ${daemon.toUpperCase()}, in ${Object.keys(book.members).join(", ")}`;
  if (!write) return `would add ${what}. Nothing is changed: --write does it.`;
  if (await answers(url)) throw new Error("the door is answering: stop the replica first, or it would write this away");
  copyFileSync(file, file + ".before"); chmodSync(file + ".before", 0o600);
  if (told !== env) put(envFile, told);     // first: a key the book knows and nobody has could not be found again
  put(file, JSON.stringify(book, null, 1) + "\n");
  return `added ${what}. Its key is ${keyName(lane)} in ${envFile}; the book before is ${file}.before. Start the replica again. A site that reads another keys file needs that line there too.`;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)))
  main(process.argv.slice(2)).then((s) => console.log(`door_lane: ${s}`), (e) => { console.error(`door_lane: ${(e as Error).message}`); process.exit(1); });
