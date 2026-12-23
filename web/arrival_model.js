// E-160: where everything is, at any moment, as the notes of THE MANIFOLD write guest and guest on the sign-in.
// Pure: no page and no clock, so it can be tested and drawn at any moment. arrival.js draws it. Design:
// docs/superpowers/specs/2026-12-22-eudaimonia-praxis-design.md.

/** the notes C to B: a white key's colour, a black key's two neighbours (DAEMONS tools/gensongs.py NOTE_COLOURS) */
const PURE = { 0: "#B8443E", 2: "#C9702E", 4: "#CFAE34", 5: "#3F9A55", 7: "#3474B0", 9: "#4D4BAE", 11: "#8A4CAE" };
export const COLOURS = Array.from({ length: 12 }, (_, n) => (PURE[n] ? [PURE[n]] : [PURE[n - 1], PURE[n + 1]]));
export const GREEN = "#52F77B";

/** the opening of the story's tune, a note a letter: C E G A G */
export const OPENING = [0, 4, 7, 9, 7];

const LETTERS = {
  g: ["", ".###.", "#...#", "#...#", "#...#", ".####", "....#", ".###."],
  u: ["", "#...#", "#...#", "#...#", "#...#", ".####", "", ""],
  e: ["", ".###.", "#...#", "#####", "#....", ".###.", "", ""],
  s: ["", ".####", "#....", ".###.", "....#", "####.", "", ""],
  t: [".#...", "####.", ".#...", ".#...", ".#..#", "..##.", "", ""],
  "*": ["", "..#..", "#.#.#", ".###.", "#.#.#", "..#..", "", ""],
};
const ROWS = 8, ADVANCE = 6.4;   // rows in a letter, and columns from one letter to the next
export const WIDE = 1.25;         // a cell's width to its height

/** a word as cells, each to hold one 1 or 0 */
export function cells(word) {
  return [...word].flatMap((ch, letter) => {
    if (!LETTERS[ch]) throw new Error(`No letter ${ch}.`);
    return LETTERS[ch].flatMap((row, r) => [...row].flatMap((on, c) => (on === "#" ? [{ letter, row: r, col: c }] : [])));
  });
}
/** how big a cell is in this box */
export const cellOf = (box) => Math.min((box.bottom - box.top + 4) / ROWS, (box.right - box.left - 24) / (5 * ADVANCE * WIDE));
/** a word's cells, placed inside a box */
export function layout(word, box) {
  const s = cellOf(box), top = (box.top + box.bottom - s * ROWS) / 2;
  return cells(word).map((c) => ({ ...c, x: box.left + 12 + (c.letter * ADVANCE + c.col + .5) * s * WIDE, y: top + (c.row + .5) * s }));
}
/** the middle of a letter */
export function middle(letter, box) {
  const s = cellOf(box);
  return { x: box.left + 12 + (letter * ADVANCE + 2.5) * s * WIDE, y: (box.top + box.bottom) / 2 };
}

const clamp = (v) => Math.max(0, Math.min(1, v)), over = (ms, from, long) => clamp((ms - from) / long);
export const ease = (p) => (p < .5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2);

// the moments, in ms
const FLY = 1500, STEP = 140, SPREAD = 480, ARCH = 3300, ARCH_LONG = 1500, ARCH_STEP = 95, NOTES = 12;
export const FLICKER = 7200, STARS = 7850, FADE = 9400, END = 10400;

const lands = (letter) => letter * STEP + FLY;                                              // a note reaches the name's letter
const archLands = (letter) => ARCH + Math.ceil((letter * NOTES) / 5) * ARCH_STEP + ARCH_LONG;   // and the password's
/** how much of a letter is written: 0 to 1 */
export const nameWritten = (letter, ms) => over(ms, lands(letter), SPREAD);
export const passWritten = (letter, ms) => over(ms, archLands(letter), SPREAD);

/** the whole of it at a moment: how much of each word is written, what the password shows, and how clear it all is */
export function moment(ms) {
  const word = ms < FLICKER ? "guest" : ms >= STARS ? "*****" : Math.floor((ms - FLICKER) / 75) % 2 ? "guest" : "*****";
  return { name: nameWritten(4, ms), pass: passWritten(4, ms), word, alpha: 1 - over(ms, FADE, END - FADE) };
}

/** the five that come in from the left and write the name */
export function arrivals(ms, box) {
  return OPENING.map((note, letter) => {
    const p = over(ms, letter * STEP, FLY), e = ease(p), to = middle(letter, box);
    const height = 40 + note * 9;   // a higher note flies higher
    return { note, p, x: -40 + (to.x + 40) * e, y: to.y - height * Math.sin(Math.PI * e) - 10 * Math.sin(p * 14) * (1 - p), alpha: Math.min(1, p * 5) * (1 - nameWritten(letter, ms)) };
  }).filter((n) => n.p > 0 && n.alpha > 0);
}

/** the arch, 0 to 1: from the name's right end, counterclockwise over the top, and down its left side to the password */
export function arch(box, to, p, width) {
  const q = 1 - p, side = 90, high = box.top - 150;
  const from = { x: Math.min(box.right - 10, width - 12), y: (box.top + box.bottom) / 2 };
  const one = { x: Math.min(from.x + side, width + 20), y: high }, two = { x: Math.max(to.x - side * 1.6, -20), y: high };
  const at = (k) => q ** 3 * from[k] + 3 * q * q * p * one[k] + 3 * q * p * p * two[k] + p ** 3 * to[k];
  return { x: Math.max(8, Math.min(width - 8, at("x"))), y: at("y") };
}
/** the twelve that leave the name and write the password */
export function returning(ms, name, pass, width) {
  return Array.from({ length: NOTES }, (_, note) => {
    const letter = Math.floor((note * 5) / NOTES), p = over(ms, ARCH + note * ARCH_STEP, ARCH_LONG);
    return { note, p, ...arch(name, middle(letter, pass), ease(p), width), alpha: Math.min(1, p * 6) * (1 - over(ms, ARCH + note * ARCH_STEP + ARCH_LONG, 260)) };
  }).filter((n) => n.p > 0 && n.alpha > 0);
}
