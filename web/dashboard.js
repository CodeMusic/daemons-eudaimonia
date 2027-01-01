// THE DASHBOARD (E-1): the work under way, drawn as the daemons doing it -- for anyone who reaches the site (the user,
// 2026-11-21, by multiple choice). Each lane is drawn with its daemon (its agent account's avatar), at a keyboard while
// it has a ticket in progress and asleep when it has none; what waits on the user is drawn with the player, the
// monkey; and the releases, each opening what it changed. Nothing leaves the page: a lane, a ticket or a release opens
// in a modal, with FULL VIEW for a new tab (/#ticket=T-465, /#release=v11.411.1, /#lane=game); a lane's is its daemon's
// own page (E-6): where it works, its ARETE, its work and its history. The one thing it changes: a signed-in admin
// ANSWERS a ticket that waits on the user from its modal -- a choice where the ticket gives them, their own words, and
// it goes back to its lane (answers.ts). Every word DRAFT.
// E-48: a lane is at its keyboard only while its sessions' heartbeats say so (presence.ts); after they stop it gets a
// coffee (IDLE), then looks out of the window (AWAY), then sleeps (OFFLINE), each with when it was last seen. A site
// that keeps no presence falls back to the tickets: a ticket in progress is all it knows.
import { $, ago, api, day, el, plural } from "./ui.js";
import { placeBox } from "./route.js";
import { ladderBox } from "./ladder.js";   // E-134
import { stateBox } from "./finish.js";   // T-893
import { tiesBox } from "./ties.js";   // T-897
import { md, inline } from "./md.js";
import { opens, whoami as me, showSecret } from "./app.js";
import { lockedCard, noise } from "./locked.js";   // E-169
import { tell } from "./ask.js";
import { pickDaemon } from "./company_pick.js";
import { forChannel } from "./company_held.js";
import { standingRows, writing } from "./notices.js";   // E-63
import { ladder } from "./ladders.js";   // E-64
import { drawInitiative } from "./initiatives.js";   // INITIATIVES

let board = null, releases = [], why = "";
const REFRESH_MS = 60 * 1000;


/** A small keyboard, drawn: three rows of keys that light in turn while its lane is at work. */
function keyboard() {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 72 22"); svg.setAttribute("class", "keyboard"); svg.setAttribute("aria-hidden", "true");
  const rect = (x, y, w, h, cls) => { const r = document.createElementNS(ns, "rect");
    Object.entries({ x, y, width: w, height: h, rx: 1.4, class: cls }).forEach(([k, v]) => r.setAttribute(k, v)); svg.append(r); };
  rect(0, 0, 72, 22, "base");
  let n = 0;
  for (const [row, y, count, x0] of [[0, 3, 10, 3], [1, 8.5, 9, 5.5], [2, 14, 8, 8]]) {
    for (let k = 0; k < count; k++) rect(x0 + k * 6.6, y, 5.4, 4.4, `key k${(n++ * 7) % 12}`);
    void row;
  }
  rect(22, 18.6, 28, 2.2, "key space");
  return svg;
}

function sprite(id, size = 64, cls = "sprite") {
  return id == null ? el("span", { class: `${cls} nobody`, "aria-hidden": "true" }, "?")
    : el("img", { class: cls, src: `/sprite/${id}.png`, width: size, height: size, alt: "", loading: "lazy" });
}

function ticketRow(t, extra) {
  return el("li", {}, el("button", { class: "ticket", onclick: () => openTicket(t.id) },
    el("span", { class: "tid" }, t.id), el("span", { class: "ttl" }, inline(t.title)),
    extra ?? el("span", { class: `tag st-${t.status.toLowerCase().replace(/\s+/g, "-")}` }, t.status.toUpperCase())));
}

// ---- the panels ----------------------------------------------------------------------------------------------------

function draw() {
  if (!board) {
    $("progress").replaceChildren();
    $("lanes").replaceChildren(el("p", { class: "dim" }, why || "Reading the tickets…"));
    $("waiting").replaceChildren();
    $("dash-line").textContent = "The work under way, drawn as the daemons doing it.";
  } else {
    $("dash-line").textContent = board.stale ? `The tickets can't be reached just now: this is how they stood ${ago(board.at)}.`
      : `The work under way, drawn as the daemons doing it. Read ${ago(board.at)}.`;
    $("progress").replaceChildren(...board.projects.map((p) => {
      const all = p.open + p.closed, pc = all ? Math.round((100 * p.closed) / all) : 0;
      const bar = el("span", { class: "bar", role: "img", "aria-label": `${pc}% closed` }, el("span", {}));
      bar.firstChild.style.width = `${pc}%`;
      return el("div", { class: "project" }, el("b", {}, p.name), bar,
        el("small", { class: "dim" }, `${p.closed} closed · ${p.open} open${p.working ? ` · ${p.working} in progress` : ""}`));
    }));
    $("lanes").replaceChildren(...board.lanes.map(laneTile));
    drawWaiting();
    paintVoices();
  }
  drawReleases();
}

/** E-48: where a lane is -- working, idle, away or offline -- and the words for it, from its presence (or, where the
 *  site keeps none, from whether it has a ticket in progress, which is all it can say then) */
function whereIs(l) {
  const p = l.presence;
  const state = p ? p.state : l.working.length ? "working" : "offline";
  const seen = p?.seen ? ago(p.seen) : null;
  const word = { working: "at work", idle: "getting a coffee", away: "away", offline: "offline" }[state];
  const when = !p ? "" : state === "working" ? "" : seen ? ` · seen ${seen}` : " · not seen yet";
  return { state, cls: state === "offline" ? "offline asleep" : state, word, when, seen };
}

/** E-48: a mug, drawn as the keyboard is -- its steam rising while the lane's daemon takes a break (IDLE) */
function mug() {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 20 26"); svg.setAttribute("class", "mug"); svg.setAttribute("aria-hidden", "true");
  const add = (tag, attrs) => { const e = document.createElementNS(ns, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); svg.append(e); };
  for (const [i, x] of [[1, 5], [2, 9]]) add("path", { d: `M${x} 10 q-2 -3 0 -5 q2 -2 0 -5`, class: `steam s${i}` });
  add("path", { d: "M14 13 h2.2 a2.6 2.6 0 0 1 0 5.2 H14", class: "handle" });
  add("rect", { x: 2, y: 11, width: 12.5, height: 13, rx: 1.6, class: "cup" });
  add("rect", { x: 2, y: 11, width: 12.5, height: 2.2, rx: 1, class: "brim" });
  return svg;
}

/** E-48: a window, drawn as the keyboard is -- the sky behind its panes, a cloud going by while the daemon looks out (AWAY) */
function windowPane() {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 56 46"); svg.setAttribute("class", "window"); svg.setAttribute("aria-hidden", "true");
  const add = (tag, attrs) => { const e = document.createElementNS(ns, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); svg.append(e); return e; };
  add("rect", { x: 0, y: 0, width: 56, height: 46, rx: 2, class: "frame" });
  add("rect", { x: 3, y: 3, width: 50, height: 37, rx: 1, class: "sky" });
  const cloud = add("g", { class: "cloud" });
  for (const [cx, cy, r] of [[12, 14, 3.4], [16.5, 12.5, 4.2], [21, 14.5, 3.2]]) {
    const c = document.createElementNS(ns, "circle"); Object.entries({ cx, cy, r }).forEach(([k, v]) => c.setAttribute(k, v)); cloud.append(c);
  }
  add("rect", { x: 3, y: 31, width: 50, height: 9, class: "hill" });
  add("rect", { x: 27, y: 3, width: 2, height: 37, class: "mullion" });
  add("rect", { x: 3, y: 20.5, width: 50, height: 2, class: "mullion" });
  add("rect", { x: -1, y: 40, width: 58, height: 5, rx: 1, class: "sill" });
  return svg;
}

/** the lane's scene at a state: at its keyboard, with a coffee beside it, at the window, or asleep */
function sceneOf(state, who, cls = "scene") {
  if (state === "away") return el("span", { class: `${cls} at-window` }, windowPane(), who);
  return el("span", { class: cls }, who, keyboard(),
    state === "idle" && mug(),
    state === "offline" && el("span", { class: "zz", "aria-hidden": "true" }, el("i", {}, "z"), el("i", {}, "z"), el("i", {}, "z")));
}

