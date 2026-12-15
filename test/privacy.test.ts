// PRIVACY (the daemon apps 8.2; App Review 5.1.1(i)): the page every app links to, for anyone, with the site's own contact
// filled in (never written in the repository) and nothing a contact could inject.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { makeServer } from "../src/server.ts";

async function page(contact: string | null) {
  const dir = mkdtempSync(join(tmpdir(), "eudaimonia-privacy-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const server = makeServer({ accounts: new Accounts(join(dir, "accounts.json"), 1 << 10), avatars: new Avatars(join(dir, "cards.json"), dir),
                              web: join(import.meta.dirname, "..", "web"), log: () => {}, contact });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  try {
    const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/privacy`);
    return { status: r.status, type: r.headers.get("content-type"), text: await r.text() };
  } finally { server.closeAllConnections(); server.close(); }
}

test("anyone reads PRIVACY, with the site's contact as a mail link", async () => {
  const r = await page("help@example.org");
  assert.equal(r.status, 200);
  assert.match(r.type ?? "", /text\/html/);
  assert.match(r.text, /DELETE MY ACCOUNT/);
  assert.match(r.text, /psychology, not neuroscience/);
  assert.match(r.text, /<a href="mailto:help@example.org">help@example.org<\/a>/);
  assert.doesNotMatch(r.text, /\{\{CONTACT\}\}/);
});

test("with no contact it points to REPORT; a contact that is not an address is shown as plain words", async () => {
  assert.match((await page(null)).text, /Contact<\/h2>\s*<p>[^<]*REPORT in DAEBOOK/);
  const odd = await page('<script>alert(1)</script> the house');
  assert.doesNotMatch(odd.text, /<script>alert/);
});
