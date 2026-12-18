// THE MANIFOLD WORKSPACE's sharing (d-Suite stage 3.4): one function, mayOpen, over every way a thing is shared and every
// kind of viewer (plan, global constraints).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mayEdit, mayOpen, mayShare, ONLY_ME, placed, refuseShare, shareOf, standing, type Share, type Viewer } from "../src/share.ts";

const person = (name: string, admin = false): Viewer => ({ actor: `person:${name}`, admin, fields: [], bands: [], employers: [] });
const daemon = (lane: string, field: string, employers: string[] = ["manifold"], band = "band-1"): Viewer => ({ actor: `agent:${lane}`, admin: false, fields: [field], bands: [band], employers });
const VIEWERS: Record<string, Viewer> = {
  visitor: null, maker: person("rowan"), admin: person("lead", true), friend: person("sam"), stranger: person("kit"),
  worlds: daemon("game", "WORLDS"), voices: daemon("audio", "VOICES"), callow: daemon("tutor", "SCHOOL", ["callow"], "band-2"),
};
const with_ = (s: Partial<Share>): Share => ({ ...ONLY_ME, ...s });
const SHARES: Record<string, Share> = {
  "only me": ONLY_ME, "a person": with_({ actors: ["person:sam"] }), "a daemon": with_({ actors: ["agent:audio"] }),
  "a Field": with_({ fields: ["WORLDS"] }), "a band": with_({ bands: ["band-2"] }), "an employer": with_({ employers: ["callow"] }), "everyone signed in": with_({ everyone: true }),
  "a public link": with_({ public: true }),
};
// who may open each: the maker and the admin always; the rest as shared
const OPENS: Record<string, string[]> = {
  "only me": [], "a person": ["friend"], "a daemon": ["voices"], "a Field": ["worlds"], "a band": ["callow"], "an employer": ["callow"],
  "everyone signed in": ["friend", "stranger", "worlds", "voices", "callow"], "a public link": ["visitor", "friend", "stranger", "worlds", "voices", "callow"],
};

test("mayOpen: every share, every viewer", () => {
  for (const [how, share] of Object.entries(SHARES))
    for (const [who, v] of Object.entries(VIEWERS)) {
      const want = who === "maker" || who === "admin" || OPENS[how].includes(who);
      assert.equal(mayOpen(v, { maker: "person:rowan", share }), want, `${how}, ${who}`);
    }
});

test("mayEdit: the maker, an admin and the editors named; never a visitor, even by a public link", () => {
  const t = { maker: "person:rowan", share: with_({ public: true, actors: ["person:sam"], editors: ["person:sam"] }) };
  assert.deepEqual(Object.entries(VIEWERS).filter(([, v]) => mayEdit(v, t)).map(([k]) => k), ["maker", "admin", "friend"]);
  assert.equal(mayEdit(VIEWERS.friend, { maker: "person:rowan", share: with_({ editors: ["person:sam"] }) }), false, "an editor it is not shared with opens nothing");
  assert.deepEqual(Object.entries(VIEWERS).filter(([, v]) => mayShare(v, t)).map(([k]) => k), ["maker", "admin"]);
});