function laneTile(l) {
  const w = whereIs(l), working = w.state === "working", held = l.working[0];
  const scene = sceneOf(w.state, sprite(l.daemon));
  const what = working ? `${plural(l.working.length, "at work", "at work")}${l.next.length ? ` · ${l.open - l.working.length} more` : ""}`
    : held ? `holds ${held.id}, in progress` : l.open ? `${l.open} waiting for it` : "nothing waiting for it";
  const tile = el("button", { class: `lane ${w.cls}`, onclick: () => openLane(l.lane),
                        "aria-label": `${l.nickname ?? l.daemonName ?? l.lane}, the ${l.lane} channel: ${what}` },
    scene,
    el("span", { class: "who" }, el("b", {}, (l.nickname ?? l.daemonName ?? l.lane).toUpperCase()), el("small", {}, `channel ${l.lane}`)),
    el("span", { class: "what" }, working && held ? inline(`${held.id} ${held.title}`) : what),
    el("span", { class: `seen st-${w.state}` }, working ? (w.seen ? `AT WORK · SEEN ${w.seen.toUpperCase()}` : "AT WORK") : `${w.word.toUpperCase()}${w.when.toUpperCase()}`),
    l.mind?.length ? el("span", { class: "mind", title: l.mind.map((h) => h.words || RESTRICTED).join("\n") }, `IN MIND · ${l.mind[0].words || garble(l.mind[0])}`) : guestTile(l.lane));
  // E-29: its daemon speaks from the tile -- play on hover, beside the tile's own button (never inside it)
  const cell = el("div", { class: "lane-cell" }, tile, l.daemon != null ? speakButton(l.lane, l.daemonName ?? l.lane, l.daemon, () => "home") : null);
  cell.dataset.speaks = l.lane;
  return cell;
}

// ---- E-29: the daemons speak ---------------------------------------------------------------------------------------
// Hovering a lane's daemon -- its tile, its modal, its full view -- shows PLAY: it says what it is doing, at that depth,
// in its own voice (src/speak.ts asks the hub: the companion's persona and voice). While it thinks the button is STOP,
// while it speaks HUSH; the box it speaks from is marked. One daemon at a time: playing another while one is still
// preparing asks first (PROCEED or WAIT); one speaking is simply hushed. Its words are shown as it speaks. DRAFT.

let voice = null;                     // { lane, name, daemon, depth, phase: "thinking" | "speaking", ctrl, timer }
const voicePlayer = new Audio();      // one player, primed by the click itself: a voice made later may still play
const VOICE_POLL_MS = 1200, VOICE_WAIT_MS = 200 * 1000;   // a few paragraphs are voiced in parts: up to three minutes

function speakButton(lane, name, daemon, depthOf) {
  const b = el("button", { class: "speak", type: "button" });
  Object.assign(b.dataset, { lane, name, daemon: String(daemon) });
  b.addEventListener("click", (e) => { e.stopPropagation(); pressSpeak(lane, name, daemon, depthOf()); });
  return b;
}

function paintVoices() {
  for (const b of document.querySelectorAll(".speak")) {
    const phase = voice && voice.lane === b.dataset.lane ? voice.phase : "idle", who = b.dataset.name.toUpperCase();
    b.dataset.phase = phase;
    b.textContent = phase === "thinking" ? "STOP" : phase === "speaking" ? "HUSH" : "▶";
    const said = phase === "thinking" ? `Stop: ${who} is still preparing what to say` : phase === "speaking" ? `Hush ${who}` : `Play: ${who} says what it is doing`;
    b.setAttribute("aria-label", said); b.title = said;
  }
  for (const box of document.querySelectorAll("[data-speaks]")) box.classList.toggle("answering", !!voice && voice.lane === box.dataset.speaks);
}

/** where a depth's words are shown: the page's own line for the tiles, the lane's modal for the other two */
const saidBox = (depth) => $(depth === "home" ? "said" : "lane-said");
function caption(v, text, error) {
  const box = saidBox(v.depth);
  box.hidden = false;
  box.replaceChildren(sprite(v.daemon, 32, "sprite small"),
    el("div", {}, el("b", {}, v.name.toUpperCase()),
      error ? el("p", { class: "error" }, error)
        : text ? el("div", {}, text.split(/\n{2,}/).map((p) => el("p", {}, p)))
        : el("p", { class: "dim" }, `${v.name.toUpperCase()} is gathering its thoughts…`)),
    el("button", { class: "said-x", "aria-label": "Close", onclick: () => { if (voice === v) hush(); box.hidden = true; } }, "✕"));
}

/** one daemon at a time: another still preparing is stopped only if you say so */
function proceedOver(v) {
  const d = $("speak-wait");
  $("speak-wait-line").textContent = `${v.name.toUpperCase()} in the ${v.lane} channel is still preparing your response; if you proceed here, the other request will be stopped.`;
  return new Promise((done) => { d.addEventListener("close", () => done(d.returnValue === "proceed"), { once: true }); d.returnValue = ""; d.showModal(); });
}

const pause = (ms, signal) => new Promise((ok, no) => {
  const t = setTimeout(ok, ms);
  signal.addEventListener("abort", () => { clearTimeout(t); no(new DOMException("stopped", "AbortError")); }, { once: true });
});

async function pressSpeak(lane, name, daemon, depth) {
  if (voice && voice.lane === lane) { hush(voice.phase === "speaking"); return; }   // STOP, or HUSH (its words stay)
  voicePlayer.muted = true; voicePlayer.src = "/silence.wav"; voicePlayer.play().catch(() => {});   // primed now, while the click counts
  if (voice?.phase === "thinking" && !(await proceedOver(voice))) return;
  hush(false);
  const v = voice = { lane, name, daemon, depth, phase: "thinking", ctrl: new AbortController(), timer: 0 };
  paintVoices();
  caption(v, null);
  try {
    const r = await fetch("/api/speak", { method: "POST", credentials: "same-origin", signal: v.ctrl.signal,
                                          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lane, depth }) });
    const said = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(said.error || `The server said ${r.status}.`);
    if (voice !== v) return;
    caption(v, said.text);
    let state = said.voice, missed = 0;
    for (const until = Date.now() + VOICE_WAIT_MS; state === "making" && Date.now() < until;) {
      await pause(VOICE_POLL_MS, v.ctrl.signal);
      try { state = (await (await fetch(`/api/speak/${said.id}`, { signal: v.ctrl.signal })).json()).voice; missed = 0; }
      catch (e) { if (e.name === "AbortError" || ++missed >= 5) throw e; }   // a request lost now and then is asked again
    }
    if (voice !== v) return;
    v.phase = "speaking"; paintVoices();
    if (state !== "ready") {   // no voice to be had: its words stay up for as long as reading them takes
      v.timer = setTimeout(() => { if (voice === v) hush(true); }, 2500 + said.text.split(/\s+/).length * 320);
      return;
    }
    voicePlayer.onended = voicePlayer.onerror = () => { if (voice === v) hush(true); };
    voicePlayer.muted = false; voicePlayer.src = `/api/speak/${said.id}/voice`;
    await voicePlayer.play();
  } catch (e) {
    if (e.name === "AbortError" || voice !== v) return;
    caption(v, null, e.message);
    hush(true);
  }
}

/** quiet: the request stopped, the voice cut; `keep` leaves its words up */
function hush(keep = false) {
  const v = voice;
  if (!v) return;
  voice = null;
  v.ctrl.abort(); clearTimeout(v.timer);
  voicePlayer.onended = voicePlayer.onerror = null; voicePlayer.pause();
  if (!keep) saidBox(v.depth).hidden = true;
  paintVoices();
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && voice?.depth === "home") hush(true); });

/** E-12: what a lane's daemon has in mind now -- its WORKING MEMORY, written by its sessions as they stop (tickets.py
 *  mind), about seven at most, the most lately thought of first. Shown to someone signed in only. Every word DRAFT. */
