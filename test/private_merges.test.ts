// E-24: PRIVATE MERGES -- which files are in conflict, both given to an admin alone, one put back, and nothing ever lost.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Accounts, Refused } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { machinesOf, PrivateMerges, TEXT_MOST } from "../src/private_merges.ts";
import { makeServer } from "../src/server.ts";
import { parts, together } from "../web/linediff.js";

const C = ".sync-conflict-20261207-140311-ABCDEF2";
function house() {
  const root = mkdtempSync(join(tmpdir(), "merges-")), p = (...x: string[]) => join(root, ...x);
  mkdirSync(p("docs", "private", "deep"), { recursive: true }); mkdirSync(p("books", "under"), { recursive: true }); mkdirSync(p("open"));
  mkdirSync(p("docs", "private", ".stversions"));
  writeFileSync(p(".stignore"), "// the list\n!/docs/private\n!/books/sealed.pdf\n!/../out\n(?d).DS_Store\n*\n");
  let t = 0;
  const merges = new PrivateMerges({ repos: [{ name: "HOUSE", root }], kept: p("kept"), now: () => (t += 60_000),
    machines: () => machinesOf(`<device id="ABCDEF2-AAAA" name="LAPTOP" x="1"></device><device id="BBBBBB2-AAAA" name="SEER"></device><apikey>secret</apikey>`) });
  return { root, p, merges };
}
const was = (v: { hereWas: string; otherWas: string }) => ({ hereWas: v.hereWas, otherWas: v.otherWas });
const refused = (status: number) => (e: unknown) => e instanceof Refused && e.status === status;

test("what is found: only where the private files are, and whose each is", () => {
  const { root, p, merges } = house();
  for (const f of [p("docs", "private", "deep", `a note${C}.md`), p("books", `sealed${C}.pdf`), p("docs", "private", `${C}.env`), p("docs", "private", C), p("books", "under", `no${C}.txt`), p("open", `no${C}.txt`), p("docs", "private", ".stversions", `no${C}.md`), p("docs", "private", "plain.md")])
    writeFileSync(f, "x");
  symlinkSync(p("open"), p("docs", "private", "link"));
  symlinkSync(p("open", "x"), p("docs", "private", `link${C}.md`));
  assert.deepEqual(merges.list().map((m) => [m.path, m.here, m.other, m.at]), [["books/sealed.pdf", "LAPTOP", "SEER", "2026-12-07T14:03:11"], ["docs/private/.env", "LAPTOP", "SEER", "2026-12-07T14:03:11"], ["docs/private/deep/a note.md", "LAPTOP", "SEER", "2026-12-07T14:03:11"]]);
  assert.equal(new PrivateMerges({ repos: [{ name: "X", root }], kept: p("kept") }).list()[0].here, "The one in place");
});

test("settled with words: one file, its mode kept, both as they were kept aside, nothing else left", () => {
  const { p, merges } = house(), place = p("docs", "private", "n.md"), other = p("docs", "private", `n${C}.md`);
  writeFileSync(place, "one\ntwo\n"); writeFileSync(other, "one\nthree\n"); chmodSync(place, 0o640);
  const v = merges.view(merges.list()[0].id);
  assert.deepEqual([v.hereText, v.otherText, v.text, v.gone], ["one\ntwo\n", "one\nthree\n", true, false]);
  assert.deepEqual(merges.settle(v.id, { text: "é\n", ...was(v) }), { left: 0 });
  assert.equal(readFileSync(place, "utf8"), "é\n");
  assert.equal(statSync(place).mode & 0o777, 0o640);
  assert.deepEqual(readdirSync(p("docs", "private")).sort(), [".stversions", "deep", "n.md"]);
  const kept = p("kept", readdirSync(p("kept"))[0]);
  assert.deepEqual(readdirSync(kept).sort().map((f) => readFileSync(join(kept, f), "utf8")), ["one\ntwo\n", "one\nthree\n"]);
  assert.equal(statSync(p("kept")).mode & 0o777, 0o700);
  assert.throws(() => merges.view(v.id), refused(404));
});

test("a side taken whole, text or not, and one that is gone from its place", () => {
  const { p, merges } = house(), place = p("docs", "private", "b.bin"), other = p("docs", "private", `b${C}.bin`);
  const settle = (body: object) => { const v = merges.view(merges.list()[0].id); merges.settle(v.id, { ...body, ...was(v) }); };
  writeFileSync(place, Buffer.from([0, 1])); writeFileSync(other, Buffer.from([0, 2]));
  const v = merges.view(merges.list()[0].id);
  assert.deepEqual([v.text, v.hereText, v.otherText], [false, null, null]);
  assert.throws(() => merges.settle(v.id, { text: "x", ...was(v) }), refused(400));
  settle({ take: "other" });
  assert.deepEqual([...readFileSync(place)], [0, 2]);
  writeFileSync(other, Buffer.from([0, 3]));
  settle({ take: "here" });
  assert.deepEqual([[...readFileSync(place)], existsSync(other)], [[0, 2], false]);
  writeFileSync(p("docs", "private", `gone${C}.md`), "was here");
  assert.equal(merges.view(merges.list()[0].id).gone, true);
  settle({ take: "here" });
  assert.equal(existsSync(p("docs", "private", "gone.md")), false);
  writeFileSync(p("docs", "private", `gone${C}.md`), "was here");
  settle({ take: "other" });
  assert.equal(readFileSync(p("docs", "private", "gone.md"), "utf8"), "was here");
});

