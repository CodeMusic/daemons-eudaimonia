// INITIATIVES (the user, 2026-12-13): a kind above the tickets in a space of the site's own, numbered on its own (HOMEI-1),
// a ticket serving one as its parent; and ENHANCE, the house model's DRAFT of a form's blocks. The model here is a fake.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { MIRROR } from "../src/mirror.ts";
import { Spaces, ownForm } from "../src/spaces.ts";
import { INITIATIVE, workForm } from "../src/work.ts";
import { Tiiny } from "../src/tiiny.ts";

const fresh = (actor = "eudaimonia") => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor });
const ME = "person:admin";

test("an initiative: made in a space of the site's own, numbered on its own, its tickets under it and counted", () => {
  const p = fresh(), s = new Spaces(p);
  s.makeSpace(ME, { title: "The kitchen", prefix: "HOME" });
  const t1 = s.make(ME, "HOME", { title: "A ticket first" });
  const i1 = s.makeInitiative(ME, "HOME", { title: "One mind for every daemon", outcome: "Every platform reads one mind.",
    why: "Three models disagree.", measures: "The old models are gone.", owner: "lane game", target: "R2", state: "active" });
  assert.equal(t1, "HOME-1");
  assert.equal(i1, "HOMEI-1", "its own numbers: never a ticket's");
  const t2 = s.make(ME, "HOME", { title: "Serves it", initiative: i1 });
  assert.equal(t2, "HOME-2", "the tickets' numbers go on as before");
  s.change(ME, t1, { action: "initiative", value: i1 });
  s.change(ME, t1, { action: "state", state: "closed" });

  const [row] = s.initiatives(p.spaces().find((x) => x.prefix === "HOME")!);
  assert.deepEqual([row.id, row.status, row.owner, row.target, row.tickets, row.done], [i1, "Active", "lane game", "R2", 2, 1]);
  const page = s.page(i1, true) as ReturnType<Spaces["page"]> & { ticketRows: { id: string }[]; why: string };
  assert.equal(page.why, "Three models disagree.");
  assert.deepEqual(page.ticketRows.map((r) => r.id).sort(), [t1, t2]);
  assert.deepEqual(s.item(t2, true).initiative, { id: i1, title: "One mind for every daemon" });

  // the tickets' list, board and roadmap hold tickets alone; the space counts its initiatives apart
  const view = s.view(p.spaces().find((x) => x.prefix === "HOME")!);
  assert.deepEqual([view.open + view.closed, view.initiatives, view.hasInitiatives], [2, 1, true]);
  assert.ok(!view.kinds.some((k) => k.name === INITIATIVE), "no one makes an initiative as a ticket's kind");
  assert.throws(() => s.make(ME, "HOME", { kind: "Initiative", title: "x" }), /Job or a Bug/);
  assert.throws(() => s.item(i1, true), /is an initiative/);
});

