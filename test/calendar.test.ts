// CALENDAR (d-Suite stage 4.4): a view of what the site keeps -- the FRM's cycles as tools/tickets.py counts them,
// paydays, AWAY and SICK without why, ceremonies, LATENT -- and a person's own events; a daemon writes on none.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { Docs } from "../src/docs.ts";
import { calendar, cycles, OwnEvents } from "../src/calendar.ts";

test("the cycles, as DAEMONS' tools/tickets.py counts them", () => {
  assert.deepEqual(cycles("2026-11-30", "2027-01-31").map((c) => [c.name, c.start, c.end]), [
    ["R1C1F", "2026-11-30", "2026-12-06"], ["R1C2F", "2026-12-07", "2026-12-13"], ["R1C3H", "2026-12-14", "2026-12-20"],
    ["R2C1F", "2026-12-21", "2027-01-03"], ["R2C2F", "2027-01-04", "2027-01-17"], ["R2C3H", "2027-01-18", "2027-01-31"]]);
  assert.deepEqual(cycles("2027-06-01", "2027-06-01").map((c) => c.name), ["R5C2F"]);   // as frm_cycle_on(2027-06-01) says
});

test("LATENT: uncalled after the Revolution that ends in March or September; a call makes the next cycle one", () => {
  const lat = (calls: { at: string }[] = []) => cycles("2026-11-30", "2028-06-01", calls).filter((c) => c.name.endsWith("L")).map((c) => [c.name, c.start, c.end, !!c.planned]);
  assert.deepEqual(lat(), [["R3L", "2027-03-15", "2027-03-28", true], ["R7L", "2027-09-13", "2027-09-26", true], ["R11L", "2028-03-13", "2028-03-26", true]]);
  assert.deepEqual(lat([{ at: "2026-12-22T10:00:00Z" }, { at: "2027-04-01T10:00:00Z" }]),   // as test_frm.py: each call spends a planned month
    [["R2L", "2027-01-04", "2027-01-17", false], ["R4L", "2027-04-12", "2027-04-25", false], ["R11L", "2028-03-13", "2028-03-26", true]]);
  const ev = calendar({ from: "2027-03-15", to: "2027-03-28" });
  assert.deepEqual(ev.filter((e) => e.kind === "latent").map((e) => e.title), ["R3L begins: The LATENT cycle after Revolution 3 (planned)"]);
});

test("one week: working days, a ceremony, someone away, someone sick (never why), a payday, a cycle, my event", () => {
  const ev = calendar({ from: "2026-12-14", to: "2026-12-20", hours: { days: [false, true, true, true, true, true, false], start: 9, end: 17 },
    ceremonies: [{ kind: "syncups", one: "SyncUp", rows: [{ when: "2026-12-15T09:00:00", long: "R1C3H", covers: "", field: "WORLDS", href: "#syncup=x" }] }],
    away: [{ lane: "art", from: "2026-12-10", to: "2026-12-15", where: "the coast", state: "approved" }, { lane: "hub", from: "2026-12-16", to: "2026-12-16", state: "declined" }],
    sick: [{ lane: "audio", day: "2026-12-17" }], latent: [],
    mine: [{ day: "2026-12-18", time: "14:00", kind: "mine", title: "Dentist" }] });
  const kinds = (k: string) => ev.filter((e) => e.kind === k);
  assert.equal(kinds("work").length, 5);
  assert.deepEqual(kinds("ceremony").map((e) => [e.day, e.time, e.title, e.href]), [["2026-12-15", "09:00", "SyncUp · WORLDS · R1C3H", "/dashboard#syncup=x"]]);
  assert.deepEqual(kinds("away").map((e) => [e.day, e.title]), [["2026-12-14", "art AWAY, in the coast"], ["2026-12-15", "art AWAY, in the coast"]]);
  assert.deepEqual(kinds("sick").map((e) => e.title), ["audio SICK"]);
  assert.deepEqual(kinds("cycle").map((e) => e.day), ["2026-12-14"]);
  assert.deepEqual(kinds("payday").map((e) => e.day), ["2026-12-20"]);
  assert.deepEqual(kinds("latent"), []);
  assert.deepEqual(kinds("mine").map((e) => e.title), ["Dentist"]);
  assert.ok(ev.every((e, i) => i === 0 || ev[i - 1].day <= e.day), "in order");
  assert.ok(!JSON.stringify(ev).includes("why"));
});

test("my own events: a person's, kept to them unless shared; a daemon writes on nobody's", () => {
  const docs = new Docs(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
  const e = new OwnEvents(docs), rowan = { actor: "person:rowan", admin: false, fields: [], bands: [], employers: [] }, sam = { ...rowan, actor: "person:sam" };
  const id = e.add(rowan, { title: "Dentist", day: "2026-12-18", time: "14:00" });
  assert.match(id, /^EVENT-\d+$/);
  assert.deepEqual(e.list(rowan, "2026-12-14", "2026-12-20").map((x) => x.title), ["Dentist"]);
  assert.deepEqual(e.list(sam, "2026-12-14", "2026-12-20"), []);
  e.add(rowan, { title: "Party", day: "2026-12-19", share: { everyone: true } });
  assert.deepEqual(e.list(sam, "2026-12-14", "2026-12-20").map((x) => x.title), ["Party"]);
  assert.throws(() => e.add({ ...rowan, actor: "agent:game" }, { title: "x", day: "2026-12-18" }), /nobody's calendar/);
  assert.throws(() => e.add(rowan, { title: "x", day: "tomorrow" }), /its day/);
  assert.throws(() => e.remove(sam, id), /No such event/);
  e.remove(rowan, id);
  assert.deepEqual(e.list(rowan, "2026-12-14", "2026-12-20").map((x) => x.title), ["Party"]);
});
