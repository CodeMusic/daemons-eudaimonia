// E-80: who sees the lanes' working memory and the machines at work, and a memory a daemon keeps private.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Minds } from "../src/mind.ts";
import { px, type Db } from "../src/praxis.ts";
import { makeServer } from "../src/server.ts";
import { Sight } from "../src/sight.ts";

const PW = "a good long secret", dir = mkdtempSync(join(tmpdir(), "eudaimonia-sight-"));
writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
let server: Server | null = null;
after(() => { server?.close(); server?.closeAllConnections(); });
const fresh = () => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });

test("the setting: the admins only until it is chosen, kept, and the admins only when its file can't be read", () => {
  const file = join(dir, "sight.json");
  assert.equal(new Sight(file).to, "admins");
  assert.throws(() => new Sight(file).set("everyone"), /admins \| observers/);
  new Sight(file).set("observers");
  assert.equal(new Sight(file).to, "observers");
  for (const bad of ["{", "null", '{"to":"all"}']) { writeFileSync(file, bad); assert.equal(new Sight(file).to, "admins", bad); }
});

test("a memory is private until its daemon says otherwise, in a space from before there was such a thing too", () => {
  const p = fresh(), m = new Minds(p), id = p.makeSpace({ title: "Working memory: app", prefix: "HELD", form: px.WORKING_MEMORY, reach: "home", actor: "lane:app" });
  px.hold(p, id, "An old one", { about: "old", actor: "lane:app" });
  m.hold("app", "A secret", { about: "s", private: true });
  const of = (about: string) => m.held("app").find((h) => h.about === about)!;
  assert.deepEqual([of("old").private, of("s").private], [false, true]);
  m.hold("app", "A secret, rewritten", { about: "s" });
  assert.deepEqual([of("s").words, of("s").private], ["A secret, rewritten", true]);
  m.hold("app", "Told now", { about: "s", private: false });
  assert.equal(of("s").private, false);
});

test("the site: the setting lets everyone signed in see, and never a private memory's words but to an admin", async () => {
  const accounts = new Accounts(null, 1 << 10), minds = new Minds(fresh());
  await accounts.open();
  const admin = accounts.byName("admin")!, auth: Record<string, Record<string, string>> = { nobody: {} };
  const cookie = (s: string) => ({ Cookie: `eudaimonia=${encodeURIComponent(s)}` });
  auth.admin = cookie((await accounts.changePassword(admin, "admin", PW)).session);
  for (const name of ["contributor", "observer", "host"]) {
    await accounts.register(`an-${name}`, PW);
    const a = accounts.approve(admin, accounts.waiting()[0].id, name === "host" ? "contributor" : name);
    if (name === "host") accounts.setLevel(admin, a.id, "host");
    auth[name] = cookie((await accounts.signIn(`an-${name}`, PW, true)).session);
  }
  auth.game = { Authorization: `Bearer ${(await accounts.make(admin, "game", "agent")).secret}` };
  const lane = { lane: "app", working: [], next: [], waiting: [], done: [], history: [], open: 0 };
  server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"), log: () => {}, minds, sight: new Sight(null),
    laneOf: async (k) => (k === "app-key" ? "app" : null), redmine: { board: async () => ({ lanes: [lane], projects: [], waiting: [] }), lane: async () => lane } as never,
    machines: { view: () => ({ machines: [{ name: "m", sessions: ["a session"], agents: ["an agent"], reviews: null }], tiiny: null }) } as never });
  await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const get = async (who: string, path: string) => (await fetch(base + path, { headers: auth[who] })).text();
  const post = (headers: Record<string, string>, path: string, body: unknown) => fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: base, ...headers }, body: JSON.stringify(body) });

  for (const b of [{ hold: "PLAINWORDS", about: "plain" }, { hold: "HIDDENWORDS", about: "hiddenabout", from: "hiddenfrom", private: true }])
    assert.equal((await post({ "X-Redmine-Key": "app-key" }, "/api/mind/app", b)).status, 200);
  const sees = async (who: string) => {
    let plain = true, hidden = true;
    for (const p of ["/api/board", "/api/lane/app"]) {
      const t = await get(who, p);
      plain &&= t.includes("PLAINWORDS");
      hidden &&= t.includes("HIDDENWORDS");
      if (!hidden) assert.doesNotMatch(t, /HIDDENWORDS|hiddenabout|hiddenfrom/, `${who} ${p}`);
    }
    return [plain, hidden, JSON.parse(await get(who, "/api/machines")).detail];
  };
  const everyone = async () => Object.fromEntries(await Promise.all(["admin", "game", "contributor", "observer", "host", "nobody"].map(async (w) => [w, await sees(w)])));
  const none = [false, false, false];
  assert.deepEqual(await everyone(), { admin: [true, true, true], game: [true, false, true], contributor: none, observer: none, host: none, nobody: none });

  for (const who of ["contributor", "observer", "host", "game", "nobody"]) assert.ok([401, 403].includes((await post(auth[who], "/api/sight", { to: "observers" })).status), who);
  for (const who of ["contributor", "observer", "game"]) assert.equal((await fetch(base + "/api/sight", { headers: auth[who] })).status, 403, who);
  assert.equal((await post(auth.admin, "/api/sight", { to: "all" })).status, 400);
  assert.equal((await post(auth.admin, "/api/sight", { to: "observers" })).status, 200);
  const some = [true, false, true];
  assert.deepEqual(await everyone(), { admin: [true, true, true], game: some, contributor: some, observer: some, host: none, nobody: none });
  const told = JSON.parse(await get("observer", "/api/lane/app")).lane.mind.find((h: { private: boolean }) => h.private);   // that there is one, and no more
  assert.deepEqual([told.words, told.about, told.from], ["", "", null]);
  await post(auth.admin, "/api/sight", { to: "admins" });
  assert.deepEqual((await everyone()).observer, none);
});
