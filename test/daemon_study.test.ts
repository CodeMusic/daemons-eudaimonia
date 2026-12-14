// THE DAEMONS LEARN (the daemon apps plan, stage 5.3): who is drawn to study, the exam asked of a thinker and read back,
// and a daemon's course from enrolling to its certificate: a floor a day, the real exam marked by code, a fail that waits a
// day, and nothing of it touching MANIFOLD's ladder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { px, type Db } from "../src/praxis.ts";
import { School, readHouse } from "../src/school.ts";
import { DaemonStudy, drawnToStudy, examAsk, readExam } from "../src/daemon_study.ts";

const house = readHouse(join(import.meta.dirname, "../school/house.json"));
const truth = new Map<string, number>(house.paper.flatMap((s, i) => s.questions.map((q): [string, number] => [`${i + 1}.${q.q}`, q.answer])));
const L = "ABCD";

test("drawn to study: open, and not restless", () => {
  const n = { O: 3, C: 0, E: 0, A: 0, N: 0 };
  assert.ok(drawnToStudy({ nature: n, restless: 2 }));
  assert.ok(!drawnToStudy({ nature: { ...n, O: 2 }, restless: 0 }));
  assert.ok(!drawnToStudy({ nature: n, restless: 3 }));
});

test("the exam is one ask, read back line by line; a question left out is unanswered", () => {
  const qs = [{ id: "1.1", title: "", text: "Which?", choices: ["a", "b", "c", "d"] }, { id: "1.2", title: "", text: "And?", choices: ["a", "b", "c", "d"] },
              { id: "2.1", title: "", text: "Last?", choices: ["a", "b", "c", "d"] }];
  const ask = examAsk(qs);
  assert.match(ask.about, /1\. Which\?\n {3}A\) a/);
  assert.match(ask.about, /3\. Last\?/);
  assert.deepEqual(readExam("Sure.\n1: B\n2) (d)\n2: A\nnonsense", qs), { "1.1": 1, "1.2": 3 });
});

test("a daemon enrols, reads a floor a day, sits the exam, fails, waits a day, passes and is certified", async () => {
  let clock = Date.parse("2026-12-14T09:00:00Z");
  const now = () => clock;
  const db = new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });
  const school = new School(db, house, { now, random: (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })() });
  const study = new DaemonStudy(school, now);
  let right = 0, ids: string[] = [];   // how many the thinker gets right, this sitting; the sitting's question ids
  const sit = school.sit.bind(school);
  school.sit = (l) => { const p = sit(l); ids = p.questions.map((q) => q.id); return p; };
  const answer = async (_how: string, about: string) => {
    assert.equal((about.match(/^\d+\. /gm) ?? []).length, ids.length);
    return ids.map((id, i) => `${i + 1}: ${L[i < right ? truth.get(id)! : (truth.get(id)! + 1) % 4]}`).join("\n");
  };

  const first = await study.step("packet", answer);
  assert.equal(first?.did, "enrolled in the house course");
  assert.ok(first?.news);
  for (let f = 1; f <= house.floors.length; f++) {
    const s = await study.step("packet", answer);
    assert.equal(s?.did, `read floor ${house.floors[f - 1].floor}`);
    assert.equal(await study.step("packet", answer), null, "one floor a day");
    clock += 86_400_000;
  }
  right = 10;
  const failed = await study.step("packet", answer);
  assert.match(failed!.did, /^sat the exam: \d+/);
  assert.match(failed!.news!, /again tomorrow/);
  assert.equal(await study.step("packet", answer), null, "a retake waits a day");
  clock += 86_400_001;
  right = 1000;
  const passed = await study.step("packet", answer);
  assert.match(passed!.did, /^passed the exam with 100/);
  assert.equal(school.view({ who: "daemon:packet" }).certificates.length, 1);
  assert.equal(await study.step("packet", answer), null, "certified: nothing more");
});
