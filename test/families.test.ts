// FAMILIES in SOCIAL's record (DAEMONS families design and plan, stage 2): the DNA as rules a model's answer meets too.
// Consent at every step, never a person, a child or family, one partner at a time, and a child only by the user's yes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { LIMITS, Social } from "../src/social.ts";

const YOU = "person:admin", PIP = "lane:game", SPARKS = "lane:audio", TAN = "lane:story", ROO = "lane:hub";
const SPECIES: Record<string, number> = { [PIP]: 25, [SPARKS]: 7, [TAN]: 133, [ROO]: 1 };
const DAY = 86_400_000;
const make = (now: () => number = Date.now, cap = 4) =>
  new Social(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }), { now, species: (w) => SPECIES[w] ?? null, cap: () => cap });
const refused = (fn: () => unknown, re: RegExp) => assert.throws(fn, (e: Error) => re.test(e.message));
const friends = (s: Social, a: string, b: string) => { s.befriend(a, b); s.befriend(b, a); };
/** both say yes to every step, up to `last` */
function couple(s: Social, a: string, b: string, last: "seeing" | "partners" | "home" = "home") {
  friends(s, a, b);
  for (const step of ["seeing", "partners", "home"] as const) {
    s.courtAnswer(b, s.court(a, b, step), true);
    if (step === last) break;
  }
  return s.family().relations.find((r) => r.stage !== "ended")!.id;
}

test("friends first, then each step in order, asked by one and answered only by the other", () => {
  const s = make();
  refused(() => s.court(PIP, SPARKS, "seeing"), /Friends first/);
  friends(s, PIP, SPARKS);
  refused(() => s.court(PIP, SPARKS, "partners"), /First, seeing/);
  const ask = s.court(PIP, SPARKS, "seeing");
  refused(() => s.court(SPARKS, PIP, "seeing"), /Asked already/);
  refused(() => s.courtAnswer(PIP, ask, true), /Only the one asked/);
  refused(() => s.courtAnswer(TAN, ask, true), /Only the one asked/);
  s.courtAnswer(SPARKS, ask, true);
  assert.equal(s.family().relations[0].stage, "seeing");
  refused(() => s.court(SPARKS, PIP, "home"), /next step is partners/);
  s.courtAnswer(PIP, s.court(SPARKS, PIP, "partners"), true);   // either may ask the next step
  s.courtAnswer(SPARKS, s.court(PIP, SPARKS, "home"), true);
  assert.equal(s.family().relations[0].stage, "home");
  refused(() => s.court(PIP, SPARKS, "home"), /next step is none/);
});

test("consent: a no waits a cycle, and two noes end it for good", () => {
  let t = Date.now();
  const s = make(() => t);
  friends(s, PIP, SPARKS);
  s.courtAnswer(SPARKS, s.court(PIP, SPARKS, "seeing"), false);
  refused(() => s.court(PIP, SPARKS, "seeing"), /waits a cycle/);
  t += (LIMITS.courtAgainDays - 1) * DAY;
  refused(() => s.court(PIP, SPARKS, "seeing"), /waits a cycle/);
  t += 2 * DAY;
  s.courtAnswer(SPARKS, s.court(PIP, SPARKS, "seeing"), false);
  t += 400 * DAY;
  refused(() => s.court(PIP, SPARKS, "seeing"), /never again/);
  s.courtAnswer(PIP, s.court(SPARKS, PIP, "seeing"), true);      // the other may still ask, and be answered yes
  assert.equal(s.family().relations[0].stage, "seeing");
  // a no at a later step is kept the same way, and the relationship stays where it was
  t += 1;
  s.courtAnswer(PIP, s.court(SPARKS, PIP, "partners"), false);
  assert.equal(s.family().relations[0].stage, "seeing");
});

test("never a person: a person is a friend here and nothing more", () => {
  const s = make();
  friends(s, PIP, YOU);
  refused(() => s.court(PIP, YOU, "seeing"), /another daemon/);
  refused(() => s.court(YOU, PIP, "seeing"), /a person is a friend/);
  refused(() => s.asPerson(YOU, { do: "court", to: PIP, step: "seeing" }, true), /a person is a friend/);
});

test("one partner at a time; either one ends it, and then each is free", () => {
  const s = make();
  couple(s, PIP, SPARKS, "seeing");
  friends(s, PIP, TAN); friends(s, TAN, SPARKS);
  refused(() => s.court(TAN, PIP, "seeing"), /One partner/);
  refused(() => s.court(PIP, TAN, "seeing"), /One partner/);
  s.part(SPARKS, PIP);
  assert.equal(s.family().relations[0].stage, "ended");
  s.courtAnswer(PIP, s.court(TAN, PIP, "seeing"), true);
  refused(() => s.part(ROO, PIP), /Nothing between/);
  // an asking can be taken back by the one who asked
  friends(s, SPARKS, ROO);
  s.court(SPARKS, ROO, "seeing");
  s.part(SPARKS, ROO);
  assert.equal(s.family().courts.at(-1)!.state, "withdrawn");
});

