// E-29: THE DASHBOARD's daemons speak (speak.ts) -- what each depth is told and asked, the words cleaned, the voice
// following them, the words kept while the lane's work stands still, and a few new ones for each asker. A stand-in hub:
// nothing reaches the real one.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Presence } from "../src/presence.ts";
import { cleaned, factsFor, forVoice, howTo, plainly, sayable, Speaker } from "../src/speak.ts";
import type { LaneDetail, Ticket } from "../src/redmine.ts";

const t = (id: string, title: string, status: string, lane: string | null = "playground"): Ticket =>
  ({ id, project: "eudaimonia", title, status, lane, order: 1, updated: "2026-11-30T20:00:00Z", closed: null });
const LANE: LaneDetail = {
  lane: "playground", at: "2026-11-30T22:00:00Z", stale: false, since: "2026-11-21T00:00:00Z", projects: [],
  working: [t("E-29", "The dashboard's daemons speak", "In progress")],
  next: [t("C-494", "THE PLAYGROUND reports its game in play", "Backlog"), t("E-27", "FRM on EUDAIMONIA", "Backlog")],
  waiting: [], done: [t("E-31", "Agents talking", "Closed")],
  arete: { total: 120, week: 15, tickets: 24, ledger: [] },
  history: [{ at: "2026-11-30T21:00:00Z", ticket: "E-31", title: "Agents talking", text: "Live on roverbyteseer." }],
};
const WAITING = [t("E-11", "OUR OWN TICKETS, the cut-over", "Awaiting Feedback"), t("T-1", "a game ticket", "Awaiting Feedback", "game")];

test("each depth is told more, and asked not to repeat what was said", () => {
  const home = factsFor("home", LANE, [], ["a thought held"]);
  assert.match(home, /In hand now: The dashboard's daemons speak \(In progress\)/);
  assert.doesNotMatch(home, /Finished lately|ARETE|in mind/);
  const full = factsFor("full", LANE, [{ t: WAITING[0], question: "Cut over now, or after THE TRIAL?" }], ["a thought held"]);
  assert.match(full, /Finished lately: Agents talking/);
  assert.match(full, /Your ARETE: 120 in all, 15 this week/);
  assert.match(full, /the question: Cut over now, or after THE TRIAL\?/);
  assert.match(full, /What you have in mind: a thought held/);
  assert.match(howTo("home", "ENSEMBLE", []), /begins "Hi, I am ENSEMBLE,"/);
  assert.match(howTo("modal", "ENSEMBLE", ["Hi, I am ENSEMBLE."]), /already said: "Hi, I am ENSEMBLE\." -- do not say any of it again/);
});

test("the words are cleaned and cut, and respelled only for the voice", () => {
  assert.equal(cleaned("**Hi**, I am a _demon_ of\n- the lane", "home"), "Hi, I am a daemon of the lane");
  const long = Array.from({ length: 80 }, (_, i) => `Word ${i}.`).join(" ");
  assert.ok(cleaned(long, "home").split(/\s+/).length <= 48);
  assert.equal(sayable("The daemons and one Daemon."), "The daymons and one daymon.");
  assert.match(plainly("home", "ENSEMBLE", LANE, []), /^Hi, I am ENSEMBLE, and I am working on The dashboard's daemons speak\.$/);
  const paragraphs = Array.from({ length: 120 }, (_, i) => `Sentence ${i} of the daemon.`).join(" ") + "\n\nThe end.";
  const said = forVoice(paragraphs);
  assert.ok(said.length <= 2400 && said.endsWith("daymon."), "whole sentences, up to one reading, respelled");
  assert.ok(!said.includes("\n"));
});

function hub(o: { fail?: boolean; voice?: boolean } = {}) {
  const calls: { path: string; body: any }[] = [];
  const ask = async (_m: string, path: string, body: string) => {
    const b = JSON.parse(body);
    calls.push({ path, body: b });
    if (o.fail) return new Response(JSON.stringify({ error: "No thinker in the house answered." }), { status: 200 });
    if (path === "/api/ai/say") return new Response(JSON.stringify({ answer: `**Hi**, I am ${b.nickname}, a demon at work.`, provider: "tiiny:test" }));
    await new Promise((r) => setTimeout(r, 20));
    return new Response(JSON.stringify(o.voice === false ? { error: "no voice" } : { audioBase64: Buffer.from("ID3 voice").toString("base64"), audioMime: "audio/mpeg" }));
  };
  return { calls, ask };
}
const speaker = (h: ReturnType<typeof hub>, o: { daemon?: boolean; now?: () => number } = {}) => new Speaker({
  hub: null, ask: h.ask, now: o.now,
  lane: async (n) => (n === "playground" ? LANE : null), waiting: async () => WAITING,
  question: async (id) => (id === "E-11" ? "Cut over now?" : null),
  daemon: (lane) => (o.daemon === false ? null : lane === "playground" ? { species: 7, name: "ENSEMBLE" } : null),
  mind: () => ["a thought held"],
});
const until = async (f: () => boolean) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); };

