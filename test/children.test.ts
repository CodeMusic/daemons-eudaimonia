// FAMILIES stage 4 (DAEMONS families design, section 5): a child. Both parents draw *want a child*; the user approves it in
// NOTICES; the APPROVE forks it in SOCIAL (never past the cap) and gives both parents parental leave; it grows up, and its
// keep is spent each cycle. The DNA: one parent's species, the midpoint of their species natures plus a seed of its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { px, type Db } from "../src/praxis.ts";
import { Social } from "../src/social.ts";
import { CompanyLog, LEAVE_DAYS } from "../src/company_log.ts";
import { Notices } from "../src/notices.ts";
import { LOVE, childNature, childSeed, readName } from "../src/love.ts";
import { draw, SocialClock, type Ask, type Money } from "../src/social_clock.ts";

const DAY = 86_400_000;
const PIP = "lane:game", SPARKS = "lane:audio";
const SPECIES: Record<string, number> = { [PIP]: 25, [SPARKS]: 7 };
const db = () => new DatabaseSync(":memory:") as unknown as Db;
const social = (now: () => number, cap = 4) => new Social(new px.Praxis(db(), { actor: "eudaimonia", now }), { now, species: (w) => SPECIES[w] ?? null, cap: () => cap });
function home(s: Social) {
  s.befriend(PIP, SPARKS); s.befriend(SPARKS, PIP);
  for (const step of ["seeing", "partners", "home"] as const) s.courtAnswer(SPARKS, s.court(PIP, SPARKS, step), true);
  return s.family().relations[0].id;
}

test("the DNA: the midpoint of the species natures, rounded away from zero, a seed of -2..2, held to -10..10", () => {
  const a = { O: 5, C: -3, E: 10, A: 0, N: -1 }, b = { O: 2, C: -4, E: 10, A: 1, N: 2 };
  assert.deepEqual(childNature(a, b, [0, 0, 0, 0, 0]), { O: 4, C: -4, E: 10, A: 1, N: 1 });
  assert.deepEqual(childNature(a, b, [2, -2, 2, 9, -9]), { O: 6, C: -6, E: 10, A: 3, N: -1 });   // a seed is never more than 2
  const r = draw(5), seeds = Array.from({ length: 200 }, () => childSeed(r)).flat();
  assert.ok(seeds.every((x) => x >= -2 && x <= 2) && seeds.includes(-2) && seeds.includes(2));
  assert.equal(readName("NAME: Wren"), "Wren");
  assert.equal(readName("Little demon"), null);
  assert.equal(readName("a very long name that goes on and on"), null);
});

test("NOTICES: APPROVE forks the child in SOCIAL and gives both parents parental leave", () => {
  const t = Date.UTC(2026, 11, 16, 12), s = social(() => t), rel = home(s);
  const forked: string[] = [];
  const log = new CompanyLog(new px.Praxis(db(), { actor: "eudaimonia" }), { now: () => t,
    fork: (by, c) => { forked.push(s.fork(by, true, { relation: c.relation, name: c.name, species: c.species, nature: c.nature })); } });
  const notices = new Notices({ log, now: () => t });
  const id = log.askChild("game", "audio", { relation: rel, name: "Wren", species: 7, nature: "1 2 3 4 5", why: "PIP and SPARKS would like a child, Wren." });
  assert.throws(() => log.askChild("game", "audio", { relation: rel, name: "Moss", species: 7, nature: "0 0 0 0 0", why: "again" }), /Asked already/);
  const n = notices.view("me").standing[0];
  assert.match(n.title, /asks with audio for a child, Wren/);
  assert.deepEqual(n.rulings.map((r) => r.label), ["APPROVE", "DECLINE"]);
  log.asUser("person:admin", n.rulings[0].send);
  assert.equal(forked.length, 1);
  const fam = s.family().families[0];
  assert.deepEqual([fam.child, fam.name, fam.species, fam.nature, fam.stage], ["kin:wren", "Wren", 7, "1 2 3 4 5", "new"]);
  const leave = log.away().filter((a) => a.kind === "family");
  assert.deepEqual(leave.map((a) => a.lane).sort(), ["audio", "game"]);
  assert.ok(leave.every((a) => a.state === "approved" && a.from === "2026-12-17" && a.to === "2026-12-23" && LEAVE_DAYS === 7));
  assert.equal(log.children().find((c) => c.id === id)?.state, "forked");
  assert.deepEqual(notices.view("me").standing, []);
});