test("a public link is a person's; a daemon's thing goes public only by an admin", () => {
  const pub = with_({ public: true });
  assert.equal(refuseShare(VIEWERS.maker, { maker: "person:rowan", share: ONLY_ME }, pub), null);
  assert.match(refuseShare(VIEWERS.worlds, { maker: "agent:game", share: ONLY_ME }, pub)!, /lead's yes/);
  assert.equal(refuseShare(VIEWERS.admin, { maker: "agent:game", share: ONLY_ME }, pub), null);
  assert.match(refuseShare(VIEWERS.friend, { maker: "person:rowan", share: ONLY_ME }, with_({ everyone: true }))!, /maker or an admin/);
});

test("a share as asked for is made safe", () => {
  assert.deepEqual(shareOf({ everyone: "yes", actors: ["person:sam", 4, "person:sam", "<script>"], extra: 1 }),
                   { everyone: false, public: false, actors: ["person:sam"], fields: [], bands: [], employers: [], editors: [] });
  assert.deepEqual(shareOf(null), ONLY_ME);
});

test("employersOf: every lane's daemon is MANIFOLD's, CALLOW SCHOOL's too with a job there; a person works for none here", async () => {
  const { employersOf } = await import("../src/share.ts");
  assert.deepEqual(employersOf("agent"), ["manifold"]);
  assert.deepEqual(employersOf("agent", ["callow"]), ["manifold", "callow"]);
  assert.deepEqual(employersOf("person", ["callow"]), []);
  const t = { maker: "person:rowan", share: shareOf({ employers: ["callow"] }) };
  assert.equal(mayOpen({ actor: "agent:game", admin: false, fields: [], bands: [], employers: employersOf("agent") }, t), false);
  assert.equal(mayOpen({ actor: "agent:game", admin: false, fields: [], bands: [], employers: employersOf("agent", ["callow"]) }, t), true);
});

test("E-132: the org, a band or a Field may be given EDIT; only those it is shared with gain it, and a public link never", () => {
  const edits = (s: Partial<Share>) => Object.entries(VIEWERS).filter(([, v]) => mayEdit(v, { maker: "person:rowan", share: with_(s) })).map(([k]) => k);
  assert.deepEqual(edits({ everyone: true }), ["maker", "admin"]);
  assert.deepEqual(edits({ everyone: true, editors: ["everyone"] }), ["maker", "admin", "friend", "stranger", "worlds", "voices", "callow"]);
  assert.deepEqual(edits({ everyone: true, fields: ["WORLDS"], editors: ["field:WORLDS"] }), ["maker", "admin", "worlds"]);
  assert.deepEqual(edits({ bands: ["band-1"], editors: ["band:band-1"] }), ["maker", "admin", "worlds", "voices"]);
  assert.deepEqual(edits({ everyone: true, editors: ["band:band-1"] }), ["maker", "admin"], "EDIT for a band it is not shared with gives nothing");
  assert.deepEqual(edits({ public: true, editors: ["everyone"] }), ["maker", "admin"]);
});

test("E-132: YOURS, or SHARED and how; an admin sees what nobody shared with them as neither", () => {
  const t = { maker: "agent:audio", share: with_({ bands: ["band-1"], fields: ["WORLDS"], actors: ["person:sam"], editors: ["field:WORLDS"] }) };
  assert.deepEqual(standing(VIEWERS.voices, t), { yours: true, via: [], with: [
    { kind: "actor", id: "person:sam", edit: false }, { kind: "field", id: "WORLDS", edit: true }, { kind: "band", id: "band-1", edit: false }] });
  assert.deepEqual(standing(VIEWERS.worlds, t), { yours: false, via: [{ kind: "field", id: "WORLDS", edit: true }, { kind: "band", id: "band-1", edit: false }], with: [] });
  const admin = standing(VIEWERS.admin, t);
  assert.deepEqual([admin.yours, admin.via, admin.with.length], [false, [], 3]);
});

test("E-132: a share names its Fields and bands, and is kept by their ids", () => {
  const org = { bands: [{ id: "band-1", name: "MANIFOLD" }], fields: [{ id: "field-1", name: "Worlds" }] };
  const s = placed({ fields: ["WORLDS", "field-1", "field-9"], bands: ["manifold"], editors: ["field:worlds", "person:sam"] }, org);
  assert.deepEqual([s.fields, s.bands, s.editors], [["field-1", "field-9"], ["band-1"], ["field:field-1", "person:sam"]]);
  assert.throws(() => placed({ fields: ["Wrlds"] }, org), /No Field is called Wrlds/);
  assert.throws(() => placed({ bands: ["nobody"] }, org), /No band is called nobody/);
});