const RESTRICTED = "This daemon has restricted access to this memory.";
/** E-80: a memory the daemon keeps private. Its words never reach this page, so there is nothing here to make out. */
function garble(h) {
  let n = [...h.id].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7), out = "";
  const next = (most) => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0, Math.floor((n / 2 ** 32) * most));
  for (let left = 30 + next(24); left > 0; left--) out += out && !out.endsWith(" ") && next(6) === 0 ? " " : "▓▒░#%&@?¿§∆◊≠ЖѮ"[next(15)];
  return out.trim();
}
const garbledLine = (h) => el("span", { class: "garbled", tabindex: 0, role: "note", title: RESTRICTED, "aria-label": RESTRICTED }, garble(h));
function inMind(held, lane) {
  if (held == null) return guestMind(lane);
  return [el("h3", {}, "IN MIND"), held.length
    ? el("ul", { class: "mind-list" }, held.map((h) => el("li", {}, h.words ? el("span", {}, h.words, h.private && el("span", { class: "tag warn", title: "Only an admin sees this memory" }, "PRIVATE")) : garbledLine(h),
        el("small", { class: "dim" }, [h.from && h.from.toUpperCase(), ago(h.at)].filter(Boolean).join(" · ")), h.guests && guestSay(h, lane))))
    : el("p", { class: "dim" }, "Nothing held just now: its sessions hold what is in flight, what waits on you and what comes next as they stop.")];
}

/** E-169: whether guests read a memory, and an admin's say over it */
function guestSay(h, lane) {
  const g = h.guests, err = el("span", { class: "error", role: "alert" });
  const say = async () => { try { await api("POST", "/api/minds/guests", { lane, id: h.id, read: g.next }); await openLane(lane); } catch (e) { err.textContent = ` ${e.message}`; } };
  return el("small", { class: "dim" }, `${g.line} `, g.may && el("button", { class: "link", onclick: say }, g.next ? "Take the lock off" : "Members only"), err);
}

/** E-169: for a guest: what each daemon opened of what it has in mind, and noise for the rest */
let minds = null;
const isGuest = () => me()?.level === "guest" && opens("mind");
async function loadMinds() {
  let now = null;
  const had = !!minds, at = $("lane");
  if (isGuest()) try { now = (await api("GET", "/api/minds")).lanes; } catch { /* shut just now */ }
  minds = isGuest() ? now : null;
  if (board && (had || minds)) draw();
  if (!had && minds && at.open && at.dataset.speaks) void openLane(at.dataset.speaks);   // it was drawn without them
}
function guestTile(lane) {
  const m = minds?.[lane];
  return m && (m.words.length || m.locked) ? el("span", { class: "mind", title: [...m.words, m.locked && "1001 - GUEST ACCESS RESTRICTED"].filter(Boolean).join("\n") }, `IN MIND · ${m.words[0] ?? noise(`mind ${lane}`)}`) : null;
}
function guestMind(lane) {
  const m = minds?.[lane];
  if (!m) return [];
  return [el("h3", {}, "IN MIND"), m.words.length > 0 && el("ul", { class: "mind-list" }, m.words.map((w) => el("li", {}, w))),
    m.locked && lockedCard("HELD BACK", `mind ${lane}`), !m.words.length && !m.locked && el("p", { class: "dim" }, "Nothing held just now.")].filter(Boolean);
}

/** E-8: the player WAITING ON YOU draws -- the household game's choice, else yours, else REASON (src/player.ts) */
let player = { player: "REASON", from: "default" };
async function loadPlayer() {
  try { player = await api("GET", "/api/player"); } catch { /* REASON */ }
  if (board) drawWaiting();
}
document.addEventListener("player-changed", loadPlayer);
document.addEventListener("me", loadPlayer);

// ---- E-58: STOP, and the pull requests to merge --------------------------------------------------------------------
let merged = [], stop = null;
document.addEventListener("notices", () => { if (board) drawWaiting(); });   // E-63
document.addEventListener("changes", (e) => { merged = e.detail.merges ?? []; if (board) drawWaiting(); });

async function loadStop() {
  try { stop = me() && !me().mustChange ? await api("GET", "/api/stop") : null; } catch { stop = null; }
  drawStop();
}
async function turnStop(which, on) {
  try { stop = await api("POST", "/api/stop", { which, on }); drawStop(); return ""; } catch (e) { drawStop(e.message); return e.message; }
}
function stopButton(which, after) {
  const on = which === "all" ? stop.all : stop.lanes[which], b = el("button", { class: on ? "" : "danger" },
    which === "all" ? (on ? "LET THEM WORK AGAIN" : "STOP EVERYTHING") : on ? "LET THIS CHANNEL WORK AGAIN" : "STOP THIS CHANNEL");
  b.addEventListener("click", async () => { b.disabled = true; const said = await turnStop(which, !on); after?.(said); });   // not inside after?.(): with no `after`, nothing in it is run
  return b;
}
function drawStop(error) {
  const box = $("stop"), lanes = stop ? Object.keys(stop.lanes) : [], admin = me()?.admin;
  box.hidden = !stop?.here || !(admin || stop.all || lanes.length);
  if (box.hidden) return;
  box.classList.toggle("on", !!(stop.all || lanes.length));
  box.replaceChildren(...[
    stop.all ? el("p", {}, el("b", {}, "STOP is on for every channel"), `, ${ago(stop.all)}. No channel is woken, and one at work ends after the step it is on.`)
      : lanes.length ? el("p", {}, el("b", {}, "STOP is on for: "), lanes.join(", ")) : null,
    admin && stopButton("all"), error && el("p", { class: "error", role: "alert" }, error)].filter(Boolean));
}
/** a lane's own STOP, in its modal */
function laneStop(name) {
  const box = el("span", {});
  const paint = (error) => box.replaceChildren(...(stop?.here ? [stopButton(name, paint), error && el("small", { class: "error" }, ` ${error}`)].filter(Boolean) : []));
  paint();
  return box;
}

// ---- E-38: what the tenancies' agents proposed, and what would leave the walls, waiting on a person. Every word DRAFT. ---
let proposed = [];
async function loadProposed() {
  try { proposed = me() && !me().mustChange ? (await api("GET", "/api/tenancies/waiting")).waiting : []; } catch { proposed = []; }
  if (board) drawWaiting();
}
document.addEventListener("me", loadProposed);
async function ruleProposed(row, take, b) {
  b.disabled = true;
  try { await api("POST", "/api/tenancies/waiting", { proposal: row.proposal, take }); await loadProposed(); }
  catch (e) { b.disabled = false; b.after(el("small", { class: "error" }, ` ${e.message}`)); }
}
const proposedRow = (w) => el("li", { class: "pull" },
  el("span", { class: "pull-body" }, el("span", {}, w.outward ? el("b", {}, "LEAVES THE WALLS · ") : "", w.what),
    el("small", { class: "dim" }, `${w.tenancy.title}${w.level.id !== w.tenancy.id ? ` › ${w.level.title}` : ""} · ${{ human: "all human", hybrid: "hybrid", ai: "all AI" }[w.mode] ?? w.mode} · ${w.by.replace(/^(agent|person):/, "")} `,
      w.canRule ? [el("button", { onclick: (e) => ruleProposed(w, true, e.currentTarget) }, "TAKE IT"), " ",
        el("button", { class: "link", onclick: (e) => ruleProposed(w, false, e.currentTarget) }, "DECLINE")] : `· the hat: ${w.hat.replace(/^person:/, "")}`)));

/** E-30: what WAITING ON YOU shows -- all, a decision asked, blocked on you, or one project's */
let waitingFilter = "all";
/** E-80: the site's own tickets that need a decision from whoever is signed in; Redmine's wait on the admins */
let decisions = [];
const notMine = () => !!me() && !me().admin;
const KINDS = [["all", "ALL"], ["decision", "TO DECIDE"], ["blocked", "BLOCKED ON YOU"]];
const PREFIXES = [["T", "THE GAME"], ["C", "THE COMPANION"], ["E", "EUDAIMONIA"], ["B", "BODIES"]];
const passes = (t, f) => f === "all" || (f === "decision" ? /needs decision|awaiting feedback/i.test(t.status) : f === "blocked" ? /blocked/i.test(t.status)
  : t.id.startsWith(f + "-"));

