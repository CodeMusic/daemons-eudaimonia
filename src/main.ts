// EUDAIMONIA: the site where the companion's PRAXIS and ARETE are to be used together. Today, its first pieces: the
// front page's frame (C-439), the accounts (C-436) and THE EASTER EGG (C-437). Run by ./bindEudaimonia.sh beside the
// playground, whose player the egg's carts play in.
//
//   node src/main.ts                  on port 4741
//   node src/main.ts --port 4751      another port (a test copy)
//   node src/main.ts --data DIR       keep the accounts in DIR (default data/eudaimonia)
//
// DAEMONS beside this repository (../DAEMONS, or $DAEMONS_ROOT) gives the daemons' sprites and the releases (its ROM
// RELEASE/, or $DAEMONS_RELEASES); the companion (DAEMONS/companion, or $COMPANION_ROOT) its INDEX cards, which name
// the daemons and their types. The playground's port is $PLAYGROUND_PORT, or 4740. THE EASTER EGG's first password is
// $EUDAIMONIA_EGG, or the one in DAEMONS' private note on it (docs/private/, in no repository), kept only as a hash
// and read again at every start until the admin sets their own in ACCOUNTS. THE DASHBOARD (E-1) reads the tickets from
// Redmine with the playground lane's key, from ~/.redmine.env (or $REDMINE_ENV): never logged, never sent to a page.
// An admin answers a ticket that waits on the user with the user's own Redmine key there, REDMINE_KEY_USER, or until
// the user adds it, the sessions' REDMINE_API_KEY (E-1). E-9: once this site's PRAXIS replica (praxis.sqlite, beside the
// accounts) has pulled the mirrored tickets from the always-on one ($PRAXIS_REPLICA, or http://roverbyteseer:4742; "off"
// for none), the dashboard reads them there, and Redmine only until then.
import { hubEnv } from "./downdrift.ts";   // C-507
import { GamePlayer } from "./player.ts";   // E-8
import { Machines, probeTiiny, sample } from "./machines.ts";   // E-26
import { machinesEnv } from "./machine_report.ts";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { Linear } from "./linear.ts";   // E-66
import { Play } from "./play_server.ts";   // E-66
import { Dials } from "./dials.ts";   // T-786
import { Refinement } from "./refinement.ts";   // E-129
import { GamePlan } from "./gameplan.ts";   // T-894
import { Ready } from "./merges.ts";   // T-896
import { Goals } from "./goals.ts";   // T-880
import { Wills } from "./will.ts";   // E-83
import { laterBy } from "./will_later.ts";
import { Marks } from "./marks.ts";   // E-134
import { Commands } from "./commands.ts";   // E-87
import { Hires } from "./drafted.ts";   // E-42
import { MetronomeChoices } from "./metronome.ts";   // E-57
import { Stops } from "./stop.ts";   // E-58
import { CodeReader, secretsFrom } from "./code.ts";   // E-81
import { Frm, ticketsPy } from "./frm.ts";   // E-27
import { Help } from "./help.ts";   // HELP
import { Accounts } from "./accounts.ts";
import { Avatars } from "./avatars.ts";
import { Farm } from "./farm.ts";
import { Characters, drawer, tiinyOf } from "./characters.ts";
import { FarmMarks } from "./farm_marks.ts";   // E-162
import { Egg, firstEggPassword } from "./egg.ts";
import { LANES, RedmineReader, redmineEnv } from "./redmine.ts";
import { Answers, answersEnv, ticketQuestion } from "./answers.ts";
import { Speaker } from "./speak.ts";
import { Releases } from "./releases.ts";
import { makeServer } from "./server.ts";
import { LaneDaemons, laneKeysFrom } from "./lanedaemons.ts";
import { px, type Db } from "./praxis.ts";
import { give, pull, keyHeader, readReplicaEnv } from "./replica.ts";
import { Spaces } from "./spaces.ts";
import { Tenancies } from "./tenancies.ts";
import { CompanyLog } from "./company_log.ts";   // E-61
import { Social } from "./social.ts";   // SOCIAL
import { Docs } from "./docs.ts";   // DOCS (d-Suite stage 3)
import { ONLY_ME } from "./share.ts";
import { Drive, type Made } from "./drive.ts";
import { Sheets } from "./sheets.ts";   // SHEETS (d-Suite stage 7)
import { cultures, charterPage, Commons, readKeel } from "./commons.ts";   // THE COMMONS (d-Suite stage 6)
import { Places } from "./places.ts";   // THE MAP (DAEBOOK)
import { Decks } from "./decks.ts";   // DECKS (d-Suite stage 7.4)
import { MemberAddresses } from "./addresses.ts";   // d-Suite stage 5   // DRIVE (d-Suite stage 4.2)
import { OwnEvents } from "./calendar.ts";   // CALENDAR (d-Suite stage 4.4)
import { Resonance } from "./resonance.ts";   // E-106: RESONANCE
import { SocialClock, homeHour, pictureBytes, quiet } from "./social_clock.ts";   // SOCIAL stage 4: the engine of the daemons' life away from work
import { SocialVoices, saidIn } from "./social_voice.ts";   // HEAR IT: posts and comments in their speakers' voices
import { DaemonStudy } from "./daemon_study.ts";   // the daemon apps 5.3: the daemons learn, in their own time
import { Changes, reposBeside } from "./changes.ts";
import { Notices } from "./notices.ts";   // E-63
import { machinesOf, PrivateMerges } from "./private_merges.ts";   // E-24
import { ended, PAID_FROM, payday } from "./payday.ts";   // T-782
import { HarnessKeys } from "./harnesses.ts";   // E-150
import { Ledger } from "./harness_ledger.ts";   // E-152
import { Fields, fieldsNow, noteDaemonNow, useFields, Reporting, lines, standsIn } from "./company.ts";
import { Sends } from "./routing.ts";
import { Daebook, setBlockedWords } from "./daebook.ts";   // DAEBOOK stage 1: the filter and the door the app talks to
import type { ExperimentSource } from "./experiment.ts";   // DAEBOOK stage 6: THE EXPERIMENT
import { HOUSE_TEACHER, School, checkPage, readHouse } from "./school.ts";
import { Courses, type Teacher } from "./courses.ts";
import { readMoodWords, useMoodWords } from "./mood_words.ts";
import { leaned, readNatureWords, teacherCard, useNatureWords, type TeacherCard } from "./faculty.ts";   // the CALLOW SCHOOL design: FACULTY and the hire card   // CALLOW SCHOOL stage 4   // CALLOW SCHOOL: the daemon apps, stage 3
import { WorkLife } from "./worklife.ts";   // DAEBOOK stage 2: ON THE CLOCK's record
import { SALARIED } from "./hr.ts";
import { WorkingHours } from "./hours.ts";   // E-88
import { Sight } from "./sight.ts";   // E-80
import { Guest } from "./guest.ts";   // E-127
import { People } from "./people.ts";   // E-177
import { TextMe } from "./textme.ts";   // E-184
import { Held, secretsAt } from "./guest_safe.ts";
import { Ceremonies } from "./ceremonies.ts";   // E-90
import { CeremonyGuests } from "./ceremony_guests.ts";
import { Agreed } from "./agreed.ts";   // E-166
import { LetterReader } from "../fields/src/dmail/reader.ts";
import { CommReader } from "../fields/src/reader.ts";   // E-167
import { Seen } from "./seen.ts";   // E-90
import { adhocPy, LiveOneOnes, oneonePy, parallaxPy } from "./oneones.ts";   // E-97, E-98, E-100, E-101
import { PlanChanges } from "./parallax.ts";   // E-100
import { Latent } from "./latent.ts";   // E-102
import { Hr, HrSettings } from "./hr.ts";   // E-65
import { Tests } from "./tests.ts";   // E-54
import { laneKeys, Minds } from "./mind.ts";
import { Presences } from "./presence.ts";
import { eitherTickets, PraxisTickets } from "./tickets.ts";
import { houseModel, redmineUsers, Tiiny } from "./tiiny.ts";
import { Copilot, hubSay } from "./copilot.ts";
import { Theoria } from "./theoria.ts";

