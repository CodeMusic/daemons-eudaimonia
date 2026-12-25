// E-171: THEORIA's page: the seasons, and the player. The show itself is theoria_model.js and what stands on the stage is
// theoria_sets.js; this gives them time, keys and buttons. How far someone got is kept in this browser and nowhere else.
import { $, api, el } from "./ui.js";
import { begin, ending, goTo, keep, pace, press, rightSpots, showMe, step } from "./theoria_model.js";
import { SETS } from "./theoria_sets.js";

let ep = null, s = null, playing = false, timer = null, drawn = null, admin = false, asked = 0;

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
    e.id ? (k?.watched || k?.scene) && el("span", { class: "tag" }, k.scene && !k.done && !k.watched ? "GO ON WHERE YOU WERE" : "WATCHED") : el("span", { class: "tag" }, "COMING")];
  return el("li", {}, e.id ? el("a", { class: "panel th-episode", href: `/theoria#${e.id}` }, inner) : el("div", { class: "panel th-episode soon" }, inner));
}

async function seasons() {
  const v = await api("GET", "/api/theoria");
  $("th-seasons").replaceChildren(...v.seasons.map((x) => el("section", {}, el("h2", {}, `SEASON ${x.season}: ${x.title.toUpperCase()}`), el("ol", { class: "th-episodes" }, x.episodes.map(card)))));
}

// ---- the stage -----------------------------------------------------------------------------------------------------

const name = (key) => ep.cast[key]?.name ?? key;

function stage() {
  if (drawn && drawn.on === s.on && drawn.move === s.move && drawn.lit === s.lit) return;
  const lit = s.lit ? rightSpots(s) : [], box = $("th-set"), held = box.contains(document.activeElement);
  const spot = (id, props = {}, ...kids) => {
    const live = !!s.move && Object.hasOwn(s.move.spots, id);
    return el("button", { type: "button", ...props, class: `th-spot ${props.class ?? ""}${lit.includes(id) ? " lit" : ""}`, "data-spot": id, disabled: !live, onclick: () => go(press(ep, s, id), true) }, ...kids);
  };
  const was = new Set([...box.querySelectorAll("[data-k]")].map((e) => e.dataset.k)), same = drawn?.on.set === s.on.set;
  box.replaceChildren(SETS[s.on.set](s.on.state, { spot, name }));
  if (same) for (const e of box.querySelectorAll("[data-k]")) if (!was.has(e.dataset.k)) e.classList.add("th-new");
  box.dataset.set = s.on.set;
  if (held) box.focus();   // what was pressed has been drawn again
  drawn = { on: s.on, move: s.move, lit: s.lit };
}

function cast(scene) {
  const speaking = s.now?.line?.speaker;
  if ($("th-cast").dataset.scene !== scene.id) {
    $("th-cast").dataset.scene = scene.id;
    $("th-cast").replaceChildren(...scene.cast.map((k) => el("figure", { "data-who": k, title: ep.cast[k].part }, el("img", { class: "sprite", src: `/sprite/${ep.cast[k].sprite}.png`, width: 64, height: 64, alt: "" }), el("figcaption", {}, name(k)))));
  }
  for (const f of $("th-cast").children) f.classList.toggle("speaking", f.dataset.who === speaking);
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

function end() {
  const real = admin ? ep.real.admin : ep.real.anyone;
  $("th-end").replaceChildren(el("h2", {}, "THE END"), el("ul", {}, ending(ep, s).map((l) => el("li", {}, l))),
    el("h3", {}, admin ? "NOW DO IT FOR REAL" : "SEE IT FOR REAL"), el("p", { class: "th-real" }, real.map(([words, href]) => el("a", { href }, words))),
    el("div", { class: "actions" }, el("button", { type: "button", onclick: () => { go(goTo(ep, s, 0), true); $("th-set").focus(); } }, "WATCH IT AGAIN"), el("a", { class: "th-button", href: "/theoria#" }, "ALL EPISODES")));
}

function draw() {
  const fresh = !drawn || drawn.scene !== s.scene, scene = ep.scenes[s.scene];
  $("th-stage").hidden = s.done; $("th-end").hidden = !s.done;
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

/** one beat at a time, for as long as each is held; nothing moves while nobody is looking */
function tick() {
  clearTimeout(timer);
  if (ep && playing && !s.move && !s.done && !document.hidden) timer = setTimeout(() => go(step(ep, s)), pace(s.now));
}

function go(next, play = playing) {
  if (next === s && play === playing) return;
  playing = play; s = next;
  draw(); store(); tick();
}

/** what is said or asked next, without waiting for it */
function nextLine() {
  let n = s;
  do n = step(ep, n); while (!n.now?.line && !n.move && !n.done);
  go(n);
}

$("th-play").addEventListener("click", () => go(s, !playing));
$("th-on").addEventListener("click", nextLine);
$("th-back").addEventListener("click", () => go(goTo(ep, s, s.scene - 1)));
$("th-next").addEventListener("click", () => go(goTo(ep, s, s.scene + 1)));
$("th-show-me").addEventListener("click", () => go(showMe(s)));
document.addEventListener("visibilitychange", tick);
document.addEventListener("keydown", (ev) => {
  if (!ep || s.done || s.move || ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  if (ev.target.closest?.("a, button, input, select, textarea, dialog, [role=menu], [role=dialog]")) return;
  if (ev.key === " ") { ev.preventDefault(); go(s, !playing); } else if (ev.key === "ArrowRight") { ev.preventDefault(); nextLine(); }
});

// ---- which of the two is open --------------------------------------------------------------------------------------

async function open() {
  const id = decodeURIComponent(location.hash.slice(1)), mine = ++asked;
  clearTimeout(timer); playing = false; ep = null; drawn = null; said = null;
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