function drawWaiting() {
  // E-63: a ruling being written is kept as it is, while there are rulings to make
  const rulings = standingRows(), old = $("waiting").querySelector(".rulings"), kept = rulings.length && old && writing(old) ? old : null;
  const at = kept?.contains(document.activeElement) ? document.activeElement : null;
  const all = [...(notMine() ? [] : board?.waiting ?? []), ...decisions], merges = notMine() ? [] : merged, w = all.filter((t) => passes(t, waitingFilter)), said = { game: "as chosen in the game", account: "as you chose it", default: "" }[player.from] ?? "";
  $("waiting").replaceChildren(...[
    el("div", { class: "player" }, el("img", { src: `/art/player/${player.player.toLowerCase()}.png`, width: 64, height: 64,
      alt: "", class: "sprite", title: `${player.player}${said ? `, ${said}` : ""}` }),
      el("p", {}, all.length ? el("b", {}, plural(all.length, "ticket waits", "tickets wait"), " on you.") : merges.length || rulings.length || proposed.length ? "No ticket waits on you." : "Nothing waits on you.")),
    all.length > 1 && el("div", { class: "filters", role: "group", "aria-label": "Show" },
      [...KINDS, ...PREFIXES].map(([f, label]) => [f, label, all.filter((t) => passes(t, f)).length])
        .filter(([f, , n]) => f === "all" || n).map(([f, label, n]) =>
          el("button", { class: "chip", "aria-pressed": String(waitingFilter === f), onclick: () => { waitingFilter = f; drawWaiting(); } },
            `${label} ${n}`))),
    // E-63: what the company waits on the user to rule on
    kept ?? (rulings.length ? el("div", { class: "merges rulings" }, el("h4", {}, "TO RULE ON"), el("ul", { class: "pulls" }, rulings)) : null),
    // E-38: the tenancies' proposals, and what would leave their walls
    proposed.length ? el("div", { class: "merges" }, el("h4", {}, "FROM THE TENANCIES"), el("ul", { class: "pulls" }, proposed.map(proposedRow))) : null,
    // E-58: a woken lane's pull requests, reviewed and waiting to be merged
    merges.length ? el("div", { class: "merges" }, el("h4", {}, "TO MERGE"), me()?.admin && el("p", { class: "small" }, el("a", { href: "/ready" }, "READY TO MERGE: every one, and those on the way")), el("ul", { class: "pulls" }, merges.map((p) => el("li", { class: "pull" },
      p.daemon != null ? sprite(p.daemon, 32, "sprite small") : el("span", { class: "sprite small nobody", "aria-hidden": "true" }, "?"),
      el("span", { class: "pull-body" }, el("a", { href: p.url, target: "_blank", rel: "noopener" }, `#${p.number} ${p.subject}`),
        el("small", { class: "dim" }, `${p.title} · channel ${p.lane} · ${[...p.verdicts, ...(p.sign ? [p.sign] : [])].map((x) => `${x.lane}: ${x.verdict}`).join(", ")}${p.only.length ? " · needs you" : ""} `,
          el("button", { class: "link tid", onclick: () => openTicket(p.ticket) }, p.ticket))))))) : null,
    w.length ? el("ul", { class: "tickets" }, w.map((t) => ticketRow(t)))
      : all.length && el("p", { class: "dim small" }, "None of these wait on you.")].filter(Boolean));
  at?.focus();
}

function drawReleases() {
  const list = $("releases");
  if (!releases.length) { list.replaceChildren(el("li", { class: "dim" }, "No release found.")); return; }
  list.replaceChildren(...releases.slice(0, 5).map((r) => el("li", {}, el("button", { class: "release", onclick: () => openRelease(r.name) },
    el("b", {}, r.name), el("small", { class: "dim" }, `${r.date ?? ""}${r.sealed ? " · sealed" : ""}`)))));
  if (releases.length > 5)
    list.append(el("li", {}, el("button", { class: "link", onclick: openAllReleases }, `Every release (${releases.length})`)));
}

// ---- E-31: AGENTS TALKING ------------------------------------------------------------------------------------------
// A lane's agent asks another lane's in the ticket itself ("Requesting Feedback From: @<lane>", DAEMONS FRM/README.md)
// and the other answers there. The widget counts the questions still waiting; its modal lists them (ACTIVE, or ALL),
// two lines a row -- the question beside the asking daemon, the answer beside the answering one -- the ticket's number
// linking to Redmine, and a row opening in full with a back arrow. Read from /api/talk (src/talk.ts). Every word DRAFT.

