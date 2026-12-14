// THE d-SUITE stage 5: every daemon an address, made by code from the record; nothing leaves the house (5.4).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addressOf, directory, DOMAIN, isInside, localOf, MemberAddresses, refuseOutside, resolve } from "../src/addresses.ts";

const dir = () => directory({
  lanes: [{ lane: "game", daemon: "ROVERCUB" }, { lane: "audio", daemon: "Échö" }, { lane: "art", daemon: "PACKET" }, { lane: "docs", daemon: "PACKET" }, { lane: "ops", daemon: null }],
  fields: [{ name: "Worlds", conductor: "game" }, { name: "Platform", conductor: null }],
  schoolHead: "daemon:58",
  members: { rowan: "Rowan", sam: "rovercub" },
});

test("a daemon's own address by its name; two of one name told apart by lane; aliases by lane, Field and role", () => {
  const d = dir(), at = (l: string) => `${l}@${DOMAIN}`;
  assert.equal(addressOf(d, "agent:game"), at("rovercub"));
  assert.equal(addressOf(d, "agent:audio"), at("echo"));
  assert.equal(addressOf(d, "agent:art"), at("packet-art"));
  assert.equal(addressOf(d, "agent:docs"), at("packet-docs"));
  assert.equal(addressOf(d, "agent:ops"), null, "no daemon, no own address");
  assert.equal(resolve(d, " LANE-OPS@daemons.codemusic.ca ")?.to, "agent:ops");
  assert.equal(resolve(d, at("worlds"))?.to, "agent:game", "a Field's reaches its Resolution Conductor");
  assert.equal(resolve(d, at("platform")), null, "a Field with no conductor has no address yet");
  assert.equal(resolve(d, at("the-board"))?.to, "daemon:58");
  assert.equal(addressOf(d, "person:rowan"), at("rowan"));
  assert.equal(addressOf(d, "person:sam"), null, "a member never takes a daemon's");
  assert.equal(new Set(d.map((a) => a.address)).size, d.length, "every address once");
});

test("5.4: nothing leaves the house; an unknown house address is refused too", () => {
  const d = dir();
  assert.equal(isInside(`a@${DOMAIN}`), true);
  assert.equal(isInside("a@example.com"), false);
  assert.equal(isInside(`a@x.${DOMAIN}`), false);
  assert.match(refuseOutside(d, [`rovercub@${DOMAIN}`, "someone@example.com"])!, /Nothing leaves the house/);
  assert.match(refuseOutside(d, [`nobody@${DOMAIN}`])!, /No one here/);
  assert.equal(refuseOutside(d, [`rovercub@${DOMAIN}`, `worlds@${DOMAIN}`]), null);
});

test("an admin gives a member an address: never a taken one, never the house's own, kept in a file", () => {
  const f = join(mkdtempSync(join(tmpdir(), "addr-")), "addresses.json");
  const m = new MemberAddresses(f);
  const d = directory({ lanes: [{ lane: "game", daemon: "ROVERCUB" }], fields: [], members: m.view() });
  assert.equal(m.give("rowan", "Rowan Lead", d), `rowan-lead@${DOMAIN}`);
  assert.throws(() => m.give("sam", "rovercub", d), /taken/);
  assert.throws(() => m.give("sam", "postmaster", d), /kept for the house/);
  assert.deepEqual(new MemberAddresses(f).view(), { rowan: "rowan-lead" });
  m.give("rowan", "", d);
  assert.deepEqual(new MemberAddresses(f).view(), {});
  assert.equal(localOf("  Crystal  Clear! "), "crystal-clear");
});

test("/api/addresses: the signed in read the book; an admin gives a member theirs, which then shows in the workspace", async () => {
  const { Accounts } = await import("../src/accounts.ts");
  const { Avatars } = await import("../src/avatars.ts");
  const { makeServer } = await import("../src/server.ts");
  const d = mkdtempSync(join(tmpdir(), "eud-addr-"));
  const accounts = new Accounts(join(d, "accounts.json"));
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const server = makeServer({ accounts, avatars: new Avatars(join(d, "cards.json"), join(d, "DAEMONS")), web: join(import.meta.dirname, "..", "web"), log: () => {},
                              addresses: new MemberAddresses(join(d, "addresses.json")) });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as import("node:net").AddressInfo).port}`;
  try {
    assert.equal((await fetch(base + "/api/addresses")).status, 401);
    const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) }))
      .headers.get("set-cookie")!.split(";")[0];
    const post = (b: object) => fetch(base + "/api/addresses", { method: "POST", headers: { cookie, origin: base, "content-type": "application/json" }, body: JSON.stringify(b) });
    assert.equal((await (await post({ person: "admin", local: "the lead" })).json()).address, `the-lead@${DOMAIN}`);
    assert.equal((await post({ person: "nobody", local: "x" })).status, 404);
    const book = await (await fetch(base + "/api/addresses", { headers: { cookie } })).json();
    assert.equal(book.me, `the-lead@${DOMAIN}`);
    assert.equal((await (await fetch(base + "/api/workspace/home", { headers: { cookie } })).json()).address, `the-lead@${DOMAIN}`);
  } finally { server.closeAllConnections(); await new Promise<void>((r) => server.close(() => r())); }
});
