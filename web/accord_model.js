// THE ACCORD's score (E-168): a chord as notes in time, in seconds. No page, no clock and no sound, so it can be tested. accord.js plays it.
const STEP = .22, LONG = 2.6, TURN = 2.2, HOME = 5;

const heard = (notes) => notes.filter((n) => n.state !== "silent");
const one = (n, at, end) => ({ field: n.field, midi: n.midi, lean: !!n.lean, at, long: end - at });
/** what a guest hears of any will they can read: always the same, so it tells them nothing of the Fields */
export const PLAIN = [60, 64, 67].map((midi) => ({ field: "", midi, lean: false, state: "agrees" }));

/** one note after another from the lowest, then all together */
export function score(notes, end = LONG) {
  const its = heard(notes), step = Math.min(STEP, end / 2 / its.length);   // many Fields come in quicker, so the last is still heard
  return its.map((n, i) => one(n, i * step, end));
}
/** a chord as it was, moving to what it is now; nothing when it sounds the same */
export function home(before, after) {
  if (!before || !after) return [];
  const as = (notes) => heard(notes).map((n) => `${n.field}:${n.midi}`).join();
  return as(before) === as(after) ? [] : [...score(before, TURN), ...heard(after).map((n) => one(n, TURN, HOME))];
}