let talk = { talk: [], active: 0, consults: 0, reviews: 0 }, talkAll = false, talkKind = null;
const laneName = (who, lane) => who?.name ?? (lane ? lane.toUpperCase() : "A SESSION");
const firstLine = (s) => String(s ?? "").replace(/[*_`#>]/g, "").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
// E-103: a consult (DAEMONS tickets.py consult) is a conversation; a review asks Approve or Changes needed; the rest check in
const TALK_KINDS = [["consult", "CONSULTS"], ["review", "REVIEWS"], ["check-in", "CHECK-INS"]];

function drawTalking() {
  const live = talk.talk.filter((t) => t.active), last = live.find((t) => t.kind === "consult") ?? live[0] ?? talk.talk[0] ?? null;
  const consults = talk.consults ?? 0, reviews = talk.reviews ?? 0;
  const says = consults
    ? `${plural(consults, "daemon is consulting", "daemons are consulting")}${reviews ? `, ${plural(reviews, "review waits", "reviews wait")}` : ""}.`
    : `${plural(talk.active, "question waits", "questions wait")} between the channels.`;
  $("talking").replaceChildren(el("button", { class: "talking", onclick: () => openTalk(),
      "aria-label": `${says} See them` },
    el("span", { class: "pair", "aria-hidden": "true" }, sprite(last?.asker.daemon ?? null, 48),
      el("span", { class: `bubble${consults ? " live" : ""}` }, el("i", {}), el("i", {}), el("i", {})),
      sprite(last?.answerer.daemon ?? null, 48)),
    el("span", {}, el("b", { class: "count" }, String(consults || talk.active)), " ", says.replace(/^\d+ /, "")),
    el("small", { class: "dim" }, talk.why ? talk.why : talk.talk.length ? `${talk.talk.length} asked in all · see them`
      : "No channel has asked another anything yet.")));
}

/** the modal's view changes in place: in a FULL VIEW tab the address follows it, so a reload opens the same view */
function showTalk(hash) {
  const d = $("talk");
  if (d.open && d.classList.contains("full")) history.replaceState(null, "", "/dashboard" + hash);
  show("talk", hash);
}

const ticketLink = (t, words) => el("button", { class: "link tid", onclick: () => openTicket(t.ticket) }, words ?? t.ticket);

function openTalk(key) {
  if (key) return openOneTalk(key);
  const rows = talk.talk.filter((t) => talkKind ? t.kind === talkKind : talkAll || t.active);
  const chip = (words, on, pick) => el("button", { class: "chip", "aria-pressed": String(on), onclick: () => { pick(); openTalk(); } }, words);
  const count = (kind) => talk.talk.filter((t) => t.kind === kind).length;
  $("talk-back").hidden = true;
  $("talk-title").textContent = "AGENTS TALKING";
  $("talk-body").replaceChildren(...[
    el("p", { class: "dim small" }, "A channel's daemon asks another's in the ticket itself, and the other answers there. A consult asks the daemon who worked there before."),
    el("div", { class: "filters", role: "group", "aria-label": "Show" },
      chip(`ACTIVE ${talk.active}`, !talkAll && !talkKind, () => { talkAll = false; talkKind = null; }),
      ...TALK_KINDS.map(([kind, words]) => chip(`${words} ${count(kind)}`, talkKind === kind, () => { talkKind = kind; })),
      chip(`ALL ${talk.talk.length}`, talkAll && !talkKind, () => { talkAll = true; talkKind = null; })),
    rows.length ? el("ul", { class: "talks" }, rows.map(talkRow))
      : el("p", { class: "dim" }, talkKind ? "None of these yet." : talkAll ? "No channel has asked another anything yet." : "No question waits between the channels just now.")]);
  showTalk(talkAll && !talkKind ? "#talk=all" : "#talk");
}

/** ●●○: a consult's rounds of three */
const dots = (t) => el("span", { class: "talk-dots", title: `${t.round} of 3 rounds` },
  [1, 2, 3].map((n) => el("i", { class: n <= t.round ? "on" : "" })));

function talkRow(t) {
  const asker = laneName(t.asker, t.from), answerer = laneName(t.answerer, t.to);
  if (t.kind === "consult") {
    const turn = t.turns?.[t.turns.length - 1];
    return el("li", { class: `talk-row consult${t.active ? " active" : ""}${t.settled ? " settled" : ""}` }, ticketLink(t),
      el("button", { class: "talk-lines", onclick: () => openOneTalk(t.key), "aria-label": `${t.ticket}: ${asker} consults ${answerer}` },
        el("span", { class: "line" }, sprite(t.asker.daemon, 32, "sprite small"),
          el("span", { class: "words" }, el("b", {}, `${asker} asks ${answerer}: `), t.topic), dots(t)),
        el("span", { class: "line" }, sprite((turn?.by === "consulted" ? t.answerer : t.asker).daemon, 32, "sprite small"),
          t.settled ? el("span", { class: "words settled-line" }, `Settled: ${t.settled.text}`)
            : el("span", { class: `words${t.answer ? "" : " dim"}` },
                t.answer ? firstLine(t.answer.text.replace(/^\s*\**consulted\**\s*\([^)]*\)\s*/i, "")) : `Waiting for ${answerer} to answer…`))));
  }
  return el("li", { class: `talk-row${t.active ? " active" : ""}` }, ticketLink(t),
    el("button", { class: "talk-lines", onclick: () => openOneTalk(t.key), "aria-label": `${t.ticket}: ${asker} asks ${answerer}` },
      el("span", { class: "line", title: asker }, sprite(t.asker.daemon, 32, "sprite small"),
        el("span", { class: "words" }, firstLine(t.question) || "(its choices only)")),
      el("span", { class: "line", title: answerer }, sprite(t.answerer.daemon, 32, "sprite small"),
        t.answer ? el("span", { class: "words" }, firstLine(t.answer.text))
          : el("span", { class: "words dim" }, t.closed ? "Never answered: the ticket closed." : `Waiting for ${answerer} to answer…`))));
}

function speech(who, lane, verb, at, words, choices = [], side = "", sure = "") {
  return el("article", { class: `speech${side ? ` ${side}` : ""}` }, sprite(who.daemon, 48),
    el("div", {}, el("small", { class: "dim" }, `${laneName(who, lane)}${lane ? ` (channel ${lane})` : ""} ${verb} · ${ago(at)}`,
        sure ? el("span", { class: "sure" }, sure.replace(/\*/g, "")) : null),
      el("div", { class: "md" }, md(words)),
      choices.length ? el("ol", { class: "talk-choices" }, choices.map((c) => el("li", {}, inline(c)))) : null));
}

/** a ticket id opens its page here; a repo@sha its commit on GitHub */
const REPOS = { DAEMONS: "DAEMONS", engineGba: "pokefirered-daemons", companion: "daemons-companion", eudaimonia: "daemons-eudaimonia",
                embodied: "daemons-embodied", tiiny: "the-tiiny-daemons", praxis: "daemons-praxis" };
function source(s) {
  const at = s.indexOf("@");
  if (at < 0) return el("button", { class: "link", onclick: () => openTicket(s) }, s);
  const repo = s.slice(0, at), sha = s.slice(at + 1);
  return el("a", { href: `https://github.com/CodeMusic/${REPOS[repo] ?? repo}/commit/${sha}`, target: "_blank", rel: "noopener" }, s);
}
const card = (title, items, none) => el("section", { class: "consult-card" }, el("h3", {}, title),
  items.length ? el("p", {}, ...items.flatMap((s, k) => (k ? [", ", source(s)] : [source(s)]))) : el("p", { class: "dim small" }, none));

function openOneTalk(key) {
  const t = talk.talk.find((x) => x.key === key);
  $("talk-back").hidden = false;
  if (!t) {
    $("talk-title").textContent = "AGENTS TALKING";
    $("talk-body").replaceChildren(el("p", { class: "dim" }, `No question ${key} here: it may be older than the newest ${talk.talk.length}.`));
  } else if (t.kind === "consult") {
    $("talk-title").textContent = `${t.ticket} · CONSULT · ${t.status.toUpperCase()}`;
    $("talk-body").replaceChildren(...[
      el("h2", { class: "ticket-title" }, inline(t.topic)),
      el("p", { class: "dim small" }, inline(t.title), " · ", ticketLink(t, "Open the ticket"), " · ",
        el("button", { class: "link", onclick: () => openTicket(t.ticket) }, "its page here"), " · ", dots(t)),
      el("div", { class: "consult-cards" }, card("What it brought", t.brought ?? [], "Nothing named."),
        card("What it was shown", t.shown ?? [], t.answer ? "Its answer named nothing." : "Not answered yet.")),
      ...(t.turns ?? []).map((u) => u.by === "asker"
        ? speech(t.asker, t.from, /^Settled:/.test(u.text) ? "settles it" : "asks", u.at, u.text)
        : speech(t.answerer, t.to, "answers", u.at, u.text, [], "right", u.sure ?? "")),
      t.settled ? null : el("p", { class: "dim talk-wait" }, sprite((t.answer ? t.asker : t.answerer).daemon, 32, "sprite small"),
        t.closed ? " The ticket closed before it settled."
          : t.answer ? ` ${laneName(t.asker, t.from)} asks again, or settles it.` : ` Waiting for ${laneName(t.answerer, t.to)} to answer.`)]);
  } else {
    $("talk-title").textContent = `${t.ticket} · ${t.status.toUpperCase()}`;
    $("talk-body").replaceChildren(...[
      el("h2", { class: "ticket-title" }, inline(t.title)),
      el("p", { class: "dim small" }, ticketLink(t, "Open the ticket"), " · ",
        el("button", { class: "link", onclick: () => openTicket(t.ticket) }, "its page here")),
      speech(t.asker, t.from, "asks", t.asked, t.question, t.choices),
      t.answer ? speech(t.answerer, t.to, "answers", t.answer.at, t.answer.text)
        : el("p", { class: "dim talk-wait" }, sprite(t.answerer.daemon, 32, "sprite small"),
            t.closed ? " Never answered: the ticket closed." : ` Waiting for ${laneName(t.answerer, t.to)} to answer.`)]);
  }
  showTalk(`#talk=${encodeURIComponent(key)}`);
}
$("talk-back").addEventListener("click", () => openTalk());

// ---- the modals ----------------------------------------------------------------------------------------------------

function show(id, hash) {
  const d = $(id);
  d.classList.toggle("full", location.hash === hash);
  $(`${id}-full`).href = "/dashboard" + hash;
  if (!d.open) d.showModal();
}
for (const id of ["lane", "ticket", "release", "talk"])
  $(id).addEventListener("close", () => { if (location.hash) history.replaceState(null, "", location.pathname); $(id).classList.remove("full"); });
// E-29: a lane's modal closed while its daemon spoke from it: quiet, and its words go with it
$("lane").addEventListener("close", () => { if (voice && voice.depth !== "home") hush(); $("lane-said").hidden = true; });

/** A lane's own page (E-6, the user 2026-11-21 by multiple choice): the daemon employee's profile, its work, its ARETE
 *  and its history. It opens at once from the board's tile, then fills from /api/lane/<lane>. Every word DRAFT. */
async function openLane(name) {
  const l = board?.lanes.find((x) => x.lane === name);
  if (!l && !board) return;
  const head = (v) => {
    // the admin changes a lane's daemon by clicking it -- or its ? -- right where it is drawn (the user, 2026-11-23)
    const pick = me()?.admin && !me()?.mustChange && l
      ? el("button", { class: "sprite-pick", title: "Choose this channel's daemon", "aria-label": `Choose the ${name} channel's daemon`,
                       onclick: () => giveDaemon(l) }, sprite(v.daemon, 96))
      : sprite(v.daemon, 96);
    // E-29: the modal's depth, or the full view's when it fills the tab
    $("lane-scene").replaceChildren(el("span", { class: "speak-spot" }, el("span", { class: `lane-state ${whereIs(v).cls}` }, sceneOf(whereIs(v).state, pick, "scene big")),
      v.daemon != null ? speakButton(name, v.daemonName ?? name, v.daemon, () => ($("lane").classList.contains("full") ? "full" : "modal")) : null));
    $("lane").dataset.speaks = name;
    paintVoices();
    $("lane-title").textContent = (v.nickname ? `${v.nickname}, ${v.daemonName}` : v.daemonName ?? v.lane).toUpperCase();
    const w = whereIs(v);
    $("lane-line").textContent = [`The ${v.lane} channel`, v.presence && `${w.word}${w.when}`, v.since && `on the tickets since ${day(v.since)}`, v.last && `last moved ${ago(v.last)}`,
      v.stale && "the tickets can't be reached: as they last stood"].filter(Boolean).join(" · ");
  };
  if (l) head(l);
  $("lane-body").replaceChildren(el("p", { class: "dim" }, "Reading its page…"));
  const admin = me()?.admin && !me()?.mustChange;
  $("lane-admin").hidden = !admin || !l;
  if (admin && l) {
    $("lane-admin").replaceChildren(el("button", { onclick: () => giveDaemon(l) }, l.account ? "ANOTHER DAEMON FOR IT" : "GIVE IT A DAEMON"), el("button", { onclick: () => settingsOf(l.lane) }, "ITS SETTINGS"),
      el("small", { class: "dim" }, l.account ? ` Its agent account, ${l.lane}, carries it.` : ` An agent account called ${l.lane} is made to carry it.`), laneStop(l.lane));
  }
  show("lane", `#lane=${name}`);
  let v;
  try { ({ lane: v } = await api("GET", `/api/lane/${encodeURIComponent(name)}`)); }
  catch (e) { $("lane-body").replaceChildren(el("p", { class: "error" }, e.message)); return; }
  head({ ...v, last: l?.last });
  const section = (title, list, empty, extra) => [el("h3", {}, title),
    list.length ? el("ul", { class: "tickets" }, list.map((t) => ticketRow(t, extra?.(t)))) : el("p", { class: "dim" }, empty)];
  const projects = el("div", { class: "staff-projects" }, ...v.projects.map((p) => {
    const all = p.open + p.closed, pc = all ? Math.round((100 * p.closed) / all) : 0;
    const bar = el("span", { class: "bar", role: "img", "aria-label": `${pc}% of its tickets here closed` }, el("span", {}));
    bar.firstChild.style.width = `${pc}%`;
    return el("div", { class: "project" }, el("b", {}, p.name), bar,
      el("small", { class: "dim" }, `${p.closed} done · ${p.open} open${p.working ? ` · ${p.working} in progress` : ""}`));
  }));
  const ar = v.arete;
  const arete = el("div", { class: "arete" },
    el("p", { class: "arete-sum" }, el("b", {}, String(ar.total)), el("span", {}, " ARETE"),
      el("small", { class: "dim" }, ` · ${ar.week} this week · from ${plural(ar.tickets, "ticket")} finished`)),
    el("p", { class: "dim small" }, "A job finished earns 5, a fix 3, paid once and never taken back. Counted from the tickets until PRAXIS keeps its own ledger."),
    ar.ledger.length ? el("ul", { class: "ledger" }, ar.ledger.map((t) => el("li", {}, el("button", { class: "link", onclick: () => openTicket(t.id), title: t.title }, t.id),
        el("span", { class: "ttl dim" }, t.title), el("b", { class: "pts" }, `+${t.points}`), el("small", { class: "dim" }, day(t.closed)))))
      : el("p", { class: "dim" }, "Nothing finished yet: nothing earned, and nothing lost."));
  const history = v.history.length ? el("ol", { class: "history" }, v.history.map((h) => el("li", {},
    el("small", { class: "dim" }, `${ago(h.at)} · `, el("button", { class: "link", onclick: () => openTicket(h.ticket) }, h.ticket), ` ${h.title}`),
    el("div", { class: "md" }, md(h.text.length > 600 ? h.text.slice(0, 600) + "…" : h.text)))))
    : el("p", { class: "dim" }, "It has written nothing on its tickets yet.");
  $("lane-body").replaceChildren(el("div", { class: "staff" },
    el("section", { class: "staff-side" }, el("h3", {}, "WHERE IT WORKS"),
      v.projects.length ? projects : el("p", { class: "dim" }, "No ticket has been given to it yet."),
      el("h3", {}, "ITS ARETE"), arete, admin && me().kind === "person" ? ladder(name) : null),
    el("section", { class: "staff-main" },
      ...inMind(v.mind, name),
      ...section("AT WORK", v.working, "Nothing in progress: it is asleep."),
      ...section("NEXT", v.next, "Nothing ready for it."),
      ...(v.waiting.length ? section("WAITING", v.waiting, "") : []),
      ...section("LATELY DONE", v.done, "Nothing finished yet.", (t) => el("span", { class: "tag" }, `CLOSED ${day(t.closed).toUpperCase()}`)),
      el("h3", {}, "ITS HISTORY"), history)));
}

/** a channel's own page in the company's SETTINGS, over this one */
async function settingsOf(lane) {
  const { org } = await api("GET", "/api/company"), at = org.bands.flatMap((b) => b.fields.filter((f) => f.lanes.some((x) => x.lane === lane)).map((f) => ({ band: b.id, field: f.id })))[0];
  await (await import("./company.js")).openCompany({ tab: "bands", ...at, ...(at ? { lane } : {}) });
}

/** The admin picks a lane's daemon, TEMP or not, and its nickname (E-149, as in SETTINGS); the lane's agent account is made
 *  if there is none yet, and that one is no stand-in until it is there. */
async function giveDaemon(l) {
  try {
    const { org } = await api("GET", "/api/company"), its = org.bands.flatMap((b) => b.fields.flatMap((f) => f.lanes)).find((x) => x.lane === l.lane);
    const p = await pickDaemon({ title: `A DAEMON FOR THE ${l.lane.toUpperCase()} CHANNEL`, chosen: l.daemon, blocked: forChannel(org, l.lane),   // E-155
      ...(l.account ? { temp: its?.temp ?? false, nicknames: org.nicknames, none: "NO DAEMON" } : {}) });
    if (!p) return;
    if (l.account) await api("POST", "/api/company", { do: "assign", lane: l.lane, daemon: p.daemon, temp: p.temp, ...(p.nickname === null ? {} : { nickname: p.nickname }) });
    else {
      const r = await api("POST", "/api/accounts", { name: l.lane, kind: "agent", avatar: p.daemon });
      showSecret(r.account, r.secret);
    }
  } catch (e) { return void await tell("IT IS AS IT WAS", e.message); }
  await load();
  openLane(l.lane);
}

/** E-30: what a waiting ticket asks, readable by anyone -- the question and its choices -- above the answer */
function question(t) {
  if (!t.question && !t.choices.length) return null;
  return el("section", { class: "question" }, el("h3", {}, "THE QUESTION"),
    t.question ? el("div", { class: "md" }, md(t.question)) : null,
    t.choices.length ? el("ol", { class: "question-choices" }, t.choices.map((c) => el("li", {}, inline(c)))) : null);
}

const KEPT = "Your answer is kept here. PRAXIS can't be reached just now, so it is tried again every minute until it is on the ticket.";   // E-52, DRAFT
/** A waiting ticket's answer: its choices as buttons, OTHER, the user's own words, and whether it still waits on them. */
function answerForm(t) {
  const who = me();
  if (!t.answerable) return el("p", { class: "dim small" }, "Answering is off here: this site has no key to answer with.");
  if (!who) return el("div", { class: "answer" }, el("h3", {}, "YOUR ANSWER"),
    el("p", { class: "dim" }, "It waits on you. Sign in to answer it here. ",
       el("button", { class: "link", onclick: () => $("signin-open").click() }, "Sign in")));
  if (!who.admin || who.mustChange) return null;
  if (t.kept) return el("p", { class: "answered" }, KEPT);   // E-52
  let chosen = null;
  const choices = el("div", { class: "choices", role: "group", "aria-label": "Its choices" }, t.choices.map((c) =>
    el("button", { type: "button", class: "choice-btn", "aria-pressed": "false", "data-c": c, onclick: () => {
      chosen = chosen === c ? null : c;
      for (const b of choices.children) b.setAttribute("aria-pressed", String(b.dataset.c === chosen));
    } }, inline(c))),
    // E-30: OTHER -- none of these: the answer is in your own words
    el("button", { type: "button", class: "choice-btn other", "aria-pressed": "false", "data-c": "", onclick: (ev) => {
      chosen = null;
      for (const b of choices.children) b.setAttribute("aria-pressed", String(b === ev.currentTarget));
      form.text.focus();
    } }, "OTHER"));
  const form = el("form", { class: "answer" },
    el("h3", {}, "YOUR ANSWER"),
    t.choices.length ? choices : null,
    el("label", {}, t.choices.length ? "In your own words, if you like" : "In your own words",
       el("textarea", { name: "text", rows: 4, maxlength: 4000 })),
    el("label", { class: "check" }, el("input", { type: "checkbox", name: "keep" }), "It still waits on me (a note only)"),
    el("p", { class: "error", role: "alert" }),
    el("div", { class: "actions" }, el("button", { class: "primary" }, "ANSWER")));
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const b = form.querySelector("button.primary"), err = form.querySelector(".error");
    err.textContent = "";
    if (!chosen && !form.text.value.trim()) { err.textContent = t.choices.length ? "Choose one, or write your answer." : "Write your answer."; return; }
    b.disabled = true;
    try {
      const r = await api("POST", `/api/ticket/${encodeURIComponent(t.id)}/answer`, { text: form.text.value, choice: chosen, keep: form.keep.checked });
      if (r.kept) { form.replaceWith(el("p", { class: "answered" }, KEPT)); return; }
      form.replaceWith(el("p", { class: "answered" }, (form.keep.checked ? "Your note is on it. It still waits on you."
        : `Answered. It is back with its channel, ${r.status}.`) + (r.behind ? " The board can't show it yet: it will when it next reads the tickets." : "")));
      await load();
      if (r.behind) return;   // what it would show again is from before the answer
      setTimeout(() => { if ($("ticket").open && shown === t.id) openTicket(t.id); }, 1200);
    } catch (e) { err.textContent = e.message; b.disabled = false; }
  });
  return form;
}