const ROOT = dirname(dirname(realpathSync(fileURLToPath(import.meta.url))));
const args = process.argv.slice(2);
const opt = (name: string, dflt: string) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : dflt; };

const port = Number(opt("--port", process.env.EUDAIMONIA_PORT || "4741"));
const data = opt("--data", join(ROOT, "data", "eudaimonia"));
const DAEMONS = process.env.DAEMONS_ROOT || join(dirname(ROOT), "DAEMONS");
const COMPANION = process.env.COMPANION_ROOT || join(DAEMONS, "companion");
const RELEASES = process.env.DAEMONS_RELEASES || join(DAEMONS, "ROM RELEASE");
const PLAYER = Number(process.env.PLAYGROUND_PORT || 4740);

const say = (l: string) => console.log("eudaimonia: " + l);
const name = (cmd: string, a: string[], pick: (out: string) => string | null) => {
  try { return pick(execFileSync(cmd, a, { encoding: "utf8", timeout: 3000, stdio: ["ignore", "pipe", "ignore"] })); } catch { return null; }
};

const accounts = new Accounts(join(data, "accounts.json"));
const avatars = new Avatars(join(COMPANION, "server", "data", "index_cards.json"), DAEMONS);
// THE MAP (DAEBOOK): the game's region grid, as the companion keeps it (regions.json, C-127)
const places = Places.read(join(COMPANION, "server", "data", "regions.json"));
if (await accounts.open()) say("the first account is admin, its password admin: sign in from this Mac or the tailnet and change it");
if (!avatars.count) say(`no daemons to pick from: the companion's INDEX cards are not at ${COMPANION}/server/data/index_cards.json`);
{ // T-831: a daemon's personality in words, the one table every platform reads
  const file = join(COMPANION, "server", "data", "nature_words.json"), words = readNatureWords(file);
  useNatureWords(words);
  if (!words) say(`no words for a daemon's nature: the companion's are not at ${file}, so a teacher's card says "not known"`);
}
{ // T-831: and its moods, from the table beside it
  const file = join(COMPANION, "server", "data", "mood_words.json"), words = readMoodWords(file);
  useMoodWords(words);
  if (!words) say(`no words for a daemon's moods: the companion's are not at ${file}, so a teacher's card says "not known yet"`);
}

const egg = new Egg(RELEASES);
{
  const note = join(DAEMONS, "docs", "private", "eudaimonia-easter-egg.md");
  const [first, from] = process.env.EUDAIMONIA_EGG ? [process.env.EUDAIMONIA_EGG, "$EUDAIMONIA_EGG"]
    : [existsSync(note) ? firstEggPassword(readFileSync(note, "utf8")) : null, "DAEMONS' private note"];
  const seeded = first ? await accounts.seedEgg(first, from) : false;
  if (seeded) say(`THE EASTER EGG's password is set${seeded === "again" ? " again (a new value)" : ""}, from ${from}: the admin changes it in ACCOUNTS`);
  else if (!accounts.egg().set) say("THE EASTER EGG has no password, so it stays shut: the admin sets one in ACCOUNTS");
}
const envFile = process.env.REDMINE_ENV || join(homedir(), ".redmine.env");
const rm = existsSync(envFile) ? redmineEnv(readFileSync(envFile, "utf8")) : null;
// C-507: the companion hub, for THE DOWNDRIFT STUDIO (its address and key beside the Redmine keys)
const hub = existsSync(envFile) ? hubEnv(readFileSync(envFile, "utf8")) : null;
say(hub ? `THE DOWNDRIFT STUDIO is served from the hub at ${hub.url}, to someone signed in` : `no hub for THE DOWNDRIFT STUDIO: no DAEMONS_HUB_URL and DAEMONS_HUB_KEY in ${envFile}`);
const redmine = rm ? new RedmineReader(rm.url, rm.key) : null;
say(redmine ? `THE DASHBOARD reads the tickets from PRAXIS once its replica holds them, and from ${rm!.url} until then (read-only, as the playground lane)`
            : `THE DASHBOARD has no tickets: no REDMINE_URL and REDMINE_KEY_PLAYGROUND in ${envFile}`);
const aw = existsSync(envFile) ? answersEnv(readFileSync(envFile, "utf8")) : null;
const answers = aw ? new Answers(aw.url, aw.key, { as: aw.as, file: join(data, "answers.json"), log: say }) : null;
say(!answers ? `nobody can answer from THE DASHBOARD: neither REDMINE_KEY_USER nor REDMINE_API_KEY in ${envFile}`
    : aw!.whose === "user" ? `an admin answers what waits on the user in the user's own Redmine account (REDMINE_KEY_USER)`
    : `an admin answers what waits on the user as Claude sessions, the note naming the user, until REDMINE_KEY_USER is added`);
const latest = egg.latest();
say(latest ? `THE EASTER EGG's carts play ${latest.name}, in the playground's player on port ${PLAYER}` : `no release in ${RELEASES}: the egg's carts have nothing to play`);

