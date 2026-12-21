// ONE TOP BAR and the corner's ? (E-138, E-139): what the bar holds for whoever is here, and that no page is without them.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { COMPANY, companyHref, live, seat, slotFor, stands } from "../web/bar_model.js";

const ROOT = join(import.meta.dirname, ".."), web = (f: string) => readFileSync(join(ROOT, "web", f), "utf8");
const person = (more = {}) => ({ account: { name: "admin", kind: "person", level: "admin", admin: true, ...more }, limited: false });
const NOBODY = { account: null, limited: false };

test("the symbol left of the name is HOME's grid, and on HOME the almanac's, for the one it is kept for", () => {
  for (const p of ["/dashboard", "/fields/", "/almanac", "/help", "/frm/FRM/README.html"]) assert.deepEqual([slotFor(p, person()).icon, slotFor(p, person()).href], ["grid", "/home"]);
  assert.deepEqual([slotFor("/home", person()).icon, slotFor("/home", person()).href], ["almanac", "/almanac"]);
  assert.equal(slotFor("/home", person({ admin: false, level: "observer" })).icon, "grid", "an observer has no almanac to open");
  assert.equal(slotFor("/home", person({ kind: "agent" })).icon, "grid", "nor has an agent");
  assert.equal(slotFor("/privacy", NOBODY).href, "/", "signed out, home is the front door");
});

test("a seat: a first password to change is not in yet, and a guest is no member", () => {
  assert.equal(seat({ ...person(), limited: true }).admin, false);
  assert.equal(seat(person({ level: "guest", admin: false })).member, false);
  assert.equal(seat(person({ level: "contributor", admin: false })).member, true);
  assert.equal(seat(null).inside, false);
});

test("the bar stands everywhere but over a live session of someone with no account", () => {
  assert.equal(live("/play/K7MQX2"), true); assert.equal(live("/play"), false);
  assert.equal(stands("/play/K7MQX2", NOBODY), false);
  assert.equal(stands("/play/K7MQX2", person()), true);
  assert.equal(stands("/play", NOBODY), true);
});

test("each thing the company's icon opens is a part THE COMPANY has", () => {
  const js = web("company.js");
  for (const c of COMPANY) { assert.match(js, new RegExp(`id: "company-${c.id}"`)); assert.equal(companyHref(c.id), `/dashboard#company=${c.id}`); }
});

// every page's shell, FIELDS' two among them: a new page that forgets either fails here
const shells = [...readdirSync(join(ROOT, "web")).filter((f) => f.endsWith(".html")).map((f) => `web/${f}`), "fields/web/index.html", "fields/web/dmail.html"];
for (const f of shells) test(`${f} has the bar, and the corner's ? and egg`, () => {
  const html = readFileSync(join(ROOT, f), "utf8");
  assert.match(html, /src="\/spot\.js"/, "spot.js brings both");
  assert.match(html, /href="\/bar\.css"/);
  assert.equal((html.match(/id="topbar"/g) ?? []).length, f === "web/front.html" ? 0 : 1);   // the front door is the sign-in itself
});

test("the bar and the corner style themselves: neither leans on a sheet some pages do not load", () => {
  const css = web("bar.css").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media[^{]*\{/g, "");
  for (const rule of css.matchAll(/(?:^|[{}])\s*([^@{}][^{}]*)\{/g)) for (const sel of rule[1].split(","))
    assert.match(sel, /#topbar|#corner/, `outside the bar: ${sel.trim()}`);
  assert.equal(existsSync(join(ROOT, "web/banner.js")), false);
});

test("every page's script parses: the browser is the only other thing that would say", async () => {
  const run = promisify(execFile), all = ["web", "fields/web"].flatMap((d) => readdirSync(join(ROOT, d)).filter((f) => f.endsWith(".js")).map((f) => join(ROOT, d, f)));
  const bad: string[] = [];
  const next = async () => { for (let f = all.pop(); f; f = all.pop()) await run(process.execPath, ["--check", f]).catch((e: Error) => bad.push(e.message)); };
  await Promise.all(Array.from({ length: 6 }, next));
  assert.deepEqual(bad, []);
});