/** E-57: while only tickets opted in are woken, each has its own tick (an admin's) */
function optIn(id) {
  const box = el("p", {});
  if (me()?.admin && !me().mustChange) api("GET", "/api/metronome").then((m) => {
    if (m.lanes !== "manual") return;
    const err = el("small", { class: "error" });
    box.replaceChildren(el("label", { class: "check" }, el("input", { type: "checkbox", checked: m.tickets.includes(id), onchange: async (e) => {
      err.textContent = "";
      try { await api("POST", "/api/metronome", { ticket: id, on: e.target.checked }); } catch (x) { e.target.checked = !e.target.checked; err.textContent = x.message; }
    } }), " Its channel may be woken for it with nobody watching"), err);
  }).catch(() => {});
  return box;
}

let shown = null;   // the ticket the modal shows
/** A ticket's page (E-10): read from PRAXIS (/api/item) -- every field and note, its links and its history -- and, for a
 *  mirrored one waiting on the user, Redmine's answer form beside it (/api/ticket). A ticket of a space of your own is
 *  changed here: its state, lane, priority and order at once, its title and words by EDIT, a note at a time. */
async function openTicket(id) {
  shown = id;
  $("ticket-title").textContent = id;
  $("ticket-body").replaceChildren(el("p", { class: "dim" }, "Reading it…"));
  show("ticket", `#ticket=${id}`);
  const mirroredId = /^[TCEB]-[0-9]+$/.test(id);
  const [ir, tr] = await Promise.allSettled([api("GET", `/api/item/${encodeURIComponent(id)}`),
    mirroredId ? api("GET", `/api/ticket/${encodeURIComponent(id)}`) : Promise.reject(new Error(`No ticket ${id} here.`))]);
  if (shown !== id) return;
  const t = tr.status === "fulfilled" ? tr.value.ticket : null;
  if (ir.status === "fulfilled") return drawItem(ir.value.item, ir.value.canEdit, t);
  if (t) return drawTicket(t);
  $("ticket-body").replaceChildren(el("p", { class: "error" }, (ir.reason ?? tr.reason).message));
}

