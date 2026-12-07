// T-650 (DAEMONS FRM/README.md, "A ticket's way"): the new statuses as a lane's page groups them, beside the old ones
// while tickets move.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { STATUSES, byQueue, isQueued, isWorking, waitsOnUser } from "../src/redmine.ts";

test("T-650: Code Review is work in hand, the backlogs are queued nearest first, Awaiting Feedback waits on the user", () => {
  assert.ok(isWorking("In progress") && isWorking("Code Review"));
  assert.ok(!isWorking("Ready for Development") && !isWorking("Awaiting Feedback"));
  for (const s of ["Backlog", "Revolution Backlog", "Cycle Backlog", "Ready for Development", "Ready"]) assert.ok(isQueued(s), s);
  assert.ok(!isQueued("Awaiting Feedback") && !isQueued("Blocked") && !isQueued("Deferred"));
  const order = ["Backlog", "Revolution Backlog", "Ready", "Cycle Backlog", "Ready for Development"].map((status) => ({ status }))
    .sort(byQueue).map((t) => t.status);
  assert.deepEqual(order, ["Ready for Development", "Cycle Backlog", "Ready", "Revolution Backlog", "Backlog"]);
  assert.ok(waitsOnUser("Awaiting Feedback", null) && waitsOnUser("Needs decision", null));
  assert.ok(waitsOnUser("Blocked", "the user's pick") && !waitsOnUser("Blocked", "C-12") && !waitsOnUser("Backlog", null));
});

// T-757: DAEMONS's FRM/statuses.json is the one list; this repository carries a copy, since it is cloned alone.
const THEIRS = join(process.env.DAEMONS_ROOT ?? fileURLToPath(new URL("../../DAEMONS", import.meta.url)), "FRM", "statuses.json");
test("T-757: the copy of DAEMONS's list of statuses is the same", { skip: !existsSync(THEIRS) && "no DAEMONS beside this" }, () => {
  assert.deepEqual(STATUSES, JSON.parse(readFileSync(THEIRS, "utf8")).statuses);
});
