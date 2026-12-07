// E-66, T-785: Linear, against a stand-in for it: connecting, whose keys, what is saved, and that SEND AGAIN makes only what is missing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Linear, sizes } from "../src/linear.ts";
import { addTickets, retroTicket, saveNumber, sendRetro } from "../src/play_linear.ts";
import { Room } from "../src/play.ts";

const T0 = Date.parse("2026-12-07T17:00:00Z");
function standIn() {
  const s = { made: [] as any[], updates: [] as any[], tokens: [] as any[], revoked: 0, files: [] as string[], now: T0, estimation: "fibonacci",
              fail: (_q: string, _v: any) => null as string | null };
  const issue = (id: string) => ({ id, identifier: id.toUpperCase(), title: `Title of ${id}`, url: `https://linear.app/x/issue/${id}`, team: { id: "team1" } });
  const reply = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
  const fetch = (async (url: any, o: any) => {
    const u = String(url);
    if (u.endsWith("/oauth/token")) { const f = Object.fromEntries(o.body); s.tokens.push(f); return reply({ access_token: `access-${s.tokens.length}`, refresh_token: `refresh-${s.tokens.length}`, expires_in: 86400 }); }
    if (u.endsWith("/oauth/revoke")) { s.revoked++; return reply({}); }
    if (u === "https://files.test/up") { s.files.push(String(o.body)); return reply({}); }
    const { query: q, variables: v } = JSON.parse(o.body), bad = s.fail(q, v);
    if (bad) return reply({ errors: [{ message: bad }] });
    if (q.includes("viewer")) return reply({ data: { viewer: { name: "Sam", organization: { name: "Acme" } } } });
    if (q.includes("issueUpdate")) { s.updates.push(v); return reply({ data: { issueUpdate: { success: true } } }); }
    if (q.includes("issueCreate")) { s.made.push(v.input); return reply({ data: { issueCreate: { success: true, issue: issue(v.input.id) } } }); }
    if (q.includes("fileUpload")) return reply({ data: { fileUpload: { success: true, uploadFile: { uploadUrl: "https://files.test/up", assetUrl: "https://files.test/asset", headers: [] } } } });
    if (q.includes("attachmentCreate")) return reply({ data: { attachmentCreate: { success: true } } });
    if (q.includes("issue(id")) {
      const known = /^abc-\d+$/i.test(v.id) || s.made.some((m) => m.id === v.id);
      return known ? reply({ data: { issue: issue(v.id) } }) : reply({ errors: [{ message: "Entity not found: Issue", extensions: { userPresentableMessage: "Could not find referenced Issue." } }] });
    }
    if (q.includes("searchIssues")) return reply({ data: { searchIssues: { nodes: [issue("abc-7")] } } });
    if (q.includes("team(id")) return reply({ data: { team: { id: "team1", key: "ABC", name: "Core", issueEstimationType: s.estimation, issueEstimationExtended: false, issueEstimationAllowZero: false,
      cycles: { nodes: [{ id: "now", number: 1, name: null, startsAt: "2026-12-01", endsAt: "2026-12-14" }, { id: "next", number: 2, name: null, startsAt: "2026-12-14", endsAt: "2026-12-28" }] } } } });
    throw new Error("the stand-in was asked: " + q);
  }) as typeof globalThis.fetch;
  return { s, fetch };
}
async function connected() {
  const { s, fetch } = standIn(), file = join(mkdtempSync(join(tmpdir(), "lin-")), "linear.json");
  const l = new Linear({ file, client: "cid", back: "https://site.test/play/linear", now: () => s.now, fetch });
  await l.finish("me", "code", new URL(l.begin("me")).searchParams.get("state"));
  return { s, l, file, fetch };
}
const nobody = new Set<string>();

test("connecting: begun and finished by one account, once, with nothing readable kept", async () => {
  const { s, l, file } = await connected();
  assert.equal(l.who("me"), "Sam, Acme");
  assert.match(s.tokens[0].code_verifier, /.{40}/);
  assert.ok(!readFileSync(file, "utf8").includes("access-"));
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(statSync(file + ".key").mode & 0o777, 0o600);
  const state = new URL(l.begin("me")).searchParams.get("state");
  await assert.rejects(l.finish("someone else", "c", state), /begun somewhere else/);
  await l.finish("me", "c", state);
  await assert.rejects(l.finish("me", "c", state), /begun somewhere else/);
  const late = new URL(l.begin("me")).searchParams.get("state");
  s.now += 11 * 60_000;
  await assert.rejects(l.finish("me", "c", late));
  await assert.rejects(l.teams("someone else"), /Connect Linear first/);
});

test("the keys renew themselves, once however many ask, and last a restart; forgetting gives them back", async () => {
  const { s, l, file, fetch } = await connected();
  s.now += 25 * 60 * 60_000;
  await Promise.all([l.ticket("me", "ABC-1"), l.ticket("me", "ABC-2")]);
  assert.deepEqual(s.tokens.map((t) => t.grant_type), ["authorization_code", "refresh_token"]);
  const again = new Linear({ file, client: "cid", back: "x", now: () => s.now, fetch });
  assert.equal((await again.ticket("me", "ABC-1"))!.key, "ABC-1");
  assert.equal(s.tokens.length, 2);
  await again.forget("me");
  assert.deepEqual([again.who("me"), s.revoked], [null, 1]);
});

test("finding: a number, a number in a team, words", async () => {
  const { l } = await connected();
  assert.equal((await l.find("me", "abc-12", null))[0].key, "ABC-12");
  assert.equal((await l.find("me", "12", { id: "team1", key: "ABC" }))[0].key, "ABC-12");
  assert.equal((await l.find("me", "xyz-9", null)).length, 0);
  assert.equal((await l.find("me", "slow", null))[0].key, "ABC-7");
});