test("refused, and nothing changed: one changed meanwhile, an id that is none, a choice that is none", () => {
  const { p, merges } = house(), place = p("docs", "private", "n.md"), other = p("docs", "private", `n${C}.md`);
  writeFileSync(place, "a"); writeFileSync(other, "b");
  const v = merges.view(merges.list()[0].id);
  writeFileSync(place, "changed");
  for (const b of [{ take: "here" }, { take: "other" }, { text: "x" }]) assert.throws(() => merges.settle(v.id, { ...b, ...was(v) }), refused(409));
  const w = merges.view(v.id);
  for (const b of [{}, { take: "both" }, { take: "nope", text: "x" }, { text: 4 }]) assert.throws(() => merges.settle(v.id, { ...b, ...was(w) }), Refused);
  assert.throws(() => merges.settle(v.id, { text: "x".repeat(2 * TEXT_MOST + 1), ...was(w) }), refused(413));
  assert.throws(() => merges.view("0".repeat(16)), refused(404));
  assert.deepEqual([readFileSync(place, "utf8"), readFileSync(other, "utf8"), existsSync(p("kept"))], ["changed", "b", false]);
});

test("a write that lands while one is being settled is never lost", () => {
  const { p, merges } = house(), place = p("docs", "private", "n.md"), other = p("docs", "private", `n${C}.md`);
  writeFileSync(place, "A"); writeFileSync(other, "B");
  const v = merges.view(merges.list()[0].id);
  for (const take of ["other", "here"]) {
    // the write comes between the first look and the last: as the choice is read, after both were
    const body = { hereWas: v.hereWas, otherWas: v.otherWas, get take() { writeFileSync(place, "NEW"); return take; } };
    assert.throws(() => merges.settle(v.id, body), refused(409));
    assert.deepEqual([readFileSync(place, "utf8"), readFileSync(other, "utf8")], ["NEW", "B"]);
    assert.deepEqual(readdirSync(p("docs", "private")).filter((f) => f.startsWith("~")), []);
    writeFileSync(place, "A");
  }
});

test("the API: anyone learns how many; only a signed-in admin, which and what; a log never says", async () => {
  const { p, merges } = house(), dir = mkdtempSync(join(tmpdir(), "merges-site-")), said: string[] = [];
  writeFileSync(p("docs", "private", "secretname.md"), "a"); writeFileSync(p("docs", "private", `secretname${C}.md`), "b");
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10); await accounts.open();
  const admin = accounts.byName("admin")!;
  const cookies: Record<string, string> = { admin: (await accounts.changePassword(admin, "admin", "a good long secret")).session };
  await accounts.register("plain", "a good long secret"); accounts.approve(admin, accounts.waiting()[0].id, "contributor");
  cookies.plain = (await accounts.signIn("plain", "a good long secret", true)).session;
  const agent = await accounts.make(admin, "game", "agent");
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, log: (l) => said.push(l), merges });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const ask = (path: string, headers: Record<string, string> = {}, body?: unknown) => fetch(base + path, body === undefined ? { headers } : { method: "POST", headers: { ...headers, origin: base, "content-type": "application/json" }, body: JSON.stringify(body) });
  const as = (who: string) => ({ cookie: `eudaimonia=${encodeURIComponent(cookies[who])}` });
  try {
    assert.equal(await (await ask("/api/private-merges/count")).text(), '{"count":1}');
    const id = merges.list()[0].id, one = `/api/private-merges/${id}`, v = merges.view(id);
    for (const path of ["/api/private-merges", one]) {
      assert.equal((await ask(path)).status, 401);
      assert.equal((await ask(path, as("plain"))).status, 403);
      assert.equal((await ask(path, { authorization: `Bearer ${agent.secret}` })).status, 403);
    }
    assert.equal((await ask(one, as("plain"), { take: "here", ...was(v) })).status, 403);
    const long = { text: "y".repeat(300_000), ...was(v) };
    assert.equal((await ask(one, as("plain"), long)).status, 413, "only an admin sends so much");
    assert.equal((await (await ask(one, as("admin"))).json()).otherText, "b");
    assert.deepEqual(await (await ask(one, as("admin"), long)).json(), { left: 0 });
    assert.equal(readFileSync(p("docs", "private", "secretname.md"), "utf8").length, 300_000);
    assert.ok(said.some((l) => /settled a private merge/.test(l)));
    assert.ok(!said.join("\n").includes("secretname"));
  } finally { server.close(); server.closeAllConnections(); }
});

test("two texts as parts: each side is whole again from them, and the ticks choose", () => {
  const word = (n: number) => "abcd"[n % 4];
  let seed = 7; const r = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
  for (let i = 0; i < 400; i++) {
    const text = () => Array.from({ length: r() % 9 }, () => word(r() >> 8)).join("\n") + (r() % 2 ? "\n" : "");
    const a = text(), b = text(), ps = parts(a, b);
    const ticked = (here: boolean, other: boolean) => together(ps, ps.map(() => ({ here, other })));
    assert.equal(ticked(true, false), a); assert.equal(ticked(false, true), b);
  }
  assert.deepEqual(parts("a\nb\nc", "a\nx\nc"), [{ same: ["a"] }, { here: ["b"], other: ["x"] }, { same: ["c"] }]);
  const big = Array.from({ length: 3000 }, (_, i) => `l${i}`).join("\n"), ps = parts(big, big.replaceAll("l", "m"));
  assert.equal(ps.length, 1);
});
