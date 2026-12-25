// THE ACCORD (E-168): plays a chord (accord_model.js) with the browser's own sound, and draws the row that says what is heard.
// Nothing here plays unless somebody presses for it. Whether sound is on is kept in this browser. Every word DRAFT.
import { score } from "./accord_model.js";
import { el } from "./ui.js";

const KEY = "accord-sound", FADE = .04, LETTERS = ["C", "C\u266F", "D", "D\u266F", "E", "F", "F\u266F", "G", "G\u266F", "A", "A\u266F", "B"];
const Sound = window.AudioContext ?? window.webkitAudioContext;
let ctx = null, tone = null, out = null, on = true, turn = 0, timers = [], lit = { id: "", fields: new Set() };
/** the page's own say (will.js): when somebody is speaking to the microphone, so nothing may sound, and what to quiet before a chord */
export const manners = { listening: () => false, before: () => {} };
/** a browser that can't, or won't, make a sound: the row and its words still stand */
let can = !!Sound;
try { on = localStorage.getItem(KEY) !== "off"; } catch { /* no store: it is on */ }

/** called first thing in a press: a phone lets sound start only from one, and what is heard may wait on the site's answer */
export function prime() {
  if (!on || !can) return;
  try {
    ctx ??= new Sound();
    tone ??= ctx.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, .14, .1, .05]));   // a soft organ
    if (ctx.state !== "running") ctx.resume().catch(() => {});
  } catch { can = false; }
}

const light = (id, fields) => { lit = { id, fields: new Set(fields) }; for (const e of document.querySelectorAll("[data-accord]")) e.classList.toggle("lit", e.dataset.accord === id && lit.fields.has(e.dataset.field)); };
/** silence, at once but without a click */
export function stop() {
  turn++; for (const t of timers) clearTimeout(t); timers = []; light("", []);
  if (!out) return;
  const g = out.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + FADE);
  const old = out; out = null; setTimeout(() => old.disconnect(), 200);
}
function strike(n, start, share) {
  const o = ctx.createOscillator(), g = ctx.createGain(), at = start + n.at, end = at + n.long, fade = Math.min(.4, n.long / 3);
  o.setPeriodicWave(tone); o.frequency.value = 440 * 2 ** ((n.midi - 69) / 12);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(share, at + .06); g.gain.setTargetAtTime(share * .35, at + .06, 1.1); g.gain.setTargetAtTime(0, end - fade, fade / 5);
  o.connect(g).connect(out); o.start(at); o.stop(end);
  if (n.lean) {   // it trembles, a few hundredths of a semitone either way
    const slow = ctx.createOscillator(), deep = ctx.createGain(); slow.frequency.value = 5; deep.gain.value = 8;
    slow.connect(deep).connect(o.detune); slow.start(at); slow.stop(end);
  }
}
/** plays a score, one at a time. `id` is the meeting whose row lights as its notes come in */
export async function play(notes, id = "") {
  stop();
  if (!on || !can || !ctx || !notes.length || document.hidden || manners.listening()) return;
  manners.before();
  const mine = turn;
  if (ctx.state !== "running") await Promise.race([ctx.resume().catch(() => {}), new Promise((ok) => setTimeout(ok, 1500))]);
  if (mine !== turn || ctx.state !== "running" || manners.listening()) return;
  out = ctx.createGain(); out.gain.value = .5; out.connect(ctx.destination);
  const start = ctx.currentTime + .03, share = 1 / Math.max(...notes.map((n) => notes.filter((x) => x.at <= n.at && x.at + x.long > n.at).length));   // as loud with nine as with three
  for (const n of notes) strike(n, start, share);
  for (const at of new Set(notes.map((n) => n.at))) timers.push(setTimeout(() => light(id, notes.filter((n) => n.at <= at && n.at + n.long > at).map((n) => n.field)), at * 1000));
  timers.push(setTimeout(stop, Math.max(...notes.map((n) => n.at + n.long)) * 1000 + 100));
}
function setOn(v) {
  on = v; if (!v) stop();
  try { localStorage.setItem(KEY, v ? "on" : "off"); } catch { /* it holds for this visit */ }
}
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }); addEventListener("pagehide", stop);

/** HEAR IT and the sound's own switch */
export const keys = (notes, id, redraw) => can && el("span", { class: "accord-keys" },
  el("button", { type: "button", id: `w-hear-${id}`, disabled: !on || manners.listening() || !score(notes).length, onclick: () => { prime(); play(score(notes), id); } }, "HEAR IT"),
  el("button", { type: "button", id: `w-sound-${id}`, onclick: () => { setOn(!on); redraw(); } }, on ? "SOUND ON" : "SOUND OFF"));

const SAYS = { agrees: "promised", doubts: "a doubt open, so it leans", unasked: "promised, not asked yet", silent: "no promise" };
/** each Field's note, what it is doing, and the same in a sentence */
export const row = (a, id, redraw) => el("div", { class: "accord" },
  el("div", { class: "will-head" }, el("h3", {}, "THE ACCORD"), keys(a.notes, id, redraw)),
  el("ul", {}, a.notes.map((n) => el("li", { "data-accord": id, "data-field": n.field, class: `n${n.colour} ${n.state}${lit.id === id && lit.fields.has(n.field) ? " lit" : ""}` },
    el("i", { "aria-hidden": "true" }), el("b", {}, n.state === "silent" ? "\u2013" : LETTERS[n.midi % 12]), el("span", {}, n.name), el("span", { class: "dim small" }, SAYS[n.state])))),
  el("p", { class: "small" }, a.words));
