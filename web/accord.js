// THE ACCORD (E-168): plays a chord (accord_model.js) with the browser's own sound, and draws the row that says what is heard.
// Nothing here plays unless somebody presses for it. Whether sound is on is kept in this browser. Every word DRAFT.
import { score } from "./accord_model.js";
import { STAGES } from "./seed.js";
import { el } from "./ui.js";

const KEY = "accord-sound", FADE = .04, LETTERS = ["C", "C\u266F", "D", "D\u266F", "E", "F", "F\u266F", "G", "G\u266F", "A", "A\u266F", "B"];
// how loud and how bright a note is at each of the seed's five stages: a soft hum, then fuller, like more of an organ's pipes
const LOUD = [.46, .58, .7, .85, 1], PIPES = [[1, .04], [1, .1, .05], [1, .16, .11, .05], [1, .24, .17, .1, .05], [1, .32, .24, .16, .1, .06]];
const Sound = window.AudioContext ?? window.webkitAudioContext;
let ctx = null, tones = null, out = null, on = true, turn = 0, timers = [], lit = new Set(), tune = false;   // lit: "meeting|field" for a note, "meeting" for a will in the year's tune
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
    tones ??= PIPES.map((p) => ctx.createPeriodicWave(new Float32Array(p.length + 1), new Float32Array([0, ...p])));
    if (ctx.state !== "running") ctx.resume().catch(() => {});
  } catch { can = false; }
}

const light = (its) => { lit = new Set(its); for (const e of document.querySelectorAll("[data-accord]")) e.classList.toggle("lit", lit.has(e.dataset.accord)); };
const YEAR = () => (tune ? "\u25A0 STOP" : "\u25B6 PLAY THE YEAR"), tell = () => { const b = document.getElementById("w-year"); if (b) b.textContent = YEAR(); };
/** silence, at once but without a click */
export function stop() {
  turn++; for (const t of timers) clearTimeout(t); timers = []; light([]); tune = false; tell();
  if (!out) return;
  const g = out.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + FADE);
  const old = out; out = null; setTimeout(() => old.disconnect(), 200);
}
function strike(n, start, share) {
  if (n.midi === null) return;   // a silent will, in its place
  share *= LOUD[n.full];
  const o = ctx.createOscillator(), g = ctx.createGain(), at = start + n.at, end = at + n.long, fade = Math.min(.4, n.long / 3);
  o.setPeriodicWave(tones[n.full]); o.frequency.value = 440 * 2 ** ((n.midi - 69) / 12);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(share, at + .06); g.gain.setTargetAtTime(share * (n.full === 4 ? .7 : .35), at + .06, n.full === 4 ? 2 : 1.1); g.gain.setTargetAtTime(0, end - fade, fade / 5);
  o.connect(g).connect(out); o.start(at); o.stop(end);
  if (n.lean) {   // it trembles, a few hundredths of a semitone either way
    const slow = ctx.createOscillator(), deep = ctx.createGain(); slow.frequency.value = 5; deep.gain.value = 8;
    slow.connect(deep).connect(o.detune); slow.start(at); slow.stop(end);
  }
}
/** plays a score, one at a time. `id` is the meeting whose row lights as its notes come in; with none, it is the year's tune, and each will lights */
export async function play(notes, id) {
  stop();
  if (!on || !can || !ctx || !notes.some((n) => n.midi !== null) || document.hidden || manners.listening()) return;
  manners.before();
  const mine = turn;
  if (ctx.state !== "running") await Promise.race([ctx.resume().catch(() => {}), new Promise((ok) => setTimeout(ok, 1500))]);
  if (mine !== turn || ctx.state !== "running" || manners.listening()) return;
  out = ctx.createGain(); out.gain.value = .65; if (!id) { tune = true; tell(); } out.connect(ctx.destination);
  const start = ctx.currentTime + .03, share = 1 / Math.max(...notes.map((n) => notes.filter((x) => x.at <= n.at && x.at + x.long > n.at).length));   // as loud with nine as with three
  for (const n of notes) strike(n, start, share);
  for (const at of new Set(notes.map((n) => n.at))) timers.push(setTimeout(() => light(notes.filter((n) => n.at <= at && n.at + n.long > at + .001).map((n) => (id ? `${id}|${n.field}` : n.id))), at * 1000));
  timers.push(setTimeout(stop, Math.max(...notes.map((n) => n.at + n.long)) * 1000 + 100));
}
function setOn(v) {
  on = v; if (!v) stop();
  try { localStorage.setItem(KEY, v ? "on" : "off"); } catch { /* it holds for this visit */ }
}
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }); addEventListener("pagehide", stop);

/** PLAY THE YEAR, and STOP while it plays; nothing when there is no tune in it. `tuneOf` makes it afresh */
export const yearKey = (tuneOf) => can && !!tuneOf().length && el("button", { type: "button", id: "w-year", disabled: !on || manners.listening(), onclick: () => { if (tune) return stop(); prime(); play(tuneOf()); } }, YEAR());
export const litNow = (id) => lit.has(id);

/** HEAR IT, for a score, and the sound's own switch */
export const keys = (strikes, id, redraw) => can && el("span", { class: "accord-keys" },
  el("button", { type: "button", id: `w-hear-${id}`, disabled: !on || manners.listening() || !strikes.length, onclick: () => { prime(); play(strikes, id); } }, "HEAR IT"),
  el("button", { type: "button", id: `w-sound-${id}`, onclick: () => { setOn(!on); redraw(); } }, on ? "SOUND ON" : "SOUND OFF"));

const SAYS = { agrees: "promised", doubts: "a doubt open, so it leans", unasked: "promised, not asked yet", silent: "no promise" };
const says = (n, planted) => SAYS[n.state] + (planted && n.stage !== null && n.state !== "silent" ? `, ${STAGES[n.stage]}` : "");
/** each Field's note, what it is doing, how far it has grown once planted, and the same in a sentence */
export const row = (a, id, planted, redraw) => el("div", { class: "accord" },
  el("div", { class: "will-head" }, el("h3", {}, "THE ACCORD"), keys(score(a.notes, a.flowers), id, redraw)),
  el("ul", {}, a.notes.map((n) => el("li", { "data-accord": `${id}|${n.field}`, class: `n${n.colour} ${n.state} s${n.stage ?? 0}${lit.has(`${id}|${n.field}`) ? " lit" : ""}` },
    el("i", { "aria-hidden": "true" }), el("b", {}, n.state === "silent" ? "\u2013" : LETTERS[n.midi % 12]), el("span", {}, n.name), el("span", { class: "dim small" }, says(n, planted))))),
  el("p", { class: "small" }, a.words));
