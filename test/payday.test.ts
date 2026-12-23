// T-782: payday -- a role's salary for a cycle's weeks, once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { CompanyLog } from "../src/company_log.ts";
import { Hr, HrSettings } from "../src/hr.ts";
import { payday } from "../src/payday.ts";
import { LANES } from "../src/redmine.ts";

test("each lane is paid its role's salary times the weeks, and a cycle only once", () => {
  const log = new CompanyLog(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
  const settings = new HrSettings(join(mkdtempSync(join(tmpdir(), "pay-")), "hr.json")), hr = new Hr({ log, settings, releases: () => [] });
  log.setRole("person:a", "game", "resolution-conductor");
  const staters = (l: string) => hr.view(true).people.find((p) => p.lane === l)!.private!.staters;
  assert.equal(payday(log, settings, [{ name: "R1C2F", weeks: 1 }]), LANES.length);
  assert.deepEqual([staters("game"), staters("art")], [65, 50]);
  settings.set({ dial: "salary", role: "engineer", to: 60 });
  assert.equal(payday(log, settings, [{ name: "R1C2F", weeks: 1 }, { name: "R2C1F", weeks: 2 }]), LANES.length, "the first was paid already");
  assert.deepEqual([staters("game"), staters("art")], [195, 170]);
  settings.set({ dial: "salary", role: "engineer", to: 0 });
  assert.equal(payday(log, settings, [{ name: "R2C2F", weeks: 2 }]), 1, "nothing is not pay");
});

test("the user's first paid cycle is R1C2F", async () => {
  const { PAID_FROM } = await import("../src/payday.ts");
  assert.equal(PAID_FROM, "R1C2F");
});
