// E-93 (CEREMONIES, docs/superpowers/specs/2026-12-13-ceremonies-design.md section 4): THE SYNCUP PLAYER. A Field's
// SyncUp as DAEMONS' tools/syncup.py wrote it: the seats round the table clockwise from the Resolution Conductor, each
// daemon's report in its own voice with its words beneath, then the hands raised at it, each exchange up to three rounds
// or PARKED. RAISE HAND is yours: it stamps the moment, and the daemon speaking answers you live (src/speak.ts). Every word DRAFT.
import { api, el } from "./ui.js";

const ROUND = 7, ROUNDS = 3;   // ROUNDS: a raised hand's talk, then it is parked (E-94)
let colours = null;
export async function dayColours() {
  if (!colours) colours = fetch("/week.json").then((r) => r.json()).then((w) => w.days.map((d) => d.colour)).catch(() => []);
  return colours;
}
export const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
// the page's policy takes no style attribute, so a colour or a place is set through the element's own style (CSSOM)
const styled = (node, props) => { for (const [k, v] of Object.entries(props)) node.style.setProperty(k, v); return node; };
export function dayTile(day, cs) {
  const t = el("span", { class: "day-tile" }, `${day} ${DAYS[day] ?? ""}`);
  return cs[day] ? styled(t, { "--day": cs[day] }) : t;
}

const words = (t) => t.split(/\s+/).length;
const face = (seat, size = 48) => (seat.sprite != null ? el("img", { class: "sprite", src: `/sprite/${seat.sprite}.png`, width: size, height: size, alt: "" })
  : el("span", { class: "sprite nobody", "aria-hidden": "true" }, "?"));
const who = (seat) => (seat.daemon ?? seat.lane).toUpperCase();