test("a lane's daemon says it in its own persona, then its voice follows; asked again, the same comes back", async () => {
  const h = hub(), s = speaker(h);
  const a = await s.speak("playground", "home", { inside: false, client: "1.2.3.4" });
  assert.equal(a.text, "Hi, I am ENSEMBLE, a daemon at work.");
  assert.equal(a.voice, "making");
  assert.deepEqual([h.calls[0].path, h.calls[0].body.species, h.calls[0].body.nickname], ["/api/ai/say", 7, "ENSEMBLE"]);
  assert.doesNotMatch(h.calls[0].body.about, /a thought held/, "its mind only to someone signed in");
  await until(() => s.voiceOf(a.id)?.voice === "ready");
  const v = s.voiceOf(a.id)!;
  assert.equal(v.voice, "ready");
  assert.equal(v.audio!.toString(), "ID3 voice");
  assert.equal(h.calls[1].path, "/api/ai/speak");
  assert.equal(h.calls[1].body.voice, "daemon:7");
  assert.equal(h.calls[1].body.text, "Hi, I am ENSEMBLE, a daymon at work.", "respelled for the voice");
  const again = await s.speak("playground", "home", { inside: false, client: "1.2.3.4" });
  assert.equal(again.id, a.id);
  assert.equal(h.calls.length, 2, "kept: nothing asked again");
  const deeper = await s.speak("playground", "modal", { inside: true, client: "1.2.3.4" });
  assert.notEqual(deeper.id, a.id);
  assert.match(h.calls[2].body.about, /a thought held/);
});

test("the deeper depth is told what the shallower said", async () => {
  const h = hub(), s = speaker(h);
  await s.speak("playground", "home", { inside: false, client: "a" });
  await s.speak("playground", "modal", { inside: false, client: "a" });
  assert.match(h.calls.find((c) => c.path === "/api/ai/say" && /paragraph/.test(c.body.how))!.body.how, /already said: "Hi, I am ENSEMBLE, a daemon at work\."/);
});

test("with no thinker, it says the dashboard's own facts plainly, and with no voice, its words stand alone", async () => {
  const h = hub({ fail: true }), s = speaker(h);
  const a = await s.speak("playground", "home", { inside: false, client: "a" });
  assert.equal(a.text, "Hi, I am ENSEMBLE, and I am working on The dashboard's daemons speak.");
  await until(() => s.voiceOf(a.id)?.voice !== "making");
  assert.equal(s.voiceOf(a.id)!.voice, "none");
  const again = await s.speak("playground", "home", { inside: false, client: "a" });
  assert.equal(again.id, a.id);
  assert.equal(again.voice, "making", "a voice that could not be made is tried again when asked again");
});

