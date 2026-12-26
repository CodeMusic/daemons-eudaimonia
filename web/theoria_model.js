// E-171: a show with no drawing in it: where it stands, what a press does, what a choice changes. Every function gives back a
// new state and changes nothing it was given. theoria.js draws whatever `on` says is on the stage.
//
//   scene    which scene, as a number; past the last one, `done` is true
//   on       { set, state }: what is on the stage
//   queue    the beats still to play before the next move, or the scene's end
//   now      the beat being played: { line }, { show, hold, sound }, or null
//   move     the move that is open, waiting for a press; else null
//   back     while a wrong press plays out: what to go back to
//   by       who made each move: "you" or "farm"

const TRIES = 2;   // this many wrong ones, and the right spot is lit

/** every move in some beats, the ones inside another's outcome too */
const movesIn = (beats) => beats.flatMap((b) => (b.move ? [b, ...Object.values(b.spots).flatMap((s) => movesIn(s.then ?? []))] : []));
const rightOf = (move) => Object.values(move.spots).filter((s) => s.right);

/** A scene as it opens. What you did anywhere stays yours, with what you chose; a move before this scene that nobody made is the farm's. */
function open(ep, n, by = {}, choices = {}) {
  const who = {}, chosen = {};
  ep.scenes.forEach((scene, at) => {
    for (const m of movesIn(scene.beats)) {
      const mine = by[m.move] === "you";
      if (!mine && at >= n && by[m.move] !== "farm") continue;
      who[m.move] = mine ? "you" : "farm";
      const right = rightOf(m).map((x) => x.choice).filter(Boolean);
      if (right.length) Object.assign(chosen, (mine && right.find((c) => Object.entries(c).every(([k, v]) => choices[k] === v))) || right[0]);
    }
  });
  const s = ep.scenes[n];
  return { scene: n, on: s ? { set: s.set, state: s.state } : null, queue: s ? s.beats : [], now: null, move: null, back: null, tries: 0, lit: false,
           by: who, choices: chosen, done: !s };
}

const plain = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
/** The show from its start, or from the scene a browser kept (keep), whatever has become of the episode since. */
export function begin(ep, kept = null) {
  const k = plain(kept), n = ep.scenes.findIndex((s) => s.id === k.scene);
  return open(ep, Math.max(0, n), plain(k.by), plain(k.choices));
}
/** What a browser keeps of it: enough to open the same scene again. */
export const keep = (ep, s) => ({ scene: ep?.scenes[s.scene]?.id ?? null, by: s.by, choices: s.choices, done: s.done });

/** To the start of another scene; past the last is the end. Its moves are open again, and one made before stands until it is made again. */
export const goTo = (ep, s, n) => open(ep, Math.min(Math.max(0, n), ep.scenes.length), s.by, s.choices);

function patched(state, path, value) {
  const [k, ...rest] = path;
  return { ...state, [k]: rest.length ? patched(state?.[k] ?? {}, rest, value) : value };
}

const holds = (asked, are) => Object.entries(asked ?? {}).every(([k, v]) => are[k] === v);

/** One beat on; at an open move, and at the end, it stays where it is. A beat may ask what was chosen (`when`) and who made a move (`by`):
 *  if either is not so, its `else` plays instead. */
export function step(ep, s) {
  if (s.done || s.move) return s;
  const [b, ...queue] = s.queue;
  if (!b) return s.back ? { ...s, ...s.back, now: null, back: null, lit: s.tries >= TRIES } : open(ep, s.scene + 1, s.by, s.choices);
  if (!holds(b.when, s.choices) || !holds(b.by, s.by)) return step(ep, { ...s, queue: [...(b.else ?? []), ...queue] });
  if (b.say) return { ...s, now: { line: b.say[0] }, queue: b.say.length > 1 ? [{ say: b.say.slice(1) }, ...queue] : queue };
  if (b.move) return { ...s, now: null, move: b, queue, tries: 0, lit: false };
  if (b.set) return { ...s, now: b, queue, on: { set: b.set, state: b.state } };
  return { ...s, now: b, queue, on: !b.show ? s.on : { ...s.on, state: Object.entries(b.show).reduce((at, [p, v]) => patched(at, p.split("."), v), s.on.state) } };
}

/** A press on the stage. Only a spot of the move that is open does anything. */
export function press(ep, s, id) {
  const spot = s.move && Object.hasOwn(s.move.spots, id) ? s.move.spots[id] : null;
  if (!spot) return s;
  const then = spot.then ?? [];
  if (!spot.right) return { ...s, move: null, now: null, tries: s.tries + 1, lit: false, back: { on: s.on, move: s.move, queue: s.queue }, queue: then };
  return { ...s, move: null, now: null, tries: 0, lit: false, queue: [...then, ...s.queue], by: { ...s.by, [s.move.move]: "you" }, choices: { ...s.choices, ...spot.choice } };
}

export const showMe = (s) => (s.move ? { ...s, lit: true } : s);
/** how far to scroll so that `r` stands in the middle of what is free, from `top` to `bottom`; 0 when all of it can be seen */
export const reach = (r, top, bottom) => (r.top >= top && r.bottom <= bottom ? 0 : (r.top + r.bottom) / 2 - (top + bottom) / 2);

/** the spots of the open move that are right, for lighting them */
export const rightSpots = (s) => (s.move ? Object.entries(s.move.spots).filter(([, x]) => x.right).map(([id]) => id) : []);

/** What was done, a line each, and by whom. */
export const ending = (ep, s) => ep.end.map((e) => (s.by[e.move] === "you" ? e.you : e.farm));

/** How long a beat is held when nobody is speaking aloud, in milliseconds. */
export function pace(beat) {
  if (!beat) return 0;
  if (beat.line) return Math.max(1500, 900 + 330 * beat.line.text.trim().split(/\s+/).length);
  return beat.hold ?? 1100;
}