/** a field's words; T-896: its pull requests as links */
const fieldValue = (f) => f.name !== "Pull request" ? md(f.value) : f.value.split("\n").map((u) => {
  const m = /^https:\/\/github\.com\/[\w.-]+\/([\w.-]+)\/pull\/(\d+)$/.exec(u.trim());
  return el("div", {}, m ? el("a", { href: m[0], target: "_blank", rel: "noopener" }, `${m[1]} #${m[2]}`) : u);
});

/** the tickets' own view of one, while this site's PRAXIS has not taken it yet */
function drawTicket(t) {
  $("ticket-title").textContent = `${t.id} · ${t.status.toUpperCase()}`;
  $("ticket-body").replaceChildren(...[
    el("h2", { class: "ticket-title" }, inline(t.title)),
    el("p", { class: "dim small" }, [t.lane ? `channel ${t.lane}` : "no channel", `updated ${ago(t.updated)}`, t.closed && `closed ${day(t.closed)}`]
      .filter(Boolean).join(" · ")),
    el("div", { class: "md" }, md(t.description)),
    t.fields.length ? el("dl", { class: "fields" }, t.fields.flatMap((f) => [el("dt", {}, f.name.toUpperCase()), el("dd", {}, fieldValue(f))])) : null,
    t.waiting ? question(t) : null,
    t.waiting ? answerForm(t) : null,
    t.notes.length ? el("h3", {}, "LATEST NOTES") : null,
    ...t.notes.map((n) => el("article", { class: "note" }, el("small", { class: "dim" }, `${n.by} · ${ago(n.at)}`), el("div", { class: "md" }, md(n.text))))]
    .filter(Boolean));
}

