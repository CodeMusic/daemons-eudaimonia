// The pages' own helper: every change is sent as JSON, even one with nothing to say, or the site answers 415 (SIGN OUT did)
import { test } from "node:test";
import assert from "node:assert/strict";

test("a POST with no body still says it is JSON; a GET sends none", async () => {
  const sent: RequestInit[] = [], was = globalThis.fetch;
  globalThis.fetch = (async (_p: string, o: RequestInit) => { sent.push(o); return new Response("{}"); }) as typeof fetch;
  try {
    const ui = "../web/ui.js", { api } = await import(ui);
    await api("POST", "/api/signout"); await api("GET", "/api/me");
  } finally { globalThis.fetch = was; }
  assert.deepEqual([sent[0].headers, sent[0].body], [{ "Content-Type": "application/json" }, "{}"]);
  assert.equal(sent[1].body, undefined);
});