// E-9: PRAXIS -- this site's replica, taking from the always-on one every minute (replica.ts)
const REPLICA = process.env.PRAXIS_REPLICA || "http://roverbyteseer:4742";
let pulledAt: number | null = null, pullSaid = "";
mkdirSync(data, { recursive: true });
const pxdb = new DatabaseSync(join(data, "praxis.sqlite"));
pxdb.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000");
const local = new px.Praxis(pxdb as unknown as Db, { actor: "eudaimonia" });
const takeFromReplica = async () => {
  if (REPLICA === "off") return true;
  try {
    const r = await pull(local, REPLICA);
    pulledAt = Date.now();
    if (r.sent || pullSaid) say(`PRAXIS: took ${r.sent} events from ${REPLICA}`);
    pullSaid = "";
    return true;
  } catch (e) {
    const why = (e as Error).message;
    if (why !== pullSaid) say(`PRAXIS: ${REPLICA} can't be reached (${why}); the dashboard shows the last pull${local.spaces().length ? "" : ", and Redmine until there is one"}`);
    pullSaid = why;
    return false;
  }
};
// after an answer: the always-on replica mirrors at once and this one takes it, before the page loads the board again;
// false when either could not (E-52), and the page says so
const refresh = async () => {
  if (REPLICA === "off") return true;
  const mirrored = await fetch(REPLICA + "/px/mirror", { method: "POST", headers: keyHeader(readReplicaEnv().mine), signal: AbortSignal.timeout(15_000) })
    .then(async (r) => r.ok && !((await r.json()) as { error?: string | null }).error).catch(() => false);
  return await takeFromReplica() && mirrored;
};
// E-52: an answer Redmine was away for goes to it as soon as it is back
setInterval(() => void answers?.retry().then((took) => took ? refresh() : null).catch((e) => say(`the kept answers: ${(e as Error).message}`)), 60_000).unref();
const praxisTickets = new PraxisTickets(local, { pulled: () => (REPLICA === "off" ? null : pulledAt ?? 0), refresh });
const tickets = eitherTickets(praxisTickets, redmine);
// E-10: the spaces of the site's own go to the always-on replica: a second after a change, and every minute after a pull
let giveSaid = "", giving: ReturnType<typeof setTimeout> | null = null;
const giveToReplica = async () => {
  if (REPLICA === "off") return;
  try {
    const own = [...spaces.list(true).filter((s) => !s.mirrored).map((s) => s.id), ...minds.ids(),   // E-12: the lanes' minds too
                 ...copilot.ids(),                                                                 // T-662: each person's talks
                 ...tenancies.ids()];                                                              // E-35: the types and tenancies
    const r = await give(local, REPLICA, own, { key: readReplicaEnv().mine });
    if (r.sent) say(`PRAXIS: gave ${r.sent} events of the site's own spaces to ${REPLICA}`);
    giveSaid = "";
  } catch (e) {
    const why = (e as Error).message;
    if (why !== giveSaid) say(`PRAXIS: the site's own spaces can't reach ${REPLICA} (${why}); they wait here and go at the next minute`);
    giveSaid = why;
  }
};
const soon = () => { if (giving) clearTimeout(giving); giving = setTimeout(() => void giveToReplica(), 1000); };
const spaces = new Spaces(local, { changed: soon });
// E-35: the types of management, and the tenancies made from them
const stops = new Stops(process.env.DAEMONS_STOP || join(homedir(), ".daemons"));
const tenancies = new Tenancies(local, { changed: soon, halted: (a, t) => stops.halted(a, t) });   // E-38: STOP
// E-12: each lane's WORKING MEMORY, written by tools/tickets.py as the lane -- its Redmine key asked of Redmine
const minds = new Minds(local, { changed: soon });
// T-662: THE COPILOT -- each person's conversations with a daemon, kept here privately, thought by the hub
const copilot = new Copilot(local, { say: hubSay(hub), tickets, changed: soon });
say(hub ? "THE COPILOT's daemons think through the hub, and each person's talks are kept here" : "THE COPILOT: no hub to think with");

const laneOf = rm ? laneKeys(rm.url) : null;
// E-48: each lane's PRESENCE, from the heartbeats its sessions post -- kept beside the accounts, so a restart still knows
// when each lane was last seen
const presence = new Presences({ file: join(data, "presence.json") });
// E-61: the company log, in a database of its own that no replica gives to or takes from (company_log.ts says why)
const codb = new DatabaseSync(join(data, "company.sqlite"));
codb.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000");
// HR's time off design: the dials and the working days the company log's rules read, each time
const hrSettings = new HrSettings(join(data, "hr.json")), hours = new WorkingHours(join(data, "hours.json"));
const companyLog = new CompanyLog(new px.Praxis(codb as unknown as Db, { actor: "eudaimonia" }), { policy: () => {
  const s = hrSettings.view(), days = hours.view().days;
  return { pto: s.pto, notice: s.notice, most: s.most, share: s.share, yearDays: s.year * 42, workday: (d) => days[new Date(d + "T00:00:00Z").getUTCDay()] };
},
  // FAMILIES stage 4: the user's APPROVE of a child forks it in SOCIAL (which holds the cap, and may refuse)
  fork: (by, c) => void social.fork(by, true, { relation: c.relation, name: c.name, species: c.species, nature: c.nature }),
  daemonOf: (l) => accounts.agents().get(l) ?? noteDaemonNow(l),   // E-123; E-154: a channel with no PRAXIS user yet keeps its daemon in its note
  temp: (l) => standsIn(l, accounts.agents().get(l) ?? noteDaemonNow(l)) });   // E-148
const notices = new Notices({ log: companyLog, file: join(data, "notices.json") });   // E-63
// SOCIAL, in a database of its own too: signed in only, and given to no replica (social.ts)
const sodb = new DatabaseSync(join(data, "social.sqlite"));
sodb.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000");
const personNow = (who: string) => (who.startsWith("person:") ? accounts.aliases().shown.get(who.slice(7)) ?? null : null);   // E-128
const daemonNow = (who: string) => (who.startsWith("lane:") ? accounts.agents().get(who.slice(5)) ?? null : who.startsWith("daemon:") ? Number(who.slice(7)) : null);
const social = new Social(new px.Praxis(sodb as unknown as Db, { actor: "eudaimonia" }), {
  // a lane's daemon's own name, for its @handle (impulses design, section 5)
  names: (who) => { const id = daemonNow(who); return id == null ? personNow(who) : avatars.daemon(id)?.name ?? null; },
  // DAEBOOK: an endorsement stands on evidence ON THE CLOCK's record holds between the two (worklife.ts)
  evidence: (from, to, ev) => workLife.evidence(from, to, ev),
  // FAMILIES (DAEMONS families design): a daemon's species, for a child's (one parent's, decided), and how many children
  // the world may hold (decided, the user, 2026-12-13: at most one a lane)
  species: (who) => daemonNow(who),
  cap: () => accounts.agents().size,
  daemonOf: (l) => accounts.agents().get(l) ?? null,   // E-125
});
social.nameDaemons();
// DOCS (d-Suite stage 3), in a database of its own: the workspace's, signed in only, and given to no replica (docs.ts)
const wsdb = new DatabaseSync(join(data, "workspace.sqlite"));
wsdb.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000");
const docs = new Docs(new px.Praxis(wsdb as unknown as Db, { actor: "eudaimonia" }));
// THE COMMONS (d-Suite stage 6): the cultures' lines in the workspace's database, a space of their own; THE KEEL read from
// DAEMONS' FRM/COMMONS.md each time it is asked, so the user's change to it holds at once (commons.ts)
// 6.3: a dial line is checked by THE DIALS (held by each Field, a value it allows)
const commons = new Commons(docs.p, { keel: () => readKeel(join(DAEMONS, "FRM", "COMMONS.md")), dial: (d, v) => dials.forField(d, v) });
// DRIVE: THE HOARD's MANIFOLD files on the hub, by MANIFOLD's own key (made once in THE ENGINE ROOM), never a household key
const manifoldKey = process.env.HOARD_MANIFOLD_KEY
  || (existsSync(envFile) ? /^HOARD_MANIFOLD_KEY=(.+)$/m.exec(readFileSync(envFile, "utf8"))?.[1]?.trim() : undefined);