function drawItem(it, canEdit, t) {
  if (it.kind === "initiative") {   // INITIATIVES: their own page
    $("ticket-title").textContent = `${it.id} · INITIATIVE · ${it.status.toUpperCase()}`;
    return drawInitiative($("ticket-body"), it, canEdit, openTicket, (item, can) => { if (shown === it.id) drawItem(item, can, null); });
  }
  const change = async (body, msg) => {
    try {
      const r = await api("POST", `/api/item/${encodeURIComponent(it.id)}`, body);
      document.dispatchEvent(new CustomEvent("spaces-changed"));
      if (shown === it.id) drawItem(r.item, r.canEdit, null);
    } catch (e) { if (msg) msg.textContent = e.message; else alert(e.message); }
  };
  $("ticket-title").textContent = `${it.id} · ${it.status.toUpperCase()}`;
  const serves = it.initiative && el("p", { class: "small serves" }, "Serves ",
    el("button", { class: "link", onclick: () => openTicket(it.initiative.id) }, `${it.initiative.id} ${it.initiative.title}`));
  const meta = el("p", { class: "dim small" }, [it.spaceTitle, it.lane ? `channel ${it.lane}` : "no channel",
    it.priority && it.priority !== "Normal" && it.priority.toLowerCase(), it.order != null && `order ${it.order}`,
    `opened ${day(it.opened)} by ${it.by}`, `updated ${ago(it.updated)}`, it.closedAt && `closed ${day(it.closedAt)}`,
    it.arete && `${it.arete} ARETE paid`].filter(Boolean).join(" · "));
  const err = el("p", { class: "error", role: "alert" });

  // the title and its words: read, or with EDIT, written
  const title = el("h2", { class: "ticket-title" }, inline(it.title));
  const words = el("div", { class: "md" }, it.description ? md(it.description) : el("p", { class: "dim" }, "No words yet."));
  const edit = canEdit && el("button", { class: "link", onclick: () => {
    const ti = el("input", { value: it.title, maxlength: 200, "aria-label": "Its title" });
    const de = el("textarea", { rows: 8, "aria-label": "What it is" }, it.description);
    const save = el("button", { class: "primary", onclick: async () => {
      save.disabled = true;
      if (ti.value.trim() !== it.title) await change({ action: "set", field: "title", value: ti.value }, err);
      if (de.value !== it.description) await change({ action: "set", field: "description", value: de.value }, err);
      if (ti.value.trim() === it.title && de.value === it.description) drawItem(it, canEdit, t);
    } }, "SAVE");
    title.replaceWith(el("div", { class: "edit-words" }, ti, de, el("div", { class: "actions" },
      el("button", { onclick: () => drawItem(it, canEdit, t) }, "NOT NOW"), save)));
    words.remove(); edit.remove();
  } }, "EDIT");

  // its state, lane, priority and order: each changed the moment it is picked
  const controls = canEdit && el("div", { class: "controls" },
    el("label", {}, "State ", el("select", { onchange: (e) => change({ action: "state", state: e.target.value }, err) },
      it.states.map((s) => el("option", { value: s.name, selected: s.name === it.state }, s.title)))),
    el("label", {}, "Channel ", el("input", { value: it.lane ?? "", list: "ticket-lanes", size: 10,
      onchange: (e) => change({ action: "set", field: "lane", value: e.target.value }, err) })),
    el("label", {}, "Priority ", el("select", { onchange: (e) => change({ action: "set", field: "priority", value: e.target.value }, err) },
      ["Low", "Normal", "High", "Urgent"].map((p) => el("option", { value: p, selected: p === (it.priority ?? "Normal") }, p)))),
    el("label", {}, "Order ", el("input", { type: "number", step: "any", value: it.order ?? "", size: 5,
      onchange: (e) => change({ action: "set", field: "order", value: e.target.value }, err) })),
    el("datalist", { id: "ticket-lanes" }, (board?.lanes ?? []).map((l) => el("option", { value: l.lane }))),
    (it.initiatives?.length || it.initiative) && el("label", {}, "Initiative ", el("select", { onchange: (e) => change({ action: "initiative", value: e.target.value }, err) },
      el("option", { value: "" }, "none"), (it.initiatives ?? []).map((i) => el("option", { value: i.id, selected: i.id === it.initiative?.id }, `${i.id} ${i.title}`)))));

  const fields = it.fields.filter((f) => f.value.trim() && f.value !== "(empty)");
  const links = it.links.length && el("ul", { class: "links" }, it.links.map((l) => el("li", {},
    el("span", { class: "dim" }, l.toward ? `${l.type} ` : `${l.type === "follows" ? "followed by" : l.type === "blocks" ? "blocked by"
      : l.type === "made-from" ? "made into" : l.type} `),
    el("button", { class: "link", onclick: () => openTicket(l.to) }, l.to))));
  const noteForm = canEdit && (() => {
    const f = el("form", { class: "note-form" }, el("textarea", { name: "text", rows: 3, "aria-label": "A note", placeholder: "A note: what moved, what you found" }),
      el("div", { class: "actions" }, el("button", { class: "primary" }, "ADD THE NOTE")));
    f.addEventListener("submit", (e) => { e.preventDefault(); f.querySelector("button").disabled = true; change({ action: "note", text: f.elements.text.value }, err); });
    return f;
  })();
  // E-80: a decision waits on whoever made the ticket; and it is theirs, or an admin's, to delete
  const decide = canEdit && it.state === "needs-decision" && (() => {
    const f = el("form", { class: "answer" }, el("h3", {}, "YOUR ANSWER"), el("label", {}, "It needs a decision. In your own words",
      el("textarea", { name: "text", rows: 4, maxlength: 4000 })), el("div", { class: "actions" }, el("button", { class: "primary" }, "ANSWER")));
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const b = f.querySelector("button");
      b.disabled = true;
      await change({ action: "answer", text: f.elements.text.value }, err);
      b.disabled = false;
    });
    return f;
  })();
  const gone = canEdit && el("p", {}, el("button", { class: "link", onclick: async () => {
    if (!confirm(`Delete ${it.id}? It leaves every list.`)) return;
    try {
      await api("POST", `/api/item/${encodeURIComponent(it.id)}`, { action: "delete" });
      $("ticket").close();
      document.dispatchEvent(new CustomEvent("spaces-changed"));
    } catch (e) { err.textContent = e.message; }
  } }, "DELETE IT"));
  const notes = [...it.notes].reverse();
  $("ticket-body").replaceChildren(...[
    title, meta, it.mirrored && !it.closed ? placeBox(it.id, () => { document.dispatchEvent(new CustomEvent("spaces-changed")); void load(); if (shown === it.id) openTicket(it.id); }) : null,
    it.mirrored ? ladderBox(it.id, () => { document.dispatchEvent(new CustomEvent("spaces-changed")); void load(); if (shown === it.id) openTicket(it.id); }) : null,
    it.mirrored && t ? tiesBox(t, it.links, openTicket, () => { document.dispatchEvent(new CustomEvent("spaces-changed")); void load(); if (shown === it.id) openTicket(it.id); }) : null,
    it.mirrored && t ? stateBox(t, () => { document.dispatchEvent(new CustomEvent("spaces-changed")); void load(); if (shown === it.id) openTicket(it.id); }) : null,
    serves, controls, edit, words, err, decide,
    fields.length ? el("dl", { class: "fields" }, fields.flatMap((f) => [el("dt", {}, f.name.toUpperCase()), el("dd", {}, fieldValue(f))])) : null,
    t?.waiting ? question(t) : null,
    t?.waiting ? answerForm(t) : null,
    it.mirrored && !it.closed ? optIn(it.id) : null,
    ...(t?.ties ? [] : [links && el("h3", {}, "LINKED"), links]),
    (notes.length || noteForm) && el("h3", {}, `NOTES${notes.length ? ` (${notes.length})` : ""}`), noteForm,
    ...notes.map((n) => el("article", { class: "note" }, el("small", { class: "dim" }, `${n.by} · ${ago(n.at)}`), el("div", { class: "md" }, md(n.text)))),
    it.history.length && el("details", { class: "changes" }, el("summary", {}, `ITS HISTORY (${it.history.length})`),
      el("ol", {}, [...it.history].reverse().map((h) => el("li", {}, el("small", { class: "dim" }, `${day(h.at)} · ${h.by} `), h.what)))),
    gone, it.mirrored && el("p", { class: "dim small" }, "PRAXIS keeps it: its channel writes its notes and its status with tools/tickets.py.")]
    .filter(Boolean));
}

async function openRelease(name) {
  $("release-title").textContent = name;
  $("release-body").replaceChildren(el("p", { class: "dim" }, "Reading it…"));
  show("release", `#release=${name}`);
  try {
    const { release: r, text } = await api("GET", `/api/release/${encodeURIComponent(name)}`);
    $("release-title").textContent = `${r.name}${r.sealed ? " · SEALED" : ""}`;
    $("release-body").replaceChildren(
      el("p", { class: "dim small" }, [r.date, r.editions.join(" and ")].filter(Boolean).join(" · ")),
      text ? el("div", { class: "md notes" }, md(text))
        : r.pdf ? el("p", {}, "Its group is sealed: every release under it is in one PDF. ",
                     el("a", { href: `/release/${encodeURIComponent(r.name)}/notes.pdf`, target: "_blank", rel: "noopener" }, "Open the notes ↗"))
        : el("p", { class: "dim" }, "It has no notes."));
  } catch (e) {
    $("release-body").replaceChildren(el("p", { class: "error" }, e.message));
  }
}

function openAllReleases() {
  $("release-title").textContent = "EVERY RELEASE";
  $("release-body").replaceChildren(el("ul", { class: "tickets" }, releases.map((r) => el("li", {},
    el("button", { class: "ticket", onclick: () => openRelease(r.name) }, el("span", { class: "tid" }, r.name),
      el("span", { class: "ttl dim" }, `${r.date ?? ""}${r.sealed ? " · sealed" : ""}`))))));
  show("release", "#releases");
}

// ---- reading, now and every minute ---------------------------------------------------------------------------------

async function load() {
  const [b, r, k] = await Promise.allSettled([api("GET", "/api/board"), api("GET", "/api/releases"), api("GET", "/api/talk")]);
  if (b.status === "fulfilled") { board = b.value.board; why = b.value.why ?? ""; }
  else if (!board) why = b.reason.message;
  if (r.status === "fulfilled") releases = r.value.releases;
  if (k.status === "fulfilled") talk = k.value;
  draw();
  drawTalking();
  void loadStop();
  void loadDecisions();
  void loadMinds();
}

/** E-80: the decisions that wait on whoever is signed in */
async function loadDecisions() {
  let now = [];
  if (me() && !me().mustChange) try { now = (await api("GET", "/api/waiting")).waiting; } catch { /* a host, or nobody */ }
  decisions = now;
  if (board) drawWaiting();
}
document.addEventListener("spaces-changed", loadDecisions);

function fromHash() {
  if (location.hash === "#talk" || location.hash === "#talk=all") { talkAll = location.hash === "#talk=all"; talkKind = null; openTalk(); return; }
  const m = /^#(ticket|release|lane|talk)=(.+)$/.exec(location.hash);
  if (!m) { if (location.hash === "#releases") openAllReleases(); return; }
  const v = decodeURIComponent(m[2]);
  if (m[1] === "ticket") openTicket(v); else if (m[1] === "release") openRelease(v); else if (m[1] === "talk") openTalk(v); else openLane(v);
}

draw();   // "Reading the tickets…" while the first read (a few seconds of Redmine) is under way
loadPlayer();   // E-8
await load();
fromHash();
addEventListener("hashchange", fromHash);
setInterval(() => { if (document.visibilityState === "visible") load().catch(() => {}); }, REFRESH_MS);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && board && Date.now() - new Date(board.at) > REFRESH_MS) load(); });
document.addEventListener("me", () => { decisions = []; minds = null; void loadDecisions(); void loadStop(); void loadMinds(); draw(); if ($("ticket").open && shown) openTicket(shown);
  if ($("lane").open && $("lane").dataset.speaks) void openLane($("lane").dataset.speaks); });   // signed in: the answer appears, and a channel's buttons
document.addEventListener("open-ticket", (e) => openTicket(e.detail));   // from THE SPACES (spaces.js)
