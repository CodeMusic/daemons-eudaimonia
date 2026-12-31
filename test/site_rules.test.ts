// E-39: PLAYWRIGHT on real sites -- an allowlist per tenancy, reading free, writing asked, our own sites free to test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hostOf, kindOf, listed, ownHost, portOf, privateAddr, request, siteOf, SiteLists, step, testSite } from "../src/site_rules.ts";

const SITES = ["example.com", "recipes.test.org"];

test("a site is kept as its bare host", () => {
  assert.equal(siteOf("https://www.Example.com/shop?x=1"), "example.com");
  assert.equal(siteOf("*.example.com"), "example.com");
  assert.equal(siteOf("example.com:8443/a"), "example.com");
  for (const bad of ["", "not a site", "localhost", "user@example.com", "javascript:alert(1)", "http://1.2.3.4"]) assert.equal(siteOf(bad), null, bad);
});

test("a listed site takes the names under it, and nothing beside it", () => {
  assert.ok(listed("shop.example.com", SITES));
  assert.ok(listed("www.example.com", SITES));
  assert.ok(!listed("example.com.evil.net", SITES));
  assert.ok(!listed("badexample.com", SITES));
  assert.ok(!listed("test.org", SITES));
});

test("our own: the house's names, the tailnet and this machine; not the house's look-alikes", () => {
  for (const h of ["daemons.codemusic.ca", "status.daemons.codemusic.ca", "roverbyteseer", "box.tail1234.ts.net", "100.101.1.2", "localhost", "127.0.0.1"]) assert.ok(ownHost(h), h);
  for (const h of ["codemusic.ca", "daemons.codemusic.ca.evil.net", "evildaemons.codemusic.ca.io", "8.8.8.8", "example.com"]) assert.ok(!ownHost(h), h);
  for (const h of ["router", "printer", "com", "intranet"]) assert.ok(!ownHost(h), `a dotless name not the house's: ${h}`);
  assert.ok(ownHost("im1ac") && ownHost("RoverByteSeer"));
  assert.ok(ownHost("kitchen-pi", ["kitchen-pi"]) && !ownHost("roverbyteseer", ["kitchen-pi"]), "the runner may name the machines");
});

const TESTS = { machines: ["roverbyteseer"], tests: ["127.0.0.1:4740", "roverbyteseer:4999", "[::1]:5000", "test.daemons.codemusic.ca"] };

test("a test site: one of ours, named, by host or host:port", () => {
  assert.equal(portOf("http://127.0.0.1:4740/x"), 4740);
  assert.equal(portOf("https://example.com/"), 443);
  assert.ok(testSite("http://127.0.0.1:4740/save", TESTS));
  assert.ok(!testSite("http://127.0.0.1:8645/webhook", TESTS), "Hermes's webhook is ours but no test site");
  assert.ok(!testSite("http://roverbyteseer:3333/issues/1.json", TESTS), "PRAXIS is ours but no test site");
  assert.ok(testSite("http://roverbyteseer:4999/", TESTS));
  assert.ok(testSite("http://[::1]:5000/", TESTS) && !testSite("http://[::1]:5001/", TESTS));
  assert.ok(testSite("https://test.daemons.codemusic.ca/any", TESTS));
  assert.ok(!testSite("https://example.com/", { machines: [], tests: ["example.com"] }), "a test site must be ours");
  assert.ok(!testSite("http://127.0.0.1:4740/save"), "none by default");
});

test("reading and gathering run freely; a button pressed is a write unless shown otherwise", () => {
  for (const d of ["goto", "read", "screenshot", "scroll", "hover", "wait", "fill", "select", "check"] as const) assert.equal(kindOf({ do: d }), "read", d);
  assert.equal(kindOf({ do: "read", label: "Order history" }), "read");
  assert.equal(kindOf({ do: "click", link: true, label: "Next page" }), "read");
  assert.equal(kindOf({ do: "click", label: "Next page" }), "submit");
  assert.equal(kindOf({ do: "click", link: true, label: "Delete account" }), "post");
  assert.equal(kindOf({ do: "click", label: "Add to cart" }), "purchase");
  assert.equal(kindOf({ do: "click", link: true, label: "Buy now" }), "purchase");
  assert.equal(kindOf({ do: "click", label: "Post comment" }), "post");
  assert.equal(kindOf({ do: "submit" }), "submit");
  assert.equal(kindOf({ do: "upload" }), "post");
  assert.equal(kindOf({ do: "press", key: "ArrowDown" }), "read");
  assert.equal(kindOf({ do: "press", key: "Enter" }), "submit");
});

