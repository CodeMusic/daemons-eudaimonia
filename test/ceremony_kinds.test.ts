// E-84: /ceremonies -- every kind in its group, what each viewer may open, and the links to a moment.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { ADMIN_ONLY, CEREMONIES, ITEMS } from "../src/ceremonies.ts";
import { makeServer } from "../src/server.ts";
import { GROUPS, groupsFor, momentAt } from "../web/ceremony_kinds.js";

const answer = (kinds: readonly string[], more = {}) => ({ items: kinds.map((kind) => ({ kind, count: 3, fresh: kind === "syncups" ? [{}, {}] : [] })), refinement: [], gameplan: false, ...more });
const kindsOf = (v: unknown, play: boolean) => groupsFor(v, play).flatMap((g: { kinds: any[] }) => g.kinds);
const ids = (v: unknown, play: boolean) => kindsOf(v, play).map((k: { id: string }) => k.id);

test("every kind the ticket names is there, and every list the site keeps has a card", () => {
  const all = GROUPS.flatMap((g) => g.kinds);
  for (const id of ["gameplan", "powerup", "showcases", "levelup", "finetuning", "both", "extralife"]) assert.ok(all.some((k) => k.id === id), id);
  assert.deepEqual([...new Set(all.map((k) => k.list).filter(Boolean))].sort(), [...CEREMONIES].sort());
  for (const k of all.filter((x) => (CEREMONIES as readonly string[]).includes(x.id))) assert.equal(k.symbol, ITEMS[k.id as keyof typeof ITEMS].symbol, k.id);
});

test("an admin sees all of it; a list says how many it holds and how many are new", () => {
  const v = answer(CEREMONIES, { gameplan: true, will: true, refinement: [{ name: "DESIGN REFINEMENT", href: "/refinement#design" }] });
  assert.equal(ids(v, true).length, GROUPS.flatMap((g) => g.kinds).length);
  const of = (id: string) => kindsOf(v, true).find((k: { id: string }) => k.id === id);
  assert.deepEqual(of("syncups").links, [{ name: "THE SYNCUPS (3)", href: "/dashboard#ceremony=syncups", fresh: 2 }]);
  assert.deepEqual(of("gameplan").links.map((l: { href: string }) => l.href), ["/play", "/gameplan"]);
  assert.deepEqual(of("refinement").links, [{ name: "DESIGN REFINEMENT", href: "/refinement#design" }]);
});

test("what a viewer may not open is left out, and what is not built says so and opens nothing", () => {
  const member = ids(answer(CEREMONIES.filter((k) => !ADMIN_ONLY.includes(k))), true);
  assert.ok(!member.includes("oneones") && !member.includes("refinement") && member.includes("gameplan"));
  assert.deepEqual(ids(null, true), ["gameplan", "powerup", "levelup", "finetuning", "both", "extralife"]);
  assert.deepEqual(ids(null, false), ["powerup", "extralife"]);
  const soon = kindsOf(answer(CEREMONIES), true).filter((k: { soon: boolean }) => k.soon);
  assert.deepEqual(soon.map((k: { id: string }) => k.id), ["powerup", "extralife"]);
  assert.ok(soon.every((k: { links: unknown[] }) => !k.links.length));
});

test("a parked talk's link goes on to its moment; any other hash stays", () => {
  assert.equal(momentAt("#syncup=R1C3H/Worlds/W1D2"), "/dashboard#syncup=R1C3H/Worlds/W1D2");
  assert.equal(momentAt("#adhoc=R1C3H/the-pier"), "/dashboard#adhoc=R1C3H/the-pier");
  for (const h of ["", "#", "#egg", "#syncup", "#//elsewhere.example"]) assert.equal(momentAt(h), null);
});

test("over HTTP: /ceremonies is served, with what it loads", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-kinds-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const page = await fetch(base + "/ceremonies");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /ceremonies_page\.js/);
    for (const f of ["ceremonies_page.js", "ceremony_kinds.js"]) assert.equal((await fetch(`${base}/${f}`)).status, 200, f);
    assert.match(await (await fetch(base + "/home")).text(), /class="cover" href="\/ceremonies"/);
  } finally { server.close(); }
});