test("a few new things for each asker in ten minutes; a lane with no daemon, or none at all, is refused", async () => {
  let now = 1_000_000;
  const h = hub(), s = speaker(h, { now: () => now });
  const lane = { ...LANE };
  const s2 = new Speaker({ hub: null, ask: h.ask, now: () => now, lane: async () => ({ ...lane, working: [t(`E-${now}`, "moving", "In progress")] }),
                           waiting: async () => [], daemon: () => ({ species: 7, name: "ENSEMBLE" }) });
  for (let i = 0; i < 6; i++) { now += 1000; await s2.speak("playground", "home", { inside: false, client: "busy" }); }
  now += 1000;
  await assert.rejects(s2.speak("playground", "home", { inside: false, client: "busy" }), /said a lot to you/);
  await s2.speak("playground", "home", { inside: false, client: "someone else" });
  now += 11 * 60 * 1000;
  await s2.speak("playground", "home", { inside: false, client: "busy" });
  await assert.rejects(speaker(h, { daemon: false }).speak("playground", "home", { inside: false, client: "a" }), /no daemon to speak/);
  await assert.rejects(s.speak("nobody", "home", { inside: false, client: "a" }), /no daemon|No lane/);
});

// E-48: the speaking daemon says where it is, as the dashboard draws it, and never that it works when it does not
test("away from its keyboard, it says so -- its work held, never 'working on'", async () => {
  const NOW = Date.parse("2026-12-04T18:00:00Z"), seen = new Date(NOW - 40 * 60_000).toISOString();
  const away = { state: "away" as const, seen, sessions: 0 };
  const facts = factsFor("home", LANE, [], [], away, NOW);
  assert.match(facts, /looking out of the window; you were last seen at work 40 minutes ago\. You are NOT working right now/);
  assert.match(facts, /Held in progress, waiting for you: The dashboard's daemons speak/);
  assert.doesNotMatch(facts, /In hand now/);
  assert.match(factsFor("home", LANE, [], [], { state: "working", seen: new Date(NOW).toISOString(), sessions: 1 }, NOW), /at your keyboard, working[\s\S]*In hand now/);
  assert.match(factsFor("home", LANE, [], [], { state: "offline", seen: null, sessions: 0 }, NOW), /offline, asleep; you have not been seen at work here yet/);
  assert.match(howTo("home", "ENSEMBLE", [], "idle"), /you are not at your keyboard/);
  assert.doesNotMatch(howTo("home", "ENSEMBLE", [], "idle"), /working on/);
  assert.equal(plainly("home", "ENSEMBLE", LANE, [], { state: "idle", seen: new Date(NOW - 12 * 60_000).toISOString(), sessions: 0 }, NOW),
               "Hi, I am ENSEMBLE; I've stepped away for a coffee, last seen at work 12 minutes ago, with The dashboard's daemons speak held for when I'm back.");
  assert.match(plainly("home", "ENSEMBLE", LANE, [], { state: "working", seen: null, sessions: 1 }, NOW), /I am working on/);

  // the Speaker asks its thinker with where it is, and new words once that changes
  let where: Presence = away;
  const h = hub();
  const s = new Speaker({ hub: null, ask: h.ask, now: () => NOW, lane: async () => LANE, waiting: async () => [],
                          daemon: () => ({ species: 1, name: "ENSEMBLE" }), presence: () => where });
  await s.speak("playground", "home", { inside: false, client: "a" });
  const said = h.calls.filter((c) => c.path === "/api/ai/say");
  assert.match(said[0].body.about, /You are NOT working right now/);
  assert.match(said[0].body.how, /not at your keyboard/);
  await s.speak("playground", "home", { inside: false, client: "a" });
  assert.equal(h.calls.filter((c) => c.path === "/api/ai/say").length, 1, "kept while it stays where it is");
  where = { state: "working", seen: new Date(NOW).toISOString(), sessions: 1 };
  await s.speak("playground", "home", { inside: false, client: "a" });
  const again = h.calls.filter((c) => c.path === "/api/ai/say");
  assert.equal(again.length, 2, "back at its keyboard: new words");
  assert.match(again[1].body.about, /at your keyboard, working/);
});