test("a step: refused off the list, asked for a write, run for a read or on our own site", () => {
  assert.deepEqual(step({ do: "goto", url: "https://shop.example.com/a" }, SITES), { go: "run" });
  assert.equal(step({ do: "goto", url: "https://elsewhere.net/" }, SITES).go, "refuse");
  assert.equal(step({ do: "goto", url: "file:///etc/passwd" }, SITES).go, "refuse");
  assert.equal(step({ do: "click" }, SITES).go, "refuse", "no page, nothing to act on");
  const buy = step({ do: "click", label: "Place order" }, SITES, "https://example.com/cart");
  assert.equal(buy.go, "ask");
  assert.equal(buy.go === "ask" && buy.write, "purchase");
  assert.match(buy.go === "ask" ? buy.why : "", /waits for you/);
  assert.deepEqual(step({ do: "goto", url: "http://roverbyteseer:3333/issues/1" }, []), { go: "run" }, "our own read without a list");
  assert.equal(step({ do: "click", label: "Post comment" }, [], "https://eudaimonia.daemons.codemusic.ca/x").go, "ask", "a write on our own live site waits");
  assert.equal(step({ do: "submit" }, [], "http://roverbyteseer:3333/issues/1").go, "ask", "PRAXIS holds real tickets");
  assert.equal(step({ do: "goto", url: "http://router/" }, []).go, "refuse");
  assert.deepEqual(step({ do: "submit" }, [], "http://127.0.0.1:4740/x", TESTS), { go: "run" }, "a test site is free to write");
  assert.equal(step({ do: "submit" }, [], "http://127.0.0.1:8645/x", TESTS).go, "ask");
});

test("at the wire: pages only where allowed, reads from anywhere, nothing sent out unless approved", () => {
  const nav = (url: string) => ({ method: "GET", url, navigation: true });
  assert.equal(request(nav("https://example.com/"), SITES), "continue");
  assert.equal(request(nav("https://elsewhere.net/"), SITES), "abort");
  assert.equal(request({ method: "GET", url: "https://cdn.elsewhere.net/app.js", navigation: false }, SITES), "continue");
  assert.equal(request({ method: "POST", url: "https://example.com/cart", navigation: false }, SITES), "abort");
  assert.equal(request({ method: "POST", url: "https://example.com/cart", navigation: false }, SITES, true), "continue");
  assert.equal(request({ method: "POST", url: "https://tracker.elsewhere.net/b", navigation: false }, SITES, true), "abort");
  assert.equal(request({ method: "POST", url: "https://daemons.codemusic.ca/api/x", navigation: false }, []), "abort", "our own live site: not unless approved");
  assert.equal(request({ method: "POST", url: "https://daemons.codemusic.ca/api/x", navigation: false, page: "https://daemons.codemusic.ca/" }, [], true), "continue");
  assert.equal(request({ method: "POST", url: "http://127.0.0.1:8645/webhook", navigation: false }, []), "abort");
  assert.equal(request({ method: "POST", url: "http://127.0.0.1:4740/save", navigation: false, page: "http://127.0.0.1:4740/" }, [], false, TESTS), "continue");
  assert.equal(request({ method: "POST", url: "http://printer/scan", navigation: false }, [], true), "abort");
  assert.equal(request({ method: "GET", url: "data:image/png;base64,AA", navigation: false }, []), "continue");
  assert.equal(request({ method: "GET", url: "ftp://example.com/", navigation: true }, SITES), "abort");
  // an outside page may not reach our own machines, even to read: a GET webhook acts on the world
  const hook = { method: "GET", url: "http://127.0.0.1:8645/webhook", navigation: false };
  assert.equal(request({ ...hook, page: "https://example.com/" }, SITES), "abort", "a listed outside page's GET to our own machine");
  assert.equal(request({ ...hook, page: "http://roverbyteseer:3333/" }, SITES), "continue", "a page of ours reads from ours");
  assert.equal(request(hook, SITES), "abort", "no page named: not ours");
  assert.equal(request({ method: "GET", url: "http://100.64.0.7/x.png", navigation: false, page: "https://example.com/" }, SITES), "abort", "a tailnet address from outside");
  assert.equal(request({ method: "POST", url: "https://daemons.codemusic.ca/api/x", navigation: false, page: "https://example.com/" }, SITES, true), "abort", "an approved step's outside page may not post to ours");
  assert.equal(request({ ...nav("http://127.0.0.1:5678/webhook/x"), runner: true }, SITES), "continue", "the runner's goto to one of ours is a read (E-190 decides if GET webhooks ask)");
  assert.equal(request({ ...nav("http://127.0.0.1:5678/webhook/x"), runner: true, page: "https://example.com/" }, SITES), "continue", "a link the step follows from outside to ours");
  // a navigation the runner did not start: a frame, or a script setting location
  assert.equal(request({ ...nav("http://127.0.0.1:8645/webhook"), page: "https://example.com/" }, SITES), "abort", "a subframe's navigation from outside to ours");
  assert.equal(request({ ...nav("http://roverbyteseer:3333/issues"), page: "https://example.com/" }, SITES), "abort", "a script setting location from outside to ours");
  assert.equal(request({ ...nav("http://127.0.0.1:8645/webhook") }, SITES), "abort", "no page named and not the runner's: not ours");
  assert.equal(request({ ...nav("http://roverbyteseer:3333/issues"), page: "http://roverbyteseer:3333/" }, SITES), "continue", "a page of ours navigating within ours");
  assert.equal(hostOf("not a url"), null);
});