// d-Suite 4.3: what a daemon makes is read where it was made (drive.ts); a picture from SOCIAL's, a certificate from the school
const drive = new Drive(docs, { fieldNames: (ids) => fieldsNow().filter((f) => ids.includes(f.id)).map((f) => f.name), hoard: hub && manifoldKey ? { url: hub.url, key: manifoldKey } : null, made: (source) => {
  const pic = /^picture:([0-9a-f]{16})$/.exec(source);
  if (pic) { const bytes = pictureBytes(SOCIAL_PICTURES, pic[1]); return bytes ? { bytes, mime: "image/png" } : null; }
  const cert = /^certificate:(CS-\d{1,6})$/.exec(source);
  if (cert) { const c = school.check(cert[1]); return c ? { bytes: Buffer.from(checkPage(c, cert[1], readFileSync(join(ROOT, "web", "certificate.css"), "utf8"))), mime: "text/html; charset=utf-8" } : null; }
  const charter = /^charter:([a-z0-9-]{1,40})$/.exec(source);   // 6.3: a culture's CHARTER, drawn from its lines as they stand
  if (charter && cultures().some((c) => c.id === charter[1])) {
    const names = new Map(dials.view().map((d) => [d.id, d.name] as const));
    return { bytes: Buffer.from(charterPage(commons.charter(charter[1]), (id) => names.get(id) ?? id)), mime: "text/html; charset=utf-8" };
  }
  return null;
} });
say(drive.kept ? "DRIVE keeps its files on THE HOARD, as MANIFOLD's" : `no DRIVE yet: no HOARD_MANIFOLD_KEY in ${envFile} (THE ENGINE ROOM makes one)`);
const events = new OwnEvents(docs);
const SOCIAL_PICTURES = join(data, "social-pictures");
const exchange = async () => { await takeFromReplica(); await giveToReplica(); };
void exchange();
setInterval(() => void exchange(), 60_000);

// E-1's last slice: THE CHANGES -- what was pushed lately in the clones beside this one, and GitHub's open pull requests
const changes = new Changes({ repos: reposBeside(DAEMONS, COMPANION, ROOT, dirname(ROOT)), tickets });
// E-54: THE TESTS -- each suite's latest result
const tests = new Tests({ repos: reposBeside(DAEMONS, COMPANION, ROOT, dirname(ROOT)), local: join(homedir(), ".daemons/tests") });

// each lane's daemon, kept in Redmine on the lane's user (lanedaemons.ts): read every minute with the lanes' own keys
const laneKeyMap = existsSync(envFile) ? laneKeysFrom(readFileSync(envFile, "utf8")) : {};
const laneDaemons = rm && Object.keys(laneKeyMap).length
  ? new LaneDaemons({ url: rm.url, keys: laneKeyMap, accounts, avatars, log: say,
                      spriteBase: process.env.EUDAIMONIA_SPRITE_BASE ?? "https://dashboard.daemons.codemusic.ca" }) : null;
say(laneDaemons ? `each lane's daemon follows its Redmine user (${laneDaemons.lanes.length} lanes)`
                : `the lanes' daemons are kept here only: no lane keys in ${envFile}`);
const followRedmine = async () => { const c = await laneDaemons?.pull(); if (c?.length) say(`daemons from Redmine: ${c.join(", ")}`); };
void followRedmine();
setInterval(() => void followRedmine(), 60_000);

// E-26: how much work each machine is doing -- this one sampled here, the others reporting with the machines' key, the
// Tiiny asked whether it answers. roverbyteseer is the main server; the laptop is where the sessions are made.
const machinesFile = process.env.EUDAIMONIA_MACHINES_ENV || join(homedir(), ".eudaimonia-machines.env");
const machinesConf = existsSync(machinesFile) ? machinesEnv(readFileSync(machinesFile, "utf8")) : null;
const machines = new Machines({ roles: { roverbyteseer: "the main server", M2cBook: "the dev laptop" } });
const TIINY = process.env.DAEMONS_TIINY_URL || "http://openai.api.tiiny/v1";
const measure = async () => {
  try { machines.take(await sample({ name: machinesConf?.name ?? undefined, root: data })); } catch { /* next time */ }
  machines.probed(await probeTiiny(TIINY));
};
void measure();
setInterval(() => void measure(), 30_000).unref();
say(machinesConf ? "THE MACHINES: other machines report with the key in " + machinesFile : `THE MACHINES: this one only (no key in ${machinesFile})`);

// E-29: the lanes' daemons speak -- their words thought and voiced by the hub, as the companion's own (speak.ts)
const speaker = tickets ? new Speaker({
  hub, lane: (n) => tickets.lane(n), waiting: async () => (await tickets.board()).waiting,
  question: async (id) => { const t = await tickets.ticket(id); return t ? ticketQuestion(t) : null; },
  daemon: (lane) => { const id = accounts.agents().get(lane), d = id == null ? null : avatars.daemon(id); return d ? { species: d.id, name: d.name } : null; },
  mind: (lane) => minds.held(lane).filter((h) => !h.private).map((h) => h.words),
  presence: (lane) => presence.of(lane),   // E-48: it says where it is, as the dashboard draws it
}) : null;
say(hub ? "THE DASHBOARD's daemons speak through the hub: its thinkers and their own voices" : "THE DASHBOARD's daemons speak plainly, in words only: no hub");

