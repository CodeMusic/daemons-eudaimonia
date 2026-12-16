// E-68: the review agent itself, run as its sandbox runs it (its folders, its variables) against a made-up model: the
// answer is streamed, its thinking left out, and a half answer or none leaves no review to be posted.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";

type Delta = { content?: string; reasoning_content?: string };
const part = (delta: Delta, finish_reason: string | null = null) => `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
const DONE = "data: [DONE]\n\n";

async function run(answer: (res: ServerResponse) => void) {
  const root = mkdtempSync(join(tmpdir(), "eudaimonia-agent-"));
  for (const d of ["input", "output", "clone"]) mkdirSync(join(root, d));
  writeFileSync(join(root, "input", "pr.json"), JSON.stringify({ repo: "daemons-eudaimonia", number: 1, title: "E-68: a try", body: "",
    head: "abc", base: "main", url: "u", lane: "playground", daemon: "ENSEMBLE", ticket: null, diff: "+++ b/a.ts\n+x" }));
  let asked: Record<string, unknown> = {};
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c)).on("end", () => { asked = JSON.parse(body); answer(res); });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const env = { PATH: process.env.PATH, REVIEW_MODEL: "m", REVIEW_MODEL_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1` };
  const code = await new Promise<number>((ok) => execFile(process.execPath, [join(import.meta.dirname, "..", "src", "review_agent.ts")],
    { cwd: join(root, "clone"), env }, (e) => ok(e ? Number(e.code) : 0)));
  server.closeAllConnections(); server.close();
  const out = join(root, "output", "review.json");
  return { code, asked, review: existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : null };
}

test("a streamed answer is put together, across broken chunks and letters, its thinking left out", async () => {
  const whole = Buffer.from(part({ reasoning_content: 'I think {"verdict": "NEEDS CHANGES"}' }) + part({ content: '{"verdict": "LOOKS RIGHT", ' }) +
    part({ content: '"summary": "Fine \u2014 caf\u00e9.", "findings": []}' }) + part({}, "stop") + DONE);
  const r = await run((res) => {
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    let i = 0;
    const next = () => { if (i >= whole.length) return res.end(); res.write(whole.subarray(i, i += 7)); setImmediate(next); };
    next();
  });
  assert.equal(r.code, 0);
  assert.equal(r.asked.stream, true);
  assert.deepEqual([r.review.verdict, r.review.summary], ["LOOKS RIGHT", "Fine \u2014 caf\u00e9."]);
});

test("out of room, cut off, only thinking, or an error on the way: no review is left", async () => {
  const good = part({ content: '{"verdict": "LOOKS RIGHT"' });
  for (const [why, words] of Object.entries({ "out of room": good + part({}, "length") + DONE, "cut off": good,
    "only thinking": part({ reasoning_content: "hm" }) + part({}, "stop") + DONE, "an error": good + 'data: {"error": {"message": "gone"}}\n\n' })) {
    const r = await run((res) => { res.writeHead(200, { "Content-Type": "text/event-stream" }); res.end(words); });
    assert.notEqual(r.code, 0, why);
    assert.equal(r.review, null, why);
  }
});