test("an initiative changed: its blocks and its state; a ticket taken out of it; another space's refused", () => {
  const p = fresh(), s = new Spaces(p);
  s.makeSpace(ME, { title: "The kitchen", prefix: "HOME" });
  s.makeSpace(ME, { title: "Elsewhere", prefix: "AWAY" });
  const i = s.makeInitiative(ME, "HOME", { title: "Rough words" }), other = s.makeInitiative(ME, "AWAY", { title: "Not here" });
  s.alter(ME, i, { action: "set", field: "outcome", value: "Clear words." });
  s.alter(ME, i, { action: "set", field: "title", value: "Clear title" });
  const after = s.alter(ME, i, { action: "state", state: "done" }) as { title: string; outcome: string; closed: boolean };
  assert.deepEqual([after.title, after.outcome, after.closed], ["Clear title", "Clear words.", true]);
  assert.throws(() => s.alter(ME, i, { action: "set", field: "lane", value: "x" }), /can't be set/);
  assert.throws(() => s.alter(ME, i, { action: "initiative", value: i }), /serves no initiative/);

  const t = s.make(ME, "HOME", { title: "A ticket", initiative: i });
  assert.throws(() => s.change(ME, t, { action: "initiative", value: other }), /no initiative of The kitchen/);
  assert.equal(s.change(ME, t, { action: "initiative", value: "" }).initiative, null);
  assert.equal(s.canChange(i, "person:someone", false), false, "E-80: only its maker or an admin");
  assert.equal(s.canChange(i, ME, false), true);
});

test("initiatives: a space made before them gets the kind with its first; prefixes that would collide are refused", () => {
  const p = fresh(), s = new Spaces(p);
  const old = p.makeSpace({ title: "Older", prefix: "OLD", form: ownForm(), reach: "home", actor: ME });
  assert.ok(!p.space(old)!.form!.kinds[INITIATIVE]);
  assert.equal(s.makeInitiative(ME, "OLD", { title: "Now it has one" }), "OLDI-1");
  assert.ok(p.space(old)!.form!.kinds[INITIATIVE]);
  assert.throws(() => s.makeSpace(ME, { title: "Clash", prefix: "OLDI" }), /taken/);
  s.makeSpace(ME, { title: "Wiki", prefix: "WIKI" });
  assert.throws(() => s.makeSpace(ME, { title: "Wik", prefix: "WIK" }), /taken/, "WIK's initiatives would be WIKI-");
});

test("initiatives: none in a mirrored space before the cut-over", () => {
  const p = fresh(MIRROR);
  p.makeSpace({ title: "DAEMONS", prefix: "T", reach: "home",
                form: workForm({ trackers: ["Job"], statuses: [{ name: "Ready", closed: false }], fields: [] }) });
  const s = new Spaces(p);
  assert.equal(s.view(p.spaces()[0]).hasInitiatives, false);
  assert.throws(() => s.makeInitiative(ME, "T", { title: "x" }), /Redmine's until the cut-over/);
});

test("enhance: the blocks asked for come back rewritten, nothing invented is asked, one block alone by its sparkle", async () => {
  const asked: { messages: { content: string }[] }[] = [];
  const reply = (content: string) => (async (_u: string, init: RequestInit) => {
    asked.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }));
  }) as unknown as typeof fetch;
  const blocks = { title: "one mind thing", outcome: "all use same mood", why: "", description: "ocean per species" };
  const all = await new Tiiny({ url: "http://m/v1", key: "k", name: "seer-talk" }, { fetch: reply(
    '{"title": "One mind for every daemon.", "outcome": "Every platform reads one mind.", "description": "Personality is OCEAN.", "extra": "no"}') })
    .enhance("initiative", blocks);
  assert.deepEqual(all.blocks, { title: "One mind for every daemon", outcome: "Every platform reads one mind.", description: "Personality is OCEAN." });
  assert.match(asked[0].messages[1].content, /ASKED FOR: title, outcome, description/, "an empty block is not asked for");
  assert.match(asked[0].messages[0].content, /Never invent/);

  const one = await new Tiiny({ url: "http://m/v1", key: "k", name: "seer-talk" }, { fetch: reply('{"outcome": "Better."}') })
    .enhance("initiative", blocks, "outcome");
  assert.deepEqual(one.blocks, { outcome: "Better." });
  assert.match(asked[1].messages[1].content, /ASKED FOR: outcome\n/);
  assert.match(asked[1].messages[1].content, /\[description\]\nocean per species/, "the others are given as context");
  await assert.rejects(new Tiiny({ url: "http://m/v1", key: "k", name: "x" }, { fetch: reply("{}") }).enhance("initiative", { title: "" }), /nothing to enhance/);
  await assert.rejects(new Tiiny({ url: "http://m/v1", key: "k", name: "x" }, { fetch: reply("no json") }).enhance("initiative", blocks), /nothing to use/);
});
