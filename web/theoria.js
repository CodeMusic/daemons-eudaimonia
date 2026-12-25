// E-171: THEORIA's page: the seasons, and the player. The show itself is theoria_model.js and what stands on the stage is
// theoria_sets.js; this gives them time, keys and buttons. How far someone got is kept in this browser and nowhere else.
import { $, api, el } from "./ui.js";
import { begin, ending, goTo, keep, pace, press, rightSpots, showMe, step } from "./theoria_model.js";
import { SETS } from "./theoria_sets.js";
import { certificate, sit, wentWrong } from "./theoria_quiz.js";
import * as sound from "./theoria_sound.js";

let ep = null, s = null, playing = false, timer = null, drawn = null, admin = false, asked = 0;
let heard = null, over = null;    // the line or prompt given to the voice, and the last one it finished
let card_ = null;    // the card standing over the stage: { ms }

const KEY = "theoria";
const kept = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
function store() {
  try { const all = kept(), k = keep(ep, s); localStorage.setItem(KEY, JSON.stringify({ ...all, [ep.id]: { ...k, watched: k.done || !!all[ep.id]?.watched } })); } catch { /* no store: it plays all the same */ }
}

// ---- the seasons ---------------------------------------------------------------------------------------------------

function card(e) {
  const k = e.id ? kept()[e.id] : null, face = (c) => el("img", { class: "sprite", src: `/sprite/${c.sprite}.png`, width: 32, height: 32, alt: "", title: c.name });
  const inner = [el("span", { class: "dim small" }, `EPISODE ${e.number}`, e.minutes && ` · ${e.minutes} MIN`), el("b", {}, e.title), el("span", { class: "small" }, e.line),
    e.cast && el("span", { class: "th-faces" }, e.cast.map(face)),
    e.certificate && el("span", { class: "tag" }, `CERTIFICATE · ${e.certificate.mark}`),
    e.id ? !e.certificate && (k?.watched || k?.scene) && el("span", { class: "tag" }, k.scene && !k.done && !k.watched ? "GO ON WHERE YOU WERE" : "WATCHED") : el("span", { class: "tag" }, "COMING")];
  return el("li", {}, e.id ? el("a", { class: "panel th-episode", href: `/theoria#${e.id}` }, inner) : el("div", { class: "panel th-episode soon" }, inner));
}

async function seasons() {
  const v = await api("GET", "/api/theoria");
  $("th-seasons").replaceChildren(...v.seasons.map((x) => el("section", {}, el("h2", {}, `SEASON ${x.season}: ${x.title.toUpperCase()}`), el("ol", { class: "th-episodes" }, x.episodes.map(card)))));
}

// ---- the stage -----------------------------------------------------------------------------------------------------

const name = (key) => ep.cast[key]?.name ?? key;
const face = (key) => el("img", { class: "sprite", src: `/sprite/${ep.cast[key].sprite}.png`, width: 64, height: 64, alt: "" });

function stage() {
  if (drawn && drawn.on === s.on && drawn.move === s.move && drawn.lit === s.lit) return;
  const lit = s.lit ? rightSpots(s) : [], box = $("th-set"), held = box.contains(document.activeElement);
  const spot = (id, props = {}, ...kids) => {
    const live = !!s.move && Object.hasOwn(s.move.spots, id);
    return el("button", { type: "button", ...props, class: `th-spot ${props.class ?? ""}${lit.includes(id) ? " lit" : ""}`, "data-spot": id, disabled: !live, onclick: () => pressed(id) }, ...kids);
  };
  const was = new Set([...box.querySelectorAll("[data-k]")].map((e) => e.dataset.k)), same = drawn?.on.set === s.on.set;
  box.replaceChildren(SETS[s.on.set](s.on.state, { spot, name, face }));
  if (same) for (const e of box.querySelectorAll("[data-k]")) if (!was.has(e.dataset.k)) e.classList.add("th-new");
  box.dataset.set = s.on.set;
  if (held) box.focus();   // what was pressed has been drawn again
  drawn = { on: s.on, move: s.move, lit: s.lit };
}

