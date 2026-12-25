// THE ACCORD's score (E-168): a chord as notes in time, in seconds. No page, no clock and no sound, so it can be tested. accord.js plays it.
// `full`: how far the note has grown, 0 (a soft hum) to 4 (full, and rings on). Every number here is a choice of ear.
const STEP = .22, LONG = 2.6, HIGH = 2, RING = 3.8, TURN = 2.2, HOME = 5, EACH = 1.5, ROLL = .12;

const heard = (notes) => notes.filter((n) => n.state !== "silent");
const one = (n, at, end) => ({ field: n.field, midi: n.midi, lean: !!n.lean, full: n.stage ?? 0, at, long: end - at });
/** the C above the highest, for a seed all finished */
const high = (notes, at, end) => ({ field: "", midi: 12 * (Math.floor(Math.max(...notes.map((n) => n.midi)) / 12) + 1), lean: false, full: 4, at, long: end - at });

/** one note after another from the lowest, then all together; when the whole flowers, one more above them */
export function score(notes, flowers = false) {
  const its = heard(notes), step = Math.min(STEP, LONG / 2 / its.length), end = flowers ? RING : LONG;   // many Fields come in quicker, so the last is still heard
  return its.length ? [...its.map((n, i) => one(n, i * step, end)), ...(flowers ? [high(its, HIGH, end)] : [])] : [];
}
/** what a guest hears of any will they can read: only how far the whole seed has grown, which they are told, so it says nothing of the Fields */
export const plain = (stage) => score([60, 64, 67].map((midi) => ({ field: "", midi, lean: false, state: "agrees", stage: stage ?? 0 })), stage === 4);
/** a chord as it was, moving to what it is now; nothing when it sounds the same. A Field that only doubted is heard once at its own note before it is silent */
export function home(before, after, flowers = false) {
  if (!before || !after) return [];
  const as = (notes) => heard(notes).map((n) => `${n.field}:${n.midi}`).join(), leaned = new Set(before.filter((n) => n.lean).map((n) => n.field));
  if (as(before) === as(after)) return [];
  const now = after.filter((n) => n.state !== "silent" || leaned.has(n.field)), end = flowers ? HOME + .6 : HOME;
  return [...score(before).map((n) => ({ ...n, long: TURN - n.at })), ...now.map((n) => one(n, TURN, end)), ...(flowers ? [high(now, TURN + 1.2, end)] : [])];
}
/** the wills planted in the last twelve months as a tune, the oldest first. A silent one keeps its place (midi null). Two, or it is no tune */
export function year(meetings, now = new Date()) {
  const from = new Date(now); from.setFullYear(from.getFullYear() - 1);
  const its = meetings.filter((m) => m.planted && new Date(m.planted) > from).sort((a, b) => a.planted.localeCompare(b.planted));
  if (its.length < 2 || !its.some((m) => heard(m.accord.notes).length)) return [];
  return its.flatMap((m, k) => {
    const notes = heard(m.accord.notes), at = k * EACH, step = Math.min(ROLL, EACH / 3 / notes.length);
    return notes.length ? notes.map((n, i) => ({ id: m.id, ...one(n, at + i * step, at + EACH) })) : [{ id: m.id, field: "", midi: null, lean: false, full: 0, at, long: EACH }];
  });
}