test("each level's own list, carried down, kept in its file", () => {
  const file = join(mkdtempSync(join(tmpdir(), "sites-")), "sites.json");
  const lists = new SiteLists(file);
  assert.deepEqual(lists.set("home", ["https://www.example.com", "example.com", "news.test.org"]), ["example.com", "news.test.org"]);
  lists.set("kitchen", ["recipes.test.org"]);
  assert.deepEqual(lists.of(["kitchen", "home"]), ["example.com", "news.test.org", "recipes.test.org"]);
  assert.deepEqual(lists.of(["home"]), ["example.com", "news.test.org"]);
  assert.throws(() => lists.set("home", ["fine.com", "not a site"]), /not a site/);
  assert.deepEqual(lists.ownOf("home"), ["example.com", "news.test.org"], "a refused list changes nothing");
  assert.throws(() => lists.set("home", "example.com"), /list/);
  assert.throws(() => lists.set("../x", []), /level/);
  assert.throws(() => lists.set("home", Array.from({ length: 101 }, (_, i) => `s${i}.com`)), /At most/);
  assert.deepEqual(new SiteLists(file).of(["kitchen", "home"]), lists.of(["kitchen", "home"]));
  lists.set("kitchen", []);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(file, "utf8"))), ["home"]);
});

test("this machine and the house's LAN by any spelling: guarded from a page not ours, never a site of ours", () => {
  const SITES = ["example.com"];
  const spellings = ["http://0.0.0.0:5678/webhook/x", "http://127.0.0.2:5678/webhook/x", "http://[::ffff:127.0.0.1]:5678/x",
    "http://10.0.0.143:8080/x", "http://192.168.1.10/x", "http://172.20.0.5/x", "http://169.254.169.254/x",
    "http://[fe80::1]/x", "http://[fd00::1]/x", "http://[::]/x"];
  for (const url of spellings) {
    assert.equal(request({ method: "GET", url, navigation: false, page: "https://example.com/" }, SITES), "abort", `${url} from outside`);
    assert.equal(request({ method: "GET", url, navigation: true, page: "https://example.com/" }, SITES), "abort", `${url} as a frame from outside`);
    assert.equal(request({ method: "GET", url, navigation: false, page: "http://roverbyteseer:3333/" }, SITES), "continue", `${url} from a page of ours`);
    assert.equal(request({ method: "GET", url, navigation: true, runner: true }, SITES), "abort", `${url}: not a site of ours, and not listed`);
  }
  assert.equal(request({ method: "GET", url: "http://2130706433:5678/x", navigation: false, page: "https://example.com/" }, SITES), "abort", "127.0.0.1 as a number, from outside");
  assert.ok(privateAddr("[::ffff:7f00:1]") && privateAddr("10.1.2.3") && !privateAddr("8.8.8.8") && !privateAddr("example.com"));
  assert.equal(request({ method: "GET", url: "https://cdn.example.org/a.png", navigation: false, page: "https://example.com/" }, SITES), "continue", "a public read from anywhere still runs");
});