test("a team's scale", () => {
  assert.deepEqual(sizes("fibonacci", true, true), [0, 1, 2, 3, 5, 8, 13, 21]);
  assert.equal(sizes("notUsed", false, false), null);
});

test("GamePlan: an accepted number is saved with the team's next cycle; one it does not take is asked for", async () => {
  const { s, l } = await connected(), r = Room.make("gameplan", "me", {}, T0), host = r.join("Sam", "", T0).id, p = r.kept.plan!;
  await addTickets(l, r, ["ABC-1", "ABC-1", "nope-9"]);
  assert.deepEqual(p.items.map((i) => i.title), ["ABC-1 Title of ABC-1"]);
  const accept = async (n: string) => { const it = p.items[0]; r.act(host, { do: "turn", id: it.id }, nobody, T0); r.act(host, { do: "vote", card: "5" }, nobody, T0); r.act(host, { do: "show" }, nobody, T0);
    r.act(host, { do: "accept", number: n }, nobody, T0); await saveNumber(l, r, it, () => {}); return it.saved!; };
  assert.equal((await accept("5")).state, "saved");
  assert.deepEqual(s.updates[0], { id: "ABC-1", input: { estimate: 5, cycleId: "next" } });
  for (const n of ["½", "20"]) assert.equal((await accept(n)).state, "ask");
  assert.equal(s.updates.length, 1);
  await saveNumber(l, r, p.items[0], () => {}, "8");
  assert.equal(s.updates[1].input.estimate, 8);
  s.fail = (q) => q.includes("issueUpdate") ? "You need the write scope" : null;
  const bad = await accept("3");
  assert.deepEqual([bad.state, bad.why], ["failed", "Linear said: You need the write scope"]);
  await accept("20");
  await saveNumber(l, r, p.items[0], () => {}, "8");
  assert.equal(p.items[0].saved!.state, "failed");
  s.fail = () => null;
  await saveNumber(l, r, p.items[0], () => {});   // RETRY: with the number that was chosen
  assert.equal(s.updates.at(-1).input.estimate, 8);
  assert.ok(!JSON.stringify(r.kept).includes("saving\":"));   // a promise is never in the room's file
});

test("GamePlan: two numbers one after the other end with the second", async () => {
  const { s, l } = await connected(), r = Room.make("gameplan", "me", {}, T0); r.join("Sam", "", T0);
  await addTickets(l, r, ["ABC-1"]);
  const it = r.kept.plan!.items[0];
  it.number = "3"; const a = saveNumber(l, r, it, () => {});
  it.number = "8"; await Promise.all([a, saveNumber(l, r, it, () => {})]);
  assert.equal(s.updates.at(-1).input.estimate, 8);
  assert.equal(it.saved!.state, "saved");
});

function retro(names = false) {
  const r = Room.make("both", "me", { names }, T0), host = r.join("Sam", "", T0).id, ana = r.join("Ana", "", T0).id, act = (who: string, a: any) => r.act(who, a, nobody, T0);
  act(ana, { do: "write", column: "start", text: "Pair *more*" });
  act(host, { do: "action", text: "Shorter demos", owner: "Cy" });
  act(host, { do: "action", text: "Pair on reviews" });
  return { r, host, act };
}
const CHOSE = { team: "team1", project: "p1", tracking: "abc-100", revolution: 1, cycle: 2 };

test("a retro: nothing before it ends; then its ticket, its file and each action item, once", async () => {
  const { s, l } = await connected(), { r, host, act } = retro();
  assert.throws(() => retroTicket(r, CHOSE), /End it first/);
  act(host, { do: "end" });
  const plan = retroTicket(r, CHOSE);
  assert.equal(plan.title, "🕹️🪉 R1C2 Forward/Horizon -- Dec 7");
  assert.match(plan.summary, /Pair \\\*more\\\*/);
  assert.ok(!plan.summary.includes("Ana"));   // who wrote it was hidden
  assert.equal(s.made.length, 0);
  let n = 0;
  s.fail = (q) => (q.includes("issueCreate") && ++n === 2) || q.includes("fileUpload") ? "busy" : null;
  const first = await sendRetro(l, r, CHOSE);
  assert.equal(first.failed.length, 2);
  s.fail = () => null;
  const second = await sendRetro(l, r, CHOSE);
  assert.deepEqual([second.failed, second.actions.length, second.file], [[], 2, true]);
  assert.deepEqual(s.made.map((m) => m.title).sort(), ["Pair on reviews", "Shorter demos", plan.title].sort());
  assert.equal(s.made[0].parentId, "ABC-100");
  for (const m of s.made.slice(1)) assert.deepEqual([m.parentId, m.projectId], [s.made[0].id, "p1"]);
  assert.match(s.files[0], /Action items/);
  assert.deepEqual(l.remembered("me"), { team: "team1", project: "p1", tracking: "ABC-100", revolution: 1, cycle: 2 });
});

test("a retro: made in Linear but the answer lost, it is not made twice", async () => {
  const { s, l } = await connected(), { r, host, act } = retro();
  act(host, { do: "end" });
  const real = l.create.bind(l);
  let lost = true;
  l.create = async (a, i) => { const t = await real(a, i); if (lost) { lost = false; throw new Error("the line dropped"); } return t; };
  await assert.rejects(sendRetro(l, r, CHOSE));
  await sendRetro(l, r, CHOSE);
  assert.equal(s.made.length, 3);
  await assert.rejects(sendRetro(l, r, { ...CHOSE, tracking: "xyz-1" }), /no ticket XYZ-1/);
});