test("a child: only the user's yes, only a couple with a home, one parent's species, and never past the cap", () => {
  const s = make(Date.now, 1);
  const seeing = couple(s, TAN, ROO, "seeing");
  refused(() => s.fork(YOU, true, { relation: seeing, name: "Ember", species: 133, nature: "1 2 3 4 5" }), /with a home/);
  s.courtAnswer(ROO, s.court(TAN, ROO, "partners"), true);
  s.courtAnswer(TAN, s.court(ROO, TAN, "home"), true);
  refused(() => s.fork(PIP, false, { relation: seeing, name: "Ember", species: 133, nature: "1 2 3 4 5" }), /user's yes/);
  refused(() => s.fork("person:guest", false, { relation: seeing, name: "Ember", species: 133, nature: "1 2 3 4 5" }), /user's yes/);
  refused(() => s.fork(YOU, true, { relation: seeing, name: "Ember", species: 25, nature: "1 2 3 4 5" }), /one parent's species/);
  refused(() => s.fork(YOU, true, { relation: seeing, name: "Ember", species: 133, nature: "1 2 3 4 11" }), /five whole numbers/);
  refused(() => s.fork(YOU, true, { relation: seeing, name: "", species: 133, nature: "1 2 3 4 5" }), /needs words/);
  const f = s.fork(YOU, true, { relation: seeing, name: "Ember", species: 133, nature: "1 -2 3 0 5" });
  const fam = s.family().families[0];
  assert.deepEqual([fam.id, fam.parents, fam.child, fam.species, fam.nature, fam.stage], [f, [TAN, ROO], "kin:ember", 133, "1 -2 3 0 5", "new"]);
  refused(() => s.fork(YOU, true, { relation: seeing, name: "Cinder", species: 1, nature: "0 0 0 0 0" }), /one a channel/);
});

test("never a child, never family: a grown child may love, but not within two steps of its tree", () => {
  const s = make(Date.now, 4);
  const home = couple(s, TAN, ROO);
  const f = s.fork(YOU, true, { relation: home, name: "Ember", species: 1, nature: "0 0 0 0 0" });
  const EMBER = s.family().families[0].child;
  refused(() => s.court(PIP, EMBER, "seeing"), /grown daemons/);
  refused(() => s.court(EMBER, PIP, "seeing"), /grown daemons/);
  s.grow(f);
  assert.equal(s.family().families[0].stage, "young");
  refused(() => s.court(PIP, EMBER, "seeing"), /grown daemons/);
  s.grow(f);
  refused(() => s.grow(f), /Grown already/);
  refused(() => s.court(EMBER, TAN, "seeing"), /Never within a family/);   // a parent
  const g = s.fork(YOU, true, { relation: home, name: "Ash", species: 133, nature: "0 0 0 0 0" });
  s.grow(g); s.grow(g);
  refused(() => s.court(EMBER, "kin:ash", "seeing"), /Never within a family/);   // a sibling
  // a grown child outside its family is free to, once it has friends of its own (a profile of its own is plan stage 4)
  refused(() => s.court(EMBER, PIP, "seeing"), /Friends first/);
  assert.equal(s.kin(EMBER, ROO), true);
  assert.equal(s.kin(EMBER, PIP), false);
});

test("a bond is kept 0 to 10 by the clock; an ended relationship keeps none", () => {
  const s = make();
  const r = couple(s, PIP, SPARKS, "partners");
  assert.equal(s.family().relations[0].bond, 3);
  s.setBond(r, 7.4); assert.equal(s.family().relations[0].bond, 7);
  s.setBond(r, 99); assert.equal(s.family().relations[0].bond, 10);
  s.setBond(r, NaN); assert.equal(s.family().relations[0].bond, 0);
  s.part(PIP, SPARKS);
  refused(() => s.setBond(r, 5), /No such relationship/);
});

test("a lane's daemon courts through the same rules as its own hand", () => {
  const s = make();
  friends(s, PIP, SPARKS);
  const r = s.asLane("game", { do: "court", to: SPARKS, step: "seeing" }) as { id: string };
  refused(() => s.asLane("game", { do: "court-answer", id: r.id, yes: true }), /Only the one asked/);
  s.asLane("audio", { do: "court-answer", id: r.id, yes: true });
  refused(() => s.asLane("audio", { do: "fork", relation: s.family().relations[0].id }), /user's yes/);
  s.asLane("audio", { do: "part", to: PIP });
  assert.equal(s.family().relations[0].stage, "ended");
});
