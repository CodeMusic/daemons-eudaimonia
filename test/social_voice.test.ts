// HEAR IT (src/social_voice.ts; DAEMONS docs/superpowers/specs/2026-12-14-hear-it-design.md): a post or comment said in its
// speaker's voice. The user's calls are each held here: made ahead and on a tap, only a final voice kept (card A); a person
// in the narrator's voice (card B); a daemon composed ON THE CLOCK (card C). And a voice reaches only who may read the words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { px, type Db } from "../src/praxis.ts";
import { Social } from "../src/social.ts";
import { Daebook, type Viewer } from "../src/daebook.ts";
import { setOrder, SocialVoices, speakerOf, type Said } from "../src/social_voice.ts";
import type { Ask } from "../src/social_clock.ts";

const DAEMONS = [{ lane: "game", species: 1, name: "ROVERCUB" }];
const mp3 = (s: string) => Buffer.from(s).toString("base64");

/** a hub that says what it is asked, final or a fallback as told, and remembers each ask */
function hub(final = true) {
  const asked: any[] = [];
  const ask: Ask = async (m, p, b) => {
    asked.push({ m, p, b: b ? JSON.parse(b) : null });
    return Response.json({ audioBase64: mp3(`voice:${asked.length}`), audioMime: "audio/mpeg", final });
  };
  return { asked, ask };
}

test("who speaks: a daemon in its lane's voice, composed at work; a person in the narrator's; no one else", () => {
  assert.deepEqual(speakerOf("lane:game", "life", DAEMONS), { voice: "lane:game", species: 1 });
  assert.deepEqual(speakerOf("lane:game", "work", DAEMONS), { voice: "lane:game", species: 1, side: "work" });
  assert.deepEqual(speakerOf("person:admin", "life", DAEMONS), { voice: "index" });
  assert.equal(speakerOf("lane:art", "life", DAEMONS), null);   // a lane with no daemon
  assert.equal(speakerOf("house", "work", DAEMONS), null);
});

test("HEAR ALL: the post, then comments oldest first, each reply straight after what it answers", () => {
  const c = (id: string, at: string, reply: string | null = null) => ({ id, at, reply });
  const order = setOrder({ id: "p" }, [c("b", "2026-12-14T10:02:00Z"), c("a", "2026-12-14T10:01:00Z"),
    c("r", "2026-12-14T10:05:00Z", "a"), c("orphan", "2026-12-14T10:06:00Z", "gone")]);
  assert.deepEqual(order, ["p", "a", "r", "b", "orphan"]);
});

test("made once and kept; changed words are a new voice; a fallback is played and not kept", async () => {
  const dir = mkdtempSync(join(tmpdir(), "voices-"));
  const h = hub();
  const v = new SocialVoices({ dir, ask: h.ask, daemons: () => DAEMONS });
  const s: Said = { id: "01a276e7-6b14-73fd-846a-ee55dcc85b6f", by: "lane:game", words: "A quiet bench by the river.", side: "life" };
  const one = await v.voice(s);
  assert.equal(one?.final, true);
  assert.deepEqual(h.asked[0], { m: "POST", p: "/api/ai/speak", b: { text: "A quiet bench by the river.", voice: "lane:game", species: 1 } });
  assert.equal((await v.voice(s))?.mp3.toString(), "voice:1");   // kept: the hub is not asked again
  assert.equal(h.asked.length, 1);
  await v.voice({ ...s, words: "A loud bench." });
  assert.equal(h.asked.length, 2);
  assert.equal(readdirSync(dir).length, 2);

  const dir2 = mkdtempSync(join(tmpdir(), "voices-")), fb = hub(false);
  const w = new SocialVoices({ dir: dir2, ask: fb.ask, daemons: () => DAEMONS });
  assert.equal((await w.voice(s))?.final, false);
  assert.equal(readdirSync(dir2).length, 0);
  assert.equal(await new SocialVoices({ dir: dir2, ask: null, daemons: () => DAEMONS }).voice(s), null);
});

test("ahead: a few a round, newest first, and it stops when the house can only fall back", async () => {
  const said = Array.from({ length: 9 }, (_, i): Said => ({ id: `00000000-0000-0000-0000-00000000000${i}`, by: i === 4 ? "house" : "lane:game", words: `post ${i}`, side: "life" }));
  const h = hub();
  const v = new SocialVoices({ dir: mkdtempSync(join(tmpdir(), "voices-")), ask: h.ask, daemons: () => DAEMONS });
  assert.equal(await v.ahead(said), 6);
  assert.ok(h.asked.every((a) => a.b.text !== "post 4"));          // no one to voice it
  assert.equal(await v.ahead(said), 2);                              // the rest next round
  const fb = hub(false);
  const w = new SocialVoices({ dir: mkdtempSync(join(tmpdir(), "voices-")), ask: fb.ask, daemons: () => DAEMONS });
  assert.equal(await w.ahead(said), 0);
  assert.equal(fb.asked.length, 1);
});

test("a voice reaches only who may read the words, as they read them", () => {
  let t = Date.parse("2026-12-14T12:00:00Z");
  const now = () => t;
  const social = new Social(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia", now }), { now });
  const book = new Daebook({ db: new DatabaseSync(":memory:"), social, now });
  const visitor = book.who(book.visitor(25).token)!, member: Viewer = { kind: "member", actor: "person:mira" };
  const priced = social.makePost("lane:game", { words: "Saved nine weeks. She is green, 240 staters." });
  const heard = social.makePost("lane:game", { words: "Word is the hub sings.", mark: "HEARD", about: "hub" });
  assert.equal(book.said(visitor, heard), null);                    // gossip: members only, its voice too
  assert.equal(book.said(member, heard)?.words, "Word is the hub sings.");
  const v = book.said(visitor, priced)!, m = book.said(member, priced)!;
  assert.notEqual(v.words, m.words);                                 // a visitor hears it without the price
  assert.ok(!/240/.test(v.words));
  assert.equal(book.said(member, "00000000-0000-0000-0000-000000000000"), null);
});