function pressed(id) {
  sound.prime();
  sound.play(rightSpots(s).includes(id) ? "right" : "wrong");
  go(press(ep, s, id), true);
}

function cast(scene) {
  const speaking = s.now?.line?.speaker;
  const beside = scene.cast.filter((k) => !s.on.state.seats?.includes(k)), key = `${scene.id}:${beside}`;   // whoever has a seat on the set is not drawn twice
  if ($("th-cast").dataset.scene !== key) {
    $("th-cast").dataset.scene = key;
    $("th-cast").replaceChildren(...beside.map((k) => el("figure", { "data-who": k, title: ep.cast[k].part }, face(k), el("figcaption", {}, name(k)))));
  }
  for (const f of $("th-stage").querySelectorAll("[data-who]")) {
    f.classList.toggle("speaking", f.dataset.who === speaking);
    f.classList.toggle("talking", f.dataset.who === speaking && playing && sound.midLine());
  }
}

let said = null;
const hush = () => { $("th-line").textContent = ""; said = null; };
function words(fresh) {
  const line = s.now?.line ?? null, prompt = s.move?.prompt ?? null, move = $("th-move");
  if (line && line !== said) $("th-line").replaceChildren(el("b", {}, name(line.speaker)), " ", line.text);
  else if (fresh && !line) hush();
  if (line) said = line;
  $("th-line").hidden = !!prompt;
  if (prompt && (move.hidden || $("th-prompt").dataset.move !== s.move.move)) {
    move.hidden = false;
    $("th-prompt").dataset.move = s.move.move;
    $("th-prompt").replaceChildren(el("small", {}, "YOUR MOVE"), " ", prompt);
    // the stage takes the focus under the prompt's name: it is read out once, and Tab goes on to the first thing that can be pressed
    $("th-set").setAttribute("aria-labelledby", "th-prompt");
    $("th-set").focus({ preventScroll: true });
  } else if (!prompt && !move.hidden) {
    move.hidden = true;
    $("th-set").removeAttribute("aria-labelledby");
    if (!line) hush();   // what was said before the move is over
  }
}

async function quiz(ev) {
  const mine = ep, ask = ev.target;
  sound.prime(); ask.disabled = true;
  try {
    await sit($("th-end"), {
      ask: (body) => api("POST", `/api/theoria/${encodeURIComponent(mine.id)}/quiz`, body),
      live: () => ep === mine && s.done,
      watch: (scene) => { sound.prime(); go(goTo(ep, s, ep.scenes.findIndex((x) => x.id === scene)), true); $("th-set").focus(); },
      done: () => { end(); $("th-end").focus(); },
      told: (m) => { if (m.certificate) mine.certificate = m.certificate; sound.play(m.passed ? "cheer" : "wrong"); },
    });
  } catch (e) { ask.disabled = false; ask.after(el("span", { class: "error", role: "alert" }, wentWrong(e))); }
}

function end() {
  const real = admin ? ep.real.admin : ep.real.anyone;
  $("th-end").replaceChildren(el("h2", {}, "THE END"), el("ul", {}, ending(ep, s).map((l) => el("li", {}, l))),
    el("h3", {}, ep.certificate ? "YOUR CERTIFICATE" : "THE QUIZ"), ep.certificate ? certificate(ep.certificate) : el("p", {}, "A few questions about what you just watched. 80 passes."),
    ep.certifies && !ep.certificate && el("p", { class: "dim" }, "A pass gives you a certificate. Its page is public, with your @name and your mark."),
    el("p", {}, el("button", { type: "button", class: ep.certificate ? "" : "primary", onclick: quiz }, ep.certificate ? "TAKE THE QUIZ AGAIN" : "TAKE THE QUIZ")),
    el("h3", {}, admin ? "NOW DO IT FOR REAL" : "SEE IT FOR REAL"), el("p", { class: "th-real" }, real.map(([words, href]) => el("a", { href }, words))),
    el("div", { class: "actions" }, el("button", { type: "button", onclick: () => { sound.prime(); go(begin(ep), true); $("th-set").focus(); } }, "WATCH IT AGAIN"), el("a", { class: "th-button", href: "/theoria#" }, "ALL EPISODES")),
    el("h3", { class: "th-star" }, "STARRING"), el("dl", { class: "th-credits" }, Object.values(ep.cast).map((c) => el("div", {}, el("dt", {}, c.name), el("dd", {}, c.part)))));
}