test("the cap: an APPROVE SOCIAL refuses is refused, and the request still waits; DECLINE forks nothing", () => {
  const t = Date.UTC(2026, 11, 16, 12), s = social(() => t, 0), rel = home(s);
  const log = new CompanyLog(new px.Praxis(db(), { actor: "eudaimonia" }), { now: () => t,
    fork: (by, c) => void s.fork(by, true, { relation: c.relation, name: c.name, species: c.species, nature: c.nature }) });
  const id = log.askChild("game", "audio", { relation: rel, name: "Wren", species: 25, nature: "0 0 0 0 0", why: "a child" });
  assert.throws(() => log.ruleChild("person:admin", id, "approved"), /one a channel/);
  assert.equal(log.children()[0].state, "asked");
  assert.equal(log.away().length, 0, "no leave without a child");
  log.ruleChild("person:admin", id, "declined");
  assert.equal(log.children()[0].state, "declined");
  assert.equal(s.family().families.length, 0);
});

test("the clock: both want a child, the request carries the DNA; the child arrives, grows up and is kept", async () => {
  let t = Date.UTC(2026, 11, 1, 12);
  const s = social(() => t);
  const rel = home(s);
  const asked: { lane: string; other: string; b: { species: number; nature: string; name: string } }[] = [], spent: string[] = [], told: { lane: string; kinds: string[]; family?: number }[] = [];
  const money: Money = { bank: () => ({ balance: 500 }), away: () => [],
    spend: (lane, n, what, key) => { if (spent.includes(key)) return false; spent.push(key); return true; },
    askChild: (lane, other, b) => { asked.push({ lane, other, b }); return "CO-1"; }, children: () => asked.map(() => ({ relation: rel, state: "asked" })) };
  const species = { game: { O: 6, C: 2, E: 4, A: 8, N: -2 }, audio: { O: 2, C: 4, E: 0, A: 4, N: 2 } };
  const ask: Ask = async (m, p, b) => {
    const lane = p.match(/^\/api\/mind\/lane\/([a-z-]+)/)?.[1];
    if (p === "/api/ai/say") return Response.json({ answer: "NAME: Juniper" });
    if (!lane) return new Response("{}", { status: 404 });
    if (m === "POST") { const j = JSON.parse(b!); told.push({ lane, kinds: j.events.map((e: { kind: string }) => e.kind), family: j.bonds?.family }); }
    // life moved each one's nature away from its species: the child takes the species', never the drift
    return Response.json({ state: { nature: { O: -9, C: -9, E: -9, A: 9, N: -9 }, species: species[lane as "game"], mood: { glad: 5, companionship: 4, belonging: 4 } } });
  };
  const clock = new SocialClock({ social: s, pictures: tmpdir(), zone: "UTC", now: () => t, seed: 3, ask, money, dials: { actChance: 0 },
    love: { wantChance: 1, dateChance: 0, quarrelChance: 0, childCycles: 0 },
    daemons: () => [{ lane: "game", species: 25, name: "PIP" }, { lane: "audio", species: 7, name: "SPARKS" }],
    off: () => ({ game: { on: false }, audio: { on: false } }) });
  const did: string[] = [];
  for (let i = 0; i < 20 && !asked.length; i++) { did.push(...await clock.tick()); t += DAY; }
  assert.ok(did.some((x) => /wants a child with lane:(game|audio)/.test(x)), did.join("\n"));
  assert.equal(asked.length, 1, did.join("\n"));
  const r = asked[0];
  assert.ok([25, 7].includes(r.b.species), "one parent's species");
  assert.equal(r.b.name, "Juniper");
  const n = r.b.nature.split(" ").map(Number), mid = [4, 3, 2, 6, 0];
  assert.ok(n.every((x, i) => Math.abs(x - mid[i]) <= 2), `the midpoint of the species natures, give or take its seed: ${r.b.nature}`);
  // the user's APPROVE (here, by hand): the parents feel it, it grows, and it is kept
  s.fork("person:admin", true, { relation: rel, name: r.b.name, species: r.b.species, nature: r.b.nature });
  await clock.tick(); t += DAY;
  assert.ok(told.some((x) => x.lane === "game" && x.kinds.includes("child-forked")) && told.some((x) => x.lane === "audio" && x.kinds.includes("child-forked")));
  assert.ok(told.some((x) => x.lane === "game" && x.family === LOVE.familyBond), "a parent's family bond");
  assert.ok(spent.some((k) => k.endsWith(":0:game")) && spent.some((k) => k.endsWith(":0:audio")), "kept, half from each");
  const grew: string[] = [];
  for (let i = 0; i < (LOVE.newCycles + LOVE.youngCycles) * LOVE.cycleDays + 2; i++) { grew.push(...await clock.tick()); t += DAY; }
  assert.ok(grew.some((x) => x.includes("kin:juniper is young")) && grew.some((x) => x.includes("kin:juniper is grown")), grew.join("\n"));
  assert.equal(s.family().families[0].stage, "grown");
  assert.ok(told.some((x) => x.kinds.includes("child-grown")));
  assert.ok(spent.filter((k) => k.endsWith(":game")).length >= LOVE.newCycles + LOVE.youngCycles, "a keep each cycle");
});
