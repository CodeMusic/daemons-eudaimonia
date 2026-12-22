// ONE TOP BAR and the corner's ? (E-138, E-139): what the bar holds for whoever is here, and that no page is without them.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { COMPANY, companyAsked, companyAt, companyHref, companyName, companyOver, companyPlace, live, seat, slotFor, stands } from "../web/bar_model.js";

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

test("each thing the company's icon opens is a tab of SETTINGS, with a page of its own", () => {
  const js = web("company.js");
  for (const c of COMPANY) {
    assert.match(js, new RegExp(`import \\* as ${c.id} from "\\./company_${c.id}\\.js"`));
    assert.match(web(`company_${c.id}.js`), /export function draw\(c\)/);
    assert.equal(companyHref(c.id), `/dashboard#company=${c.id}`); assert.equal(companyPlace(c.id)?.tab, c.id);
  }
});

test("a place in SETTINGS goes in an address and comes back; THE COMPANY's old one still opens", () => {
  const deep = { tab: "bands", band: "band-1", field: "field-2", lane: "pi-zero" };
  assert.equal(companyAt(deep), "bands:band-1:field-2:pi-zero"); assert.deepEqual(companyPlace(companyAt(deep)), deep);
  assert.deepEqual(companyPlace("org"), { tab: "bands", band: null, field: null, lane: null });
  assert.equal(companyPlace("nowhere"), null); assert.equal(companyPlace("bands:<b>:field-1")!.field, null, "a Field with no band is no place");
  assert.equal(companyAsked("/dashboard", "", "#company")!.tab, "bands"); assert.equal(companyAsked("/dashboard", "", "#company=hours")!.tab, "hours");
  assert.equal(companyAsked("/almanac", "", "#company=hours"), null); assert.equal(companyAsked("/dashboard", "", "#companyx"), null);
  assert.equal(companyOver("/almanac", "?view=year&company=hours", "#june", deep), "/almanac?view=year&company=bands:band-1:field-2:pi-zero#june");
  assert.deepEqual(companyAsked("/almanac", "?view=year&company=bands:band-1:field-2:pi-zero", "#june"), deep);
});

test("the company in words", () => {
  assert.equal(companyName("Orchard"), "THE ORCHARD MANIFOLD"); assert.equal(companyName("The Orchard"), "THE ORCHARD MANIFOLD"); assert.equal(companyName(""), "YOUR COMPANY");
});

test("SETTINGS asks in the site's own dialogs, never the browser's", () => {
  for (const f of readdirSync(join(ROOT, "web")).filter((x) => /^(company.*|ask|route|bar)\.js$/.test(x))) assert.doesNotMatch(web(f), /(^|[^.\w])(confirm|alert|prompt)\(/m, f);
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