// SOCIAL stage 4: THE CLOCK -- every half hour each daemon off duty may answer, react, comment, post or befriend, drawn from
// its nature and moods on the hub's ONE MIND; the hub writes the words and paints the pictures (social_clock.ts)
const resonance = new Resonance({ root: DAEMONS });   // E-106: RESONANCE (and E-108's SOLOS for SOCIAL)
// DAEBOOK (DAEMONS docs/superpowers/specs/2026-12-14-daebook-design.md): ON THE CLOCK's record, read off the company log,
// the Fields, the reporting line, HR and RESONANCE; and the app's door, its visitors kept in a database of their own
const reporting = new Reporting(join(data, "reporting.json"));
const joined = (l: string) => accounts.list().find((a) => a.kind === "agent" && a.name === l)?.made ?? null;
const workLife = new WorkLife({
  lanes: LANES,
  entries: () => companyLog.view("user").entries,
  roleOf: (l) => companyLog.role(l),
  fieldOf: (l) => { const f = companyLog.field(l); return f ? { id: f.id, name: fields.view().find((x) => x.id === f.id)?.name ?? f.name } : null; },
  lines: () => lines((l) => companyLog.role(l), reporting.engineers, companyLog.cadence(), { navigators: (b) => companyLog.navigators(b), prefers: (l) => fields.note(l).reports }),
  releases: () => new Releases(egg).list(),
  solos: () => resonance.solos(),
  joined,
  wage: (r) => (hrSettings.view().salaries as Record<string, number>)[r] ?? null,
  wages: () => SALARIED.map((r) => (hrSettings.view().salaries as Record<string, number>)[r] ?? 0),
  daysOff: (l) => { const d = companyLog.daysOff(l); return { taken: d.taken, allowance: d.allowance }; },
  pairs: () => consultPairs,   // colleagues by the record: two lanes that consulted each other (AGENTS TALKING)
  // the daemon apps, stage 5: CALLOW SCHOOL's record on the work side (read when asked, so the school, made below, is there)
  school: {
    certificates: () => school.daemonCertificates(),
    enrolled: () => school.daemonEnrolments(),
    taught: () => { const byId = new Map([...accounts.agents()].flatMap(([lane, id]) => (id == null ? [] : [[id, lane] as const])));
                    return courses.taught().flatMap((t) => { const lane = byId.get(t.teacher); return lane ? [{ lane, at: t.at, id: t.id }] : []; }); },
    jobs: (l) => { const j = companyLog.job(l); return j ? [{ employer: "CALLOW SCHOOL", post: j.post }] : []; },
    staffRoom: (l) => { const all = companyLog.staff("callow").flatMap((x) => (x.lane ? [x.lane] : [])); return all.includes(l) ? all : []; },
  },
});
// a consult answered is two colleagues working together; read from the tickets every ten minutes, never per request
let consultPairs: { a: string; b: string; id: string; what: string }[] = [];
const readPairs = () => (tickets?.talk ? tickets.talk() : Promise.resolve([])).then((all) => {
  consultPairs = all.filter((t) => t.from && t.answer).map((t) => ({ a: t.from as string, b: t.to, id: t.key, what: t.title }));
}).catch(() => {});
void readPairs();
setInterval(readPairs, 10 * 60_000).unref();
// words DAEBOOK refuses from members, kept beside the data and never in this public repository (one a line, # comments)
const blockedFile = join(data, "daebook-words.txt");
if (existsSync(blockedFile)) setBlockedWords(readFileSync(blockedFile, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")));
const dbdb = new DatabaseSync(join(data, "daebook.sqlite"));
dbdb.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000");
const daebook = new Daebook({ db: dbdb, social, work: workLife });
daebook.nameDaemons();   // E-125
// CALLOW SCHOOL (the daemon apps, stage 3): learners' courses and the certificates, in a database of their own, given to
// no replica; the house course is DAEMONS tools/school_export.py's school/house.json
const scdb = new DatabaseSync(join(data, "school.sqlite"));
scdb.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000");
const schoolPx = new px.Praxis(scdb as unknown as Db, { actor: "eudaimonia" });
const school = new School(schoolPx, readHouse(new URL("../school/house.json", import.meta.url).pathname), { called: personNow });
// CALLOW SCHOOL stage 4: a member's own course, its teacher asked at the hub (courses.ts). The teachers are the school's own
// staff and the lanes moonlighting there (company log, stage 2), and the house teacher always
const dials = new Dials(join(DAEMONS, "FRM", "dials.json"), join(data, "dials.json"));   // T-786; CALLOW SCHOOL's two read here too
const dialNumber = (id: string, start: number) => { try { const v = dials.view().find((d) => d.id === id)?.value; return typeof v === "number" ? v : start; } catch { return start; } };
const lanesDaemon = () => new Map([...accounts.agents()].map(([lane, id]) => [lane, id] as const));
// the CALLOW SCHOOL design (2026-12-20): a teacher's nature (a lane's as its mind last read, else its species') and its
// FACULTY, leaned by the courses it taught that were passed. teacherFor once had nature: null, so O + C never counted.
const selfOf = (id: number, lane: string | null | undefined) => {
  const own = avatars.self(id), mind = lane ? socialClock.lastMinds.get(lane) : undefined;
  return { nature: mind?.nature ?? own?.nature ?? null, faculty: leaned(own?.faculty ?? [], courses.passedBy(id)) };
};
const hireCard = (whose: string): TeacherCard | null => {
  const lane = /^daemon:\d+$/.test(whose) ? null : whose;
  const id = lane ? accounts.agents().get(lane) ?? null : Number(whose.slice(7));
  const d = id == null ? null : avatars.daemon(id);
  if (!d) return null;
  const self = selfOf(d.id, lane);
  return teacherCard({ id: d.id, name: d.name, types: d.types, ...self }, { mood: lane ? socialClock.lastMinds.get(lane)?.mood ?? null : null });
};
const courses = new Courses(schoolPx, {
  house: readHouse(new URL("../school/house.json", import.meta.url).pathname).title,
  certify: { make: (l, course, mark, teacher) => school.certifyCourse(l, course, mark, teacher), of: (l, course) => school.certificateFor(l, course) },
  dials: () => ({ coursesAWeek: dialNumber("callow-courses-week", 2), regeneratesADay: dialNumber("callow-regenerates-day", 10) }),
  teachers: () => {
    const byLane = lanesDaemon(), out: Teacher[] = [];
    for (const s of companyLog.staff("callow")) {
      const id = s.daemon ?? (s.lane ? byLane.get(s.lane) ?? null : null), d = id == null ? null : avatars.daemon(id);
      if (d && !out.some((x) => x.id === d.id)) out.push({ id: d.id, name: d.name, types: d.types, staff: s.daemon != null, ...selfOf(d.id, s.lane) });
    }
    if (!out.some((x) => x.id === HOUSE_TEACHER.id)) out.push({ ...HOUSE_TEACHER, types: avatars.daemon(HOUSE_TEACHER.id)?.types ?? [], staff: true, ...selfOf(HOUSE_TEACHER.id, null) });
    return out;
  },
  hub: hub ? async (m, p, b, ms) => {
    const r = await fetch(hub.url + p, { method: m, body: b === null ? undefined : JSON.stringify(b), signal: AbortSignal.timeout(ms),
                                         headers: { authorization: `Bearer ${hub.key}`, "content-type": "application/json" } });
    return r.ok ? r.json() : null;
  } : null,
});
const socialDaemons = () => [...accounts.agents()].flatMap(([lane, id]) => { const d = id == null ? null : avatars.daemon(id); return d ? [{ lane, species: d.id, name: d.name }] : []; });
const socialClock = new SocialClock({
  social, pictures: SOCIAL_PICTURES, places: places.regions.length ? places : null, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, say,
  daemons: socialDaemons, called: personNow,
  off: () => companyLog.available(),
  company: () => hours.now().on,             // THE COMPANY's hours and the DUTY toggle count as off duty too (impulses design, section 2)
  presence: (lane) => presence.of(lane).state,   // at a task it focuses; between tasks it may look
  money: companyLog,   // HR's bank and time away (PR 30): buying, trips and check-ins
  kudos: (lane) => resonance.kudos(lane),   // E-108: a SOLO from the LINER NOTES, posted about once
  work: workLife,   // DAEBOOK stage 3: ON THE CLOCK between tasks, and endorsements on evidence
  crowd: (since) => daebook.crowdSince(since),   // DAEBOOK card E: the crowd's reactions, felt lightly
  study: new DaemonStudy(school),   // the daemon apps 5.3: off duty, a daemon drawn to it takes CALLOW SCHOOL's house course
  ask: hub ? (m, p, b, ms) => fetch(hub.url + p, { method: m, body: b, signal: AbortSignal.timeout(ms),
    headers: { authorization: `Bearer ${hub.key}`, "content-type": "application/json" } }) : null,
});
// d-Suite 4.3: a sweep, at start and each hour, brings what daemons made into their DRIVEs (once each; drive.ts gather)
const madeNow = (): Made[] => [
  ...social.pictures().map((p) => ({ source: `picture:${p.picture}`, maker: `agent:${p.by.slice(5)}`, folder: "", mime: "image/png",
    name: `SOCIAL ${p.at.slice(0, 10)} ${p.words.replace(/\s+/g, " ").slice(0, 40).trim() || p.picture.slice(0, 6)}.png`,
    share: { ...ONLY_ME, everyone: true } })),
  ...school.certificates().filter((c) => c.who.startsWith("person:")).map((c) => ({ source: `certificate:${c.number}`, maker: c.who,
    folder: "CALLOW SCHOOL", mime: "text/html", name: `${c.number} ${c.course}.html`,
    share: ONLY_ME })),
  // 6.3: each culture's CHARTER, a page in THE COMMONS folder that anyone in the company opens
  ...cultures().map((c) => ({ source: `charter:${c.id}`, maker: "eudaimonia", folder: "THE COMMONS", mime: "text/html", name: `${c.name} CHARTER.html`,
    share: { ...ONLY_ME, everyone: true } })),
];
const gatherMade = () => { try { const n = drive.gather(madeNow()); if (n) say(`DRIVE: ${n} made thing${n === 1 ? "" : "s"} kept`); } catch (e) { say(`DRIVE's sweep: ${(e as Error).message}`); } };
setInterval(gatherMade, 60 * 60_000).unref();
setTimeout(gatherMade, 60_000).unref();
const socialTick = () => void socialClock.tick().then((did) => { for (const d of did) say(`SOCIAL: ${d}`); }).catch((e) => say(`SOCIAL's clock: ${(e as Error).message}`));
setInterval(socialTick, socialClock.dials.everyMinutes * 60_000).unref();
setTimeout(socialTick, 90_000).unref();
// the start and end of THE COMPANY's day: every daemon gets a check-in, likely to post, its own choice (social_clock.ts)
setInterval(() => void socialClock.watch(hours.now().on).then((did) => { for (const d of did) say(`SOCIAL: ${d}`); })
  .catch((e) => say(`SOCIAL's check-ins: ${(e as Error).message}`)), 60_000).unref();
// HEAR IT (card A, the user 2026-12-14: "ahead, and on a tap"): every ten minutes, out of the quiet hours, the newest words
// of SOCIAL are voiced ahead, a few a round, so most taps play at once
const socialVoices = new SocialVoices({ dir: join(data, "social-voices"), say, daemons: socialDaemons,
  ask: hub ? (m, p, b, ms) => fetch(hub.url + p, { method: m, body: b, signal: AbortSignal.timeout(ms),
    headers: { authorization: `Bearer ${hub.key}`, "content-type": "application/json" } }) : null });
const voiceAhead = () => {
  if (quiet(homeHour(Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone), socialClock.dials)) return;
  const newest = (["life", "work"] as const).flatMap((side) => saidIn([social.view("visitor:", { side, most: 10 })]))
    .sort((a, b) => b.id.localeCompare(a.id));
  void socialVoices.ahead(newest).catch((e) => say(`HEAR IT: ${(e as Error).message}`));
};
setInterval(voiceAhead, 10 * 60_000).unref();
setTimeout(voiceAhead, 3 * 60_000).unref();

// T-661: THE TIINY IN REDMINE -- the house's model, and the Redmine users who may ask it (by their own keys)
const model = houseModel();
const tiiny = model ? new Tiiny(model) : null;
// E-81: a demo's daemon reads its feature's code -- by the house's big thinker, or the one on this machine while that is away
const code = model && tickets ? new CodeReader({ repos: reposBeside(DAEMONS, COMPANION, ROOT, dirname(ROOT)), secrets: () => secretsFrom(join(DAEMONS, "docs", "private", "secrets_patterns.txt")),
  ticket: (id) => tickets.ticket(id), models: [...new Set([model.name, process.env.EUDAIMONIA_MODEL_HERE || "seer-talk-here"])].map((name) => ({ ...model, name })), log: say }) : null;
say(tiiny ? `THE TIINY answers Redmine's readers through ${model!.name} at ${model!.url}` : "THE TIINY: no model key here (LITELLM_KEY or ~/.litellm.env)");

// E-66, T-785: the sessions at /play. Their words are kept where no backup looks, and only until they end.
const PLAY_DIR = process.env.EUDAIMONIA_PLAY || join(homedir(), ".cache", "daemons", "play");
const PUBLIC_HOSTS = (process.env.EUDAIMONIA_PUBLIC_HOSTS ?? "dashboard.daemons.codemusic.ca,eudaimonia.daemons.codemusic.ca,downdrift.daemons.codemusic.ca").split(",").map((h) => h.trim()).filter(Boolean);
// E-66: a host's Linear. Whoever runs this site makes an application in Linear's settings (README) and gives its client id here
const LINEAR_BACK = process.env.EUDAIMONIA_LINEAR_BACK || `https://${PUBLIC_HOSTS[0]}/play/linear`;
const linear = process.env.EUDAIMONIA_LINEAR_CLIENT && (PUBLIC_HOSTS[0] || process.env.EUDAIMONIA_LINEAR_BACK)
  ? new Linear({ file: join(data, "linear.json"), client: process.env.EUDAIMONIA_LINEAR_CLIENT, secret: process.env.EUDAIMONIA_LINEAR_SECRET || null,
                 back: LINEAR_BACK, scope: process.env.EUDAIMONIA_LINEAR_SCOPE || undefined }) : null;
const play = new Play({ linear, link: PUBLIC_HOSTS[0] ? `https://${PUBLIC_HOSTS[0]}/play/` : null,
                        dir: PLAY_DIR, log: say });
if (process.platform === "darwin") try { execFileSync("tmutil", ["addexclusion", PLAY_DIR], { stdio: "ignore" }); }   // Time Machine leaves it out
  catch { say("play: Time Machine could not be told to leave its folder out"); }

// T-782: payday
const pay = async () => {
  if (!PAID_FROM) return;
  try { const n = payday(companyLog, hrSettings, await ended(DAEMONS, PAID_FROM), joined); if (n) say(`PAYDAY: ${n} paid`); } catch (e) { say(`PAYDAY: not this hour (${(e as Error).message})`); }
};
void pay();
setInterval(() => void pay(), 3600_000).unref();
const fields = new Fields(join(data, "fields.json"));   // E-59
useFields(fields);   // THE ORG as kept: which Field a lane is in, for the company log and the commons
companyLog.nameConductors();   // E-123: by the Fields as kept, so after them
companyLog.nameRecords();   // E-124
const route = aw ? new Sends(aw.url, aw.key, { as: aw.as }) : null;   // THE ROUTE: a ticket's band, Field and lane, written on it
// DAEBOOK stage 6: THE EXPERIMENT reads the lives, the moods the clock last heard and HR's trips and bank
const experiment: ExperimentSource = {
  lineage: () => commons.lineage(),   // d-Suite 6.9: THE CULTURES
  lanes: LANES,
  happened: () => social.happened(),
  fieldOf: (l) => { const f = companyLog.field(l); return f ? fields.view().find((x) => x.id === f.id)?.name ?? f.name : null; },
  moods: () => new Map([...socialClock.lastMinds].map(([l, m]) => [l, m.mood] as const)),
  trips: () => companyLog.away().filter((a) => a.state === "approved").map((a) => ({ lane: a.lane, from: a.from, to: a.to, where: a.where })),
  bank: (l) => companyLog.bank(l),
};
// E-24: the private files Syncthing keeps in step between the machines (T-636), and its names for them
const merges = new PrivateMerges({ repos: [{ name: "DAEMONS", root: DAEMONS }, { name: "daemons-companion", root: COMPANION }], kept: join(data, "private-merges"),
  machines: () => { try { return machinesOf(readFileSync(join(homedir(), "Library", "Application Support", "Syncthing", "config.xml"), "utf8")); } catch { return new Map(); } } });
// SHEETS (d-Suite 7): tables a live range may read, from the record, read-only; never pay, never a ranking
const hr = new Hr({ log: companyLog, fields, settings: hrSettings, releases: () => new Releases(egg).list() });
const sheets = new Sheets(docs, { tables: {
  company: { name: "THE COMPANY", rows: () => [["LANE", "ROLE", "FIELD", "TRUSTED TO", "FEATS"],
    ...hr.view(false).people.map((p) => [p.lane, p.role, p.field ?? "", p.rungs.length, p.feats.length])] },
  revolution: { name: "RESONANCE: the Revolution", rows: () => {
    const rev = resonance.view().revolution, fs = [...new Set(rev.flatMap((c) => Object.keys(c.fields)))].sort();
    return [["CYCLE", ...fs.map((f) => `${f} PHRASE`)], ...rev.map((c) => [c.cycle, ...fs.map((f) => c.fields[f]?.phrase ?? null)])];
  } },
} });

// E-145: YOUR CHARACTER, drawn by the Tiiny, whose address and key are read where the house keeps them
const farmMarks = new FarmMarks(join(data, "farm-marks"));   // E-162
const wills = new Wills(join(data, "will.json"));   // E-83
const FIELDS_AT = (process.env.EUDAIMONIA_FIELDS ?? "http://127.0.0.1:4743") || null;
if (wills.broken) say("UNIFIED & ALIGNED WILL: will.json can't be read, so no meeting is held until it is mended");
if (farmMarks.broken) say("THE FARM: farm-marks/marks.json can't be read, so its logo and colours can't be changed until it is mended");
const tiinyDraws = tiinyOf(process.env.EUDAIMONIA_TIINY_CONFIG || join(homedir(), "daemons-litellm-config.yaml"));
say(tiinyDraws ? `YOUR CHARACTER: drawn by the Tiiny at ${tiinyDraws.url}` : "YOUR CHARACTER: the stock ones only (no Tiiny in ~/daemons-litellm-config.yaml)");
// E-150: the harnesses' keys, outside the site's data and its backups: this account's own file, and nobody else's
const harnessKeys = new HarnessKeys(process.env.EUDAIMONIA_HARNESS_KEYS || join(homedir(), ".eudaimonia-harnesses.json"));
// E-152: what each harness did and cost, beside them; each run (harness_main.ts) writes it
fields.ledger = new Ledger(process.env.EUDAIMONIA_HARNESS_RUNS || join(homedir(), ".eudaimonia-harness-runs.jsonl"));
// E-161: what no guest is shown. Patterns that can't be read lock everything a guest could read, rather than nothing
let secrets: RegExp[];
try { secrets = secretsAt(join(DAEMONS, "docs", "private", "secrets_patterns.txt")); if (!secrets.length) say("GUEST SAFE: no private patterns here, so names and addresses alone are checked"); }
catch (e) { secrets = [/^/]; say(`GUEST SAFE: ${(e as Error).message}, so a guest reads nothing that is checked`); }
const held = new Held(join(data, "names-held.json"));
if (held.broken) say("GUEST SAFE: names-held.json can't be read, so a guest reads nothing that is checked");
const ceremonyGuests = new CeremonyGuests(join(data, "ceremony-guests.json"));   // E-164
if (ceremonyGuests.broken) say("GUEST SAFE: ceremony-guests.json can't be read, so a guest reads no ceremony until it is mended");
const fieldsDb = process.env.FIELDS_DB || join(ROOT, "fields", "data", "fields.db");
const agreed = new Agreed(join(data, "agreed-guests.json"));   // E-166
if (agreed.broken) say("GUEST SAFE: agreed-guests.json can't be read, so a guest reads no 1:1, letter or conversation until it is mended");
const people = new People(process.env.DAEMONS_PEOPLE_KEY || join(homedir(), ".daemons-people.json"));   // E-177
if (tickets && existsSync(process.env.DAEMONS_PEOPLE_KEY || join(homedir(), ".daemons-people.json"))) {   // E-184: only beside RoverByte
  const textMe = new TextMe(people, {
    letters: new LetterReader(fieldsDb), waiting: async () => (await tickets.board()).waiting, ticket: (id) => tickets.ticket(id),
    name: (lane) => { const id = accounts.agents().get(lane); return id == null ? null : avatars.daemon(id)?.name ?? null; },
  }, say);
  setInterval(() => void textMe.tick(), 20_000).unref();
}
const server = makeServer({ theoria: new Theoria(join(ROOT, "theoria"), say), held, ceremonyGuests, agreed, letters: new LetterReader(fieldsDb), comms: new CommReader(fieldsDb), harnessKeys, farm: new Farm(join(data, "farm.json"), (id) => farmMarks.has(id)), farmMarks, wills, characters: new Characters(join(data, "characters"), join(ROOT, "web", "characters")), draws: tiinyDraws && drawer(tiinyDraws), textKey: process.env.DAEMONS_TEXT_KEY || join(homedir(), ".daemons-text.json"), people, play, sight: new Sight(join(data, "sight.json")), guest: new Guest(join(data, "guest.json")), refinement: new Refinement(DAEMONS, join(data, "refinement.json")), gameplan: new GamePlan(join(data, "gameplan.json")), ready: new Ready(join(data, "ready.json")), goals: new Goals(join(data, "goals.json")), marks: aw ? new Marks(aw.url, aw.key, { as: aw.as }) : null, tickets: ticketsPy(DAEMONS), dials, commands: new Commands(join(data, "commands.json")), metronome: new MetronomeChoices(join(data, "metronome.json")), stops, frm: new Frm({ root: DAEMONS, file: join(data, "frm.json") }), help: new Help({ wiki: join(ROOT, "wiki"), daemons: DAEMONS }), ceremonies: new Ceremonies({ root: DAEMONS }), resonance, seen: new Seen(join(data, "seen.json")), reporting, live: new LiveOneOnes(join(data, "oneones-live.json")), oneonePy: oneonePy(DAEMONS), planChanges: new PlanChanges(join(data, "parallax-changes.json")), parallaxPy: parallaxPy(DAEMONS), adhocPy: adhocPy(DAEMONS), latent: new Latent(join(data, "latent.json")), accounts, avatars, egg, player: PLAYER, web: join(ROOT, "web"), log: say,
                           redmine: tickets, merges, answers, spaces, tenancies, minds, copilot, laneOf, companyLog, social, secrets, daebook, experiment, school, courses, docs, sheets, commons, places: places.regions.length ? places : null, decks: new Decks(docs, { sheets }), drive, events, addresses: new MemberAddresses(join(data, "addresses.json")), socialPictures: SOCIAL_PICTURES, socialVoices, notices, fields, route, hours, hr, hireCard, hires: new Hires(join(data, "hires.json")), presence, changes, tests,
                           tiiny, redmineUser: rm && tiiny ? redmineUsers(rm.url) : null, releases: new Releases(egg), art: join(COMPANION, "server", "data", "art"),
                           // E-19: the public name the house's web server proxies here (comma-separated; "" for none)
                           publicHosts: PUBLIC_HOSTS,
                           hub,   // C-507
                           contact: process.env.EUDAIMONIA_CONTACT ?? null,   // the daemon apps 8.2: /privacy's contact
                           fieldsUrl: FIELDS_AT,   // E-78 ("" for none)
                           later: FIELDS_AT ? laterBy(FIELDS_AT, laneKeyMap) : undefined,   // E-83
                           feels: (lanes, kind) => void socialClock.feel(lanes, kind),
                           hears: hub ? async (audioBase64, audioMime) => {
                             const r = await fetch(hub.url + "/api/ai/hear", { method: "POST", body: JSON.stringify({ audioBase64, audioMime }), signal: AbortSignal.timeout(90_000), headers: { authorization: `Bearer ${hub.key}`, "content-type": "application/json" } });
                             if (!r.ok) throw new Error(`the hub: ${r.status}`);
                             return ((await r.json()) as { heard?: string }).heard ?? null;
                           } : undefined,
                           laneMoods: () => new Map([...socialClock.lastMinds].map(([l, m]) => [l, m.mood] as const)),   // COMMS's faces
                           laneMinds: () => new Map([...socialClock.lastMinds].map(([l, m]) => [l, { nature: m.nature, mood: m.mood }] as const)),   // 6.5 THE TALK's hands
                           gamePlayer: new GamePlayer({ hub }),
                           machines, machinesKey: machinesConf?.key ?? null,   // E-26   // E-8: WAITING ON YOU's player, as the household's game chose
                           // E-20: where the egg's player is from away ("" for none)
                           laneDaemons, speaker, code,
                           publicPlayer: (process.env.EUDAIMONIA_PUBLIC_PLAYER ?? "https://play.daemons.codemusic.ca") || null });
server.on("error", (e: NodeJS.ErrnoException) => {
  console.error(`eudaimonia: ${e.code === "EADDRINUSE" ? `port ${port} is in use (is it running already?)` : e.message}`);
  process.exit(1);
});
server.listen(port, "::", () => {
  say(`${avatars.count} daemons to pick from, accounts in ${data}${existsSync(join(data, "accounts.json")) ? "" : " (none yet)"}`);
  say(`http://localhost:${port}/`);
  const tail = name("tailscale", ["status", "--json"], (o) => JSON.parse(o).Self.DNSName.replace(/\.$/, ""));
  if (tail) say(`http://${tail}:${port}/   (the tailnet)`);
  const local = name("scutil", ["--get", "LocalHostName"], (o) => (o.trim() ? o.trim() + ".local" : null));
  if (local) say(`http://${local}:${port}/   (this network)`);
  say("answering this machine, private addresses and the tailnet only. Ctrl-C stops it.");
});
for (const sig of ["SIGINT", "SIGTERM"] as const)
  process.on(sig, () => {
    server.close(() => process.exit(0));
    server.closeAllConnections();
    setTimeout(() => process.exit(0), 2000).unref();
  });