function draw() {
  const fresh = !drawn || drawn.scene !== s.scene, scene = ep.scenes[s.scene];
  $("th-stage").hidden = s.done; $("th-end").hidden = !s.done;
  $("th-quiz").hidden = s.done || !kept()[ep.id]?.watched;
  if (s.done) { end(); $("th-end").focus(); drawn = null; return; }
  if (fresh) {
    $("th-scene").textContent = `SCENE ${s.scene + 1} OF ${ep.scenes.length} · ${scene.title.toUpperCase()}`;
    [...$("th-dots").querySelectorAll("button")].forEach((b, i) => { if (i === s.scene) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
  }
  stage(); cast(scene); words(fresh);
  drawn.scene = s.scene;
  $("th-play").textContent = playing ? "PAUSE" : "PLAY";
  $("th-play").disabled = $("th-on").disabled = !!s.move;
  $("th-back").disabled = s.scene === 0;
}

// ---- time and sound -------------------------------------------------------------------------------------------------

/** The opening titles, or a scene's own card, over the stage while its tune plays. */
function curtain() {
  const opening = s.scene === 0, scene = ep.scenes[s.scene];
  card_ = { ms: opening ? 7300 : 1700 };
  $("th-card").replaceChildren(...(opening
    ? [el("small", {}, "THEORIA"), el("b", {}, ep.title), el("span", { class: "th-parade" }, Object.values(ep.cast).map((c) => el("img", { class: "sprite", src: `/sprite/${c.sprite}.png`, width: 64, height: 64, alt: "" }))), el("small", {}, `SEASON ${ep.season} · EPISODE ${ep.number}`)]
    : [el("small", {}, `SCENE ${s.scene + 1}`), el("b", {}, scene.title)]));
  $("th-card").hidden = false;
  sound.play(opening ? "theme" : "scene");
}
function uncover() { card_ = null; $("th-card").hidden = true; }

/** what is said now, or asked: the line, or the open move */
const speech = () => s.now?.line ?? s.move;

/** Gives the voice what is said now, once. The show goes on when it has been said, or at a reading pace when it can't be heard. */
function speak() {
  const what = speech();
  if (!what || what === heard) return;
  heard = what; over = null;   // a line can come round again
  sound.say(ep.id, what.clip, (was) => { if (heard !== what) return; if (was) over = what; draw(); tick(); });
}

const TURN = 380;   // between one line and the next, when they are heard
/** One beat at a time, for as long as each is held; nothing moves while nobody is looking. */
function tick() {
  clearTimeout(timer);
  if (!ep || s.done || document.hidden) return;
  if (card_) { if (playing) timer = setTimeout(() => { uncover(); speak(); draw(); tick(); }, card_.ms); return; }
  if (!playing || s.move || sound.midLine()) return;
  const ms = over && over === s.now?.line ? TURN : s.now?.sound && !s.now.show && !sound.isOn() ? 0 : pace(s.now);
  timer = setTimeout(() => go(step(ep, s)), ms);
}

function go(next, play = playing) {
  if (next === s && play === playing) return;
  const was = s, went = was.scene !== next.scene || (was.done && !next.done);
  playing = play; s = next;
  if (next !== was) {
    if (card_) sound.hushed();
    uncover();
    if (speech() !== heard) { sound.quiet(); heard = null; }
    if (s.done) sound.play("end");
    else if (went && playing) curtain();
    else if (s.now !== was.now && s.now?.sound) sound.play(s.now.sound);
    if (went && !s.done) sound.ready(ep.id, clips(ep.scenes[s.scene].beats));
  }
  if (!card_ && !s.done) speak();
  draw(); store(); tick();
}

const clips = (beats) => beats.flatMap((b) => [...(b.say ?? []).map((l) => l.clip), b.clip, ...Object.values(b.spots ?? {}).flatMap((x) => clips(x.then ?? [])), ...clips(b.else ?? [])]).filter(Boolean);

function playPause() {
  if (playing) { playing = false; clearTimeout(timer); sound.hold(); draw(); return; }
  sound.prime();
  playing = true;
  if (s.scene === 0 && !s.now && !s.move && !card_) curtain();
  else sound.resume();
  sound.ready(ep.id, clips(ep.scenes[s.scene].beats));
  draw(); tick();
}

/** what is said or asked next, without waiting for it */
function nextLine() {
  sound.prime();
  let n = s;
  do n = step(ep, n); while (!n.now?.line && !n.move && !n.done);
  go(n);
}

$("th-play").addEventListener("click", playPause);
const soundButton = () => { $("th-sound").textContent = sound.isOn() ? "SOUND ON" : "SOUND OFF"; $("th-sound").setAttribute("aria-pressed", String(sound.isOn())); };
$("th-sound").addEventListener("click", () => {
  sound.setOn(!sound.isOn()); sound.prime(); soundButton();
  if (ep) { heard = sound.isOn() ? speech() : null; tick(); }
});
soundButton();
$("th-on").addEventListener("click", nextLine);
$("th-back").addEventListener("click", () => go(goTo(ep, s, s.scene - 1)));
$("th-next").addEventListener("click", () => go(goTo(ep, s, s.scene + 1)));
$("th-quiz").addEventListener("click", () => { sound.prime(); go(goTo(ep, s, ep.scenes.length)); });
$("th-show-me").addEventListener("click", () => go(showMe(s)));
document.addEventListener("visibilitychange", () => { if (!ep) return; if (document.hidden) sound.hold(); else if (playing) sound.resume(); tick(); });
document.addEventListener("keydown", (ev) => {
  if (!ep || s.done || s.move || ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  if (ev.target.closest?.("a, button, input, select, textarea, dialog, [role=menu], [role=dialog]")) return;
  if (ev.key === " ") { ev.preventDefault(); playPause(); } else if (ev.key === "ArrowRight") { ev.preventDefault(); nextLine(); }
});

// ---- which of the two is open --------------------------------------------------------------------------------------

async function open() {
  const id = decodeURIComponent(location.hash.slice(1)), mine = ++asked;
  clearTimeout(timer); sound.quiet(); sound.hushed(); uncover(); playing = false; ep = null; drawn = null; said = null; heard = null;
  $("th-error").textContent = ""; $("th-list").hidden = $("th-show").hidden = true;
  try {
    if (!id) { await seasons(); if (mine === asked) { $("th-list").hidden = false; document.title = "THEORIA"; } return; }
    const got = await api("GET", `/api/theoria/${encodeURIComponent(id)}`);
    if (mine !== asked) return;
    ep = got; s = begin(ep, kept()[ep.id]);
    document.title = `${ep.title} · THEORIA`;
    $("th-title").textContent = ep.title; $("th-farm").textContent = `ON STAGE · ${ep.farm}`; $("th-cast").dataset.scene = "";
    $("th-dots").replaceChildren(...ep.scenes.map((x, i) => el("li", {}, el("button", { type: "button", "aria-label": `Scene ${i + 1}: ${x.title}`, title: x.title, onclick: () => go(goTo(ep, s, i)) }))));
    $("th-show").hidden = false;
    draw();
    if (s.scene === 0) $("th-line").textContent = ep.line;
  } catch (e) { if (mine === asked) $("th-error").textContent = e.message; }
}
addEventListener("hashchange", open);
const me = await api("GET", "/api/me").catch(() => null);
admin = !!me?.account?.admin && !me.limited && me.account.kind === "person";
await open();