/** the player, drawn into `box`; `back` returns to the list. Returns a function that stops it. */
export function player(box, s, ids, back) {
  // E-101: an ad-hoc meeting plays here too, its voices under /api/adhoc/
  const base = ids.adhoc ? `/api/adhoc/${encodeURIComponent(ids.cycle)}/` : `/api/syncup/${encodeURIComponent(ids.cycle)}/${encodeURIComponent(ids.field)}/`;
  const what = ids.adhoc ? "meeting" : "SyncUp";
  const steps = [];
  for (const seat of s.seats) {
    steps.push({ seat, lines: seat.lines, audio: seat.audio, label: `${who(seat)} reports` });
    s.hands.forEach((h, k) => {
      if (h.presenter !== seat.lane) return;
      steps.push({ seat, hand: h, k, lines: h.rounds.flat(), audio: h.audio, label: h.caller ? `${h.by} asks: ${h.why}` : `${h.by.toUpperCase()}'s hand: ${h.kind}` });
    });
  }
  let at = -1, line = -1, playing = false, timer = null, sound = null, mine = [], talk = [];
  const seatOf = (lane) => s.seats.find((x) => x.lane === lane);

  const table = el("div", { class: "table-ring", role: "list", "aria-label": "The seats, clockwise" });
  const sub = el("p", { class: "subtitle", "aria-live": "polite" }, "Press PLAY.");
  const play = el("button", { class: "chip" }, "PLAY");
  const hand = el("button", { class: "chip hand-up", disabled: true, title: "Ask the daemon speaking about its report" }, "✋ RAISE HAND");
  const queue = el("ol", { class: "queue" });
  const ask = el("form", { class: "ask-hand", hidden: true });
  const q = el("input", { type: "text", maxlength: "600", placeholder: "Your question", "aria-label": "Your question" });
  const said = el("div", { class: "small" });
  ask.append(q, el("button", { class: "chip" }, "ASK"), el("button", { class: "link", type: "button", onclick: () => { ask.hidden = true; go(); } }, `Back to the ${what}`), said);

  function drawTable() {
    const n = s.seats.length, cur = steps[at];
    table.replaceChildren(...s.seats.map((seat, i) => {
      const a = (-90 + (i * 360) / n) * (Math.PI / 180);
      const raised = s.hands.filter((h) => h.presenter === (cur?.seat.lane) && h.by === seat.lane).length > 0;
      return styled(el("div", { role: "listitem", class: `seat${cur?.seat === seat && !cur.hand ? " speaking" : ""}${cur?.hand && (cur.hand.by === seat.lane || cur.hand.presenter === seat.lane) ? " speaking" : ""}` },
        face(seat), el("b", {}, who(seat)), el("small", { class: "dim" }, seat.lane + (seat.conductor ? " · CONDUCTOR" : "")),
        raised ? el("span", { class: "hand", title: "hand raised" }, "✋") : ""), { left: `${50 + 40 * Math.cos(a)}%`, top: `${50 + 40 * Math.sin(a)}%` });
    }), el("div", { class: "table-mid" }, el("b", {}, ids.field.toUpperCase()), el("small", { class: "dim" }, cur ? cur.label : "")));
  }
  function drawQueue() {
    const all = [...s.hands.map((h) => ({ by: h.by, at: h.presenter, kind: h.kind, why: h.why, parked: h.parked, consult: h.consult })), ...mine];
    // E-94: a parked talk between two daemons went on as a CONSULT in its ticket (AGENTS TALKING shows it)
    const went = (h) => (h.consult ? el("a", { class: "parked", href: `/dashboard#talk`, title: `A consult in ${h.consult}` }, `PARKED → CONSULT ${h.consult}`)
      : el("span", { class: "parked" }, "PARKED"));
    queue.replaceChildren(...(all.length ? all.map((h) => el("li", {}, el("b", {}, h.by.toUpperCase()), ` at ${h.at.toUpperCase()} `,
      el("span", { class: "chip-small" }, h.kind), h.parked ? went(h) : "", h.why ? el("small", { class: "dim" }, h.why) : ""))
      : [el("li", { class: "dim" }, "No hands raised.")]));
  }
  function show(text, speaker) {
    sub.replaceChildren(speaker ? el("b", {}, `${(seatOf(speaker)?.daemon ?? speaker).toUpperCase()}: `) : "", text);
  }
  function stop() { clearTimeout(timer); timer = null; if (sound) { sound.pause(); sound = null; } }
  function next() {
    stop();
    at++; line = -1;
    if (at >= steps.length) { playing = false; play.textContent = "PLAY AGAIN"; hand.disabled = true; show(`That is the ${what}.`); drawTable(); at = -1; return; }
    drawTable();
    const st = steps[at];
    hand.disabled = !!st.hand;
    if (st.audio) {
      sound = new Audio(base + encodeURIComponent(st.audio));
      sound.addEventListener("timeupdate", () => {
        const t = sound.currentTime, k = st.lines.findIndex((l) => t >= (l.start ?? 0) && t < (l.end ?? Infinity));
        if (k >= 0 && k !== line) { line = k; show(st.lines[k].text, st.lines[k].speaker); }
      });
      sound.addEventListener("ended", () => { if (playing) timer = setTimeout(next, 600); });
      sound.addEventListener("error", () => { sound = null; words_(st); });
      sound.play().catch(() => { sound = null; words_(st); });
    } else words_(st);
  }
  function words_(st) {   // no voice yet: the words alone, at a speaking pace
    line++;
    if (line >= st.lines.length) { timer = setTimeout(next, 400); return; }
    const l = st.lines[line];
    show(l.text, l.speaker);
    timer = setTimeout(() => words_(st), Math.max(1800, words(l.text) * 330));
  }
  function go() {
    playing = true; play.textContent = "PAUSE";
    if (sound) sound.play().catch(() => {});
    else if (at < 0) next();
    else words_({ ...steps[at], lines: steps[at].lines });
  }
  function pause() { playing = false; play.textContent = "PLAY"; clearTimeout(timer); if (sound) sound.pause(); }
  play.addEventListener("click", () => (playing ? pause() : go()));
  hand.addEventListener("click", () => {
    const st = steps[at];
    if (!st || st.hand) return;
    pause();
    mine.push({ by: "you", at: st.seat.lane, kind: "your question", why: `at line ${Math.max(line, 0) + 1}` });
    drawQueue();
    ask.hidden = false; said.replaceChildren(); talk = []; q.value = ""; q.focus();
    ask.dataset.lane = st.seat.lane;
  });
  ask.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const question = q.value.trim();
    if (!question) return;
    const lane = ask.dataset.lane;
    said.append(el("p", {}, el("b", {}, "YOU: "), question));
    q.value = ""; q.disabled = true;
    try {
      const r = await api("POST", "/api/syncup/ask", { ...ids, lane, question, history: talk.slice(-6), voice: true });
      talk.push({ said: question, answer: r.text });
      const p = el("p", {}, el("b", {}, `${r.daemon}: `), r.text);
      said.append(p);
      voice(r, p);
      if (talk.length >= ROUNDS) return park(lane, r.daemon);
    } catch (e) { said.append(el("p", { class: "error" }, e.message)); }
    q.disabled = false; q.focus();
  });
  // E-94: three rounds and not settled: the presenter parks it for after the SyncUp, and it waits for you in WAITING ON YOU
  async function park(lane, daemon) {
    q.disabled = true;
    const you = mine.at(-1);
    if (you) { you.parked = true; drawQueue(); }
    try {
      await api("POST", "/api/syncup/park", { ...ids, lane, history: talk.slice(-ROUNDS) });
      said.append(el("p", { class: "parked-note" }, el("span", { class: "parked" }, "PARKED"), ` ${daemon} parks this for after the ${what}: it waits for you in WAITING ON YOU.`));
    } catch (e) { said.append(el("p", { class: "error" }, e.message)); }
  }
  async function voice(r, p) {
    let state = r.voice;
    for (const until = Date.now() + 180_000; state === "making" && Date.now() < until;) {
      await new Promise((ok) => setTimeout(ok, 1200));
      try { state = (await api("GET", `/api/speak/${r.id}`)).voice; } catch { return; }
    }
    if (state !== "ready") return;
    const a = new Audio(`/api/speak/${r.id}/voice`);
    p.append(" ", el("button", { class: "link", type: "button", onclick: () => a.play() }, "PLAY"));
    a.play().catch(() => {});
  }

  dayColours().then((cs) => {
    box.replaceChildren(
      el("div", { class: "syncup-head" }, el("button", { class: "link", onclick: () => { stop(); back(); } }, ids.adhoc ? "← ALL MEETINGS" : "← ALL SYNCUPS"),
        el("span", {}, `${s.long} · WEEK ${s.week} · `), dayTile(s.day, cs), el("small", { class: "dim" }, ` ${s.date}`)),
      table, sub, el("div", { class: "actions" }, play, hand), ask, el("h4", {}, "HANDS"), queue);
    drawTable(); drawQueue();
  });
  return stop;
}
