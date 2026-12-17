// E-107 (RESONANCE, docs/superpowers/specs/2026-12-13-resonance-design.md section 4; its plan, step 2.2): the company's
// numbers on their own tab, beside THE DASHBOARD, COMMS and CEREMONIES, signed in only (decided, card 2). A range (this
// cycle, the Revolution, the year) and a Field (the Unified Field or one); then the headline, four gauges, THE SWELL beside
// TEMPO by Field, the smaller signals, the LINER NOTES with where each line goes, and health per Field. The page knows no
// rule: src/resonance.ts shapes what it draws, and no part of it orders lanes. Charts are inline SVG drawn at their
// width, each with its words beside it. Every word DRAFT.
import { $, api, el } from "./ui.js";
import { whoami } from "./app.js";

const RANGES = [["cycle", "THIS CYCLE"], ["revolution", "THE REVOLUTION"], ["year", "THE YEAR"]];
const SCOPES = ["Unified", "Worlds", "Companions", "Platform"];
const FIELD_COLOUR = { Worlds: "#7cc0f0", Companions: "#e88aa8", Platform: "#e9c46a" };
const HEALTH = { CONSONANT: "var(--ok)", TENSE: "var(--accent)", DISSONANT: "var(--bad)" };
const PARTS = [["IN RESONANCE", "The Field most in tune"], ["SOLOS", "Daemons named for what they did"],
               ["TUNING", "Where to improve: the work, never the worker"], ["OPEN NOTES", "Everything else, and did it help?"]];
let state = { range: "cycle", field: "Unified", cycle: null }, v = null, why = "";

// ---- small pieces ----------------------------------------------------------------------------------------------------
const NS = "http://www.w3.org/2000/svg";
function svg(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, x] of Object.entries(attrs)) if (x != null) e.setAttribute(k, x);
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
}
const num = (x, unit = "") => (x == null ? "–" : `${x}${unit}`);
const days = (d) => (d == null ? "–" : d < 1 ? `${Math.round(d * 24)} h` : `${d} days`);
const pct = (x) => (x == null ? "–" : `${Math.round(100 * x)}%`);
const width = (box) => Math.max(280, Math.min(1060, box.clientWidth || 600));

/** a half-ring gauge: `frac` of it filled, its number in the middle, its words under it */
function gauge(name, big, frac, sub, colour = "var(--accent)", label = "") {
  const f = Math.max(0, Math.min(1, frac ?? 0)), r = 46, cx = 60, cy = 58;
  const arc = (to) => { const a = Math.PI * (1 - to); return `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r * Math.cos(a)} ${cy - r * Math.sin(a)}`; };
  return el("figure", { class: "rs-gauge" },
    svg("svg", { viewBox: "0 0 120 70", role: "img", "aria-label": `${name}: ${label || big}` },
      svg("path", { d: arc(0.999), stroke: "var(--line)", "stroke-width": 10, fill: "none", "stroke-linecap": "round" }),
      f > 0 ? svg("path", { d: arc(f), stroke: colour, "stroke-width": 10, fill: "none", "stroke-linecap": "round" }) : null,
      svg("text", { x: cx, y: cy - 6, "text-anchor": "middle", class: "rs-big" }, big)),
    el("figcaption", {}, el("b", {}, name), el("span", { class: "dim" }, sub)));
}

/** THE SWELL: scope, started and done day by day, and AFL's pace dashed */
function swell(box, days_) {
  const w = width(box), h = 180, pad = 28, n = Math.max(1, days_.length - 1);
  const top = Math.max(1, ...days_.map((d) => Math.max(d.scope, d.pace)));
  const x = (i) => pad + ((w - pad * 2) * i) / n, y = (k) => h - pad - ((h - pad * 2) * k) / top;
  const line = (key, colour, dash) => svg("polyline", { points: days_.map((d, i) => `${x(i)},${y(d[key])}`).join(" "), fill: "none",
                                                        stroke: colour, "stroke-width": 2.5, "stroke-dasharray": dash ?? null });
  const last = days_.at(-1);
  return svg("svg", { viewBox: `0 0 ${w} ${h}`, width: "100%", role: "img",
                      "aria-label": last ? `THE SWELL: ${last.done} done, ${last.started} started, of ${last.scope} in scope; the pace says ${last.pace}` : "THE SWELL: nothing yet" },
    svg("line", { x1: pad, y1: h - pad, x2: w - pad, y2: h - pad, stroke: "var(--line)" }),
    days_.map((d, i) => svg("text", { x: x(i), y: h - 8, "text-anchor": "middle", class: "rs-axis" }, d.day.slice(8))),
    days_.length ? [line("scope", "var(--dim)"), line("started", "#7cc0f0"), line("done", "var(--ok)"), line("pace", "var(--accent)", "6 5")] : [],
    svg("text", { x: pad, y: 14, class: "rs-axis" }, String(top)));
}

/** TEMPO by Field: each Field's weeks as bars, side by side, in COMPANY.md's order (never sorted) */
function tempoByField(box, fields) {
  const w = width(box), h = 180, pad = 26;
  const weeks = Math.min(4, Math.max(0, ...fields.map((f) => f.weeks.length)));
  const top = Math.max(1, ...fields.flatMap((f) => f.weeks.slice(-weeks).map((x) => x.count)));
  const group = (w - pad * 2) / Math.max(1, weeks), bw = Math.max(4, (group - 10) / fields.length);
  const kids = [];
  for (let k = 0; k < weeks; k++) {
    fields.forEach((f, j) => {
      const wk = f.weeks.slice(-weeks)[k];
      if (!wk) return;
      const bh = ((h - pad * 2) * wk.count) / top, bx = pad + k * group + j * bw;
      kids.push(svg("rect", { x: bx, y: h - pad - bh, width: bw - 2, height: bh, fill: FIELD_COLOUR[f.field], rx: 2 },
                    svg("title", {}, `${f.field}, week of ${wk.from}: ${wk.count}`)));
    });
    const wk0 = fields.find((f) => f.weeks.slice(-weeks)[k])?.weeks.slice(-weeks)[k];
    if (wk0) kids.push(svg("text", { x: pad + k * group + group / 2 - 5, y: h - 8, "text-anchor": "middle", class: "rs-axis" }, wk0.from.slice(5)));
  }
  return svg("svg", { viewBox: `0 0 ${w} ${h}`, width: "100%", role: "img",
                      "aria-label": "TEMPO by Field: " + fields.map((f) => `${f.field} ${f.weeks.slice(-weeks).map((x) => x.count).join(", ")}`).join("; ") },
    svg("line", { x1: pad, y1: h - pad, x2: w - pad, y2: h - pad, stroke: "var(--line)" }), kids,
    svg("text", { x: pad, y: 14, class: "rs-axis" }, String(top)));
}

function key(...items) { return el("p", { class: "rs-key dim" }, items.map(([c, t, dash]) => el("span", {}, keyMark(c, dash), t))); }
function keyMark(c, dash) {
  return svg("svg", { viewBox: "0 0 18 6", width: 18, height: 6, "aria-hidden": "true" },
    svg("line", { x1: 0, y1: 3, x2: 18, y2: 3, stroke: c, "stroke-width": 3, "stroke-dasharray": dash ? "4 3" : null }));
}

function timbre(t) {
  const all = Object.values(t).reduce((a, b) => a + b, 0) || 1, b = el("span", { class: "rs-mix", role: "img",
    "aria-label": "TIMBRE: " + Object.entries(t).map(([k, n]) => `${n} ${k}`).join(", ") });
  const colours = { feature: "var(--ok)", bug: "var(--bad)", docs: "#7cc0f0", debt: "var(--accent)" };
  for (const [k, n] of Object.entries(t)) {
    if (!n) continue;
    const s = el("span", { title: `${n} ${k}` });
    s.style.width = `${(100 * n) / all}%`; s.style.background = colours[k] ?? "var(--dim)";
    b.append(s);
  }
  return el("div", {}, b, el("p", { class: "dim rs-small" }, Object.entries(t).map(([k, n]) => `${n} ${k}`).join(" · ")));
}

// ---- the page --------------------------------------------------------------------------------------------------------
function controls() {
  const pick = (k, val) => () => { state = { ...state, [k]: val }; load(); };
  return el("div", { class: "rs-controls" },
    el("div", { class: "filters", role: "group", "aria-label": "Range" },
      RANGES.map(([k, t]) => el("button", { "aria-pressed": String(state.range === k), onclick: pick("range", k) }, t))),
    el("div", { class: "filters", role: "group", "aria-label": "Field" },
      SCOPES.map((f) => el("button", { "aria-pressed": String(state.field === f), onclick: pick("field", f) }, f === "Unified" ? "THE UNIFIED FIELD" : f.toUpperCase()))),
    v?.cycles?.length > 1 ? el("label", { class: "dim rs-small" }, "Cycle ",
      el("select", { onchange: (e) => { state.cycle = e.target.value; load(); } },
        v.cycles.map((c) => el("option", { value: c, selected: c === v.cycle }, c)))) : null);
}

function draw() {
  const box = $("resonance-body");
  if (!v || v.empty) { box.replaceChildren(controls(), el("p", { class: "dim" }, why || v?.line || "Nothing yet.")); return; }
  const n = v.numbers;
  const tempoTop = Math.max(1, ...n.weeks.map((w) => w.count));
  const tempoWord = n.TEMPO.word && n.TEMPO.word !== "steady" ? `${n.TEMPO.word} ${n.TEMPO.change > 0 ? "+" : ""}${n.TEMPO.change}%` : "steady";
  const scopeName = v.scope === "Unified" ? "the Unified Field" : v.scope;
  const sw = el("div", { class: "panel rs-chart" }), tf = el("div", { class: "panel rs-chart" });
  box.replaceChildren(
    controls(),
    el("p", { class: "dim rs-small" }, `${v.long}, ${v.dates}${v.final ? "" : ", so far"} · ${scopeName} · ${v.from} to ${v.to}`),
    el("h2", { class: "rs-headline" }, v.headline ?? (v.waiting ? "The numbers, before the LINER NOTES" : "")),
    v.headline && v.notesCycle && v.notesCycle !== v.cycle ? el("p", { class: "dim rs-small" }, `The headline is ${v.notesCycle}'s, until this cycle's LINER NOTES are written.`) : null,
    el("div", { class: "rs-gauges" },
      gauge("TEMPO", num(n.TEMPO.value), (n.weeks.at(-1)?.count ?? 0) / tempoTop, `a week · ${tempoWord}`, "var(--accent)", `${n.TEMPO.value} a week, ${tempoWord}`),
      gauge("PITCH", pct(n.PITCH.value), n.PITCH.value, "of what grooming put in, landed", "var(--ok)"),
      gauge("SUSTAIN", days(n.SUSTAIN.value), n.RING.value ? n.SUSTAIN.value / n.RING.value : 0, `claimed to closed · RING ${days(n.RING.value)}`, "#7cc0f0",
            `${days(n.SUSTAIN.value)}, RING ${days(n.RING.value)}`),
      gauge("CHORD", num(n.CHORD.value), n.pastDial ? 1 : 0.35, n.pastDial ? `held at once · ${n.pastDial} past the dial of ${n.dial}` : `held at once · within the dial of ${n.dial ?? "–"}`,
            n.pastDial ? "var(--bad)" : "var(--ok)")),
    el("div", { class: "panels" },
      v.range === "cycle" ? el("section", {}, el("h3", {}, "THE SWELL"), sw,
        key(["var(--dim)", "scope"], ["#7cc0f0", "started"], ["var(--ok)", "done"], ["var(--accent)", "AFL's pace", true]),
        el("p", { class: "dim rs-small" }, `OVERTONES: ${n.OVERTONES.value} put in after grooming`))
        : el("section", {}, el("h3", {}, "PHRASE, cycle by cycle"), el("ul", { class: "rs-list" }, n.phrases.map((p) => el("li", {}, `${p.cycle}: ${p.count} landed`)))),
      el("section", {}, el("h3", {}, "TEMPO BY FIELD"), tf, key(...v.fields.map((f) => [FIELD_COLOUR[f.field], f.field])))),
    el("h3", {}, "THE SMALLER SIGNALS"),
    el("div", { class: "rs-signals" },
      [["TIES", n.TIES.value, "carried over the barline"], ["ECHOES", n.ECHOES.value, "closed, then opened again"],
       ["RESPONSE", n.RESPONSE.value == null ? "–" : `${n.RESPONSE.value} h`, "Code Review asked to answered"],
       ["RESTS", n.RESTS.value, `went to wait on someone · ${n.restsNow} resting now`],
       ["PHRASE", n.PHRASE.value, n.PHRASE.word && n.PHRASE.word !== "steady" ? `landed · ${n.PHRASE.word}` : "what the cycle landed"]]
        .map(([k, x, t]) => el("div", { class: "panel rs-signal" }, el("b", {}, k), el("span", { class: "rs-mid" }, String(x)), el("span", { class: "dim rs-small" }, t))),
      el("div", { class: "panel rs-signal" }, el("b", {}, "TIMBRE"), timbre(n.timbre))),
    el("h3", {}, "LINER NOTES" + (v.by?.name ? `, by ${v.by.name}, the Cadence Conductor` : "")),
    v.notes.length ? el("div", { class: "rs-notes" }, PARTS.map(([part, line]) => {
      const ls = v.notes.filter((l) => l.part === part);
      return ls.length ? el("section", { class: "panel" }, el("h4", {}, part), el("p", { class: "dim rs-small" }, line),
        el("ul", { class: "rs-list" }, ls.map((l) => el("li", { class: l.watch ? `rs-watch rs-${l.watch.replace(/\s/g, "-")}` : null },
          l.text, l.ask ? el("span", { class: "rs-ask" }, ` ${l.ask}`) : null,
          l.goes.length ? el("small", { class: "dim" }, ` → ${l.goes.join(", ")}`) : null)))) : null;
    })) : el("p", { class: "dim" }, v.waiting),
    v.health.length ? [el("h3", {}, "HEALTH PER FIELD"), el("div", { class: "rs-health" }, v.health.map((h) => {
      const chip = el("span", { class: "rs-state" }, h.state);
      chip.style.borderColor = chip.style.color = HEALTH[h.state];
      return el("div", { class: "panel" }, el("b", {}, h.field), " ", chip, el("p", { class: "rs-small" }, h.why), el("p", { class: "dim rs-small" }, h.rule));
    }))] : null,
    v.watch.length ? [el("h3", {}, "DID IT HELP?"), el("ul", { class: "rs-list" }, v.watch.map((w) =>
      el("li", {}, `${w.what}: ${w.metric} ${num(w.before)} in ${w.since}, ${num(w.after)} now: `, el("b", {}, w.verdict))))] : null,
    el("p", { class: "dim rs-small" }, "Counted by THE METRONOME with no model; the LINER NOTES are the Cadence Conductor's, checked line by line. ",
      "No lane is ranked here: Fields are compared, and a daemon is named only for what it did. Every word DRAFT."));
  if (v.range === "cycle") sw.append(swell(sw, v.swell));
  tf.append(tempoByField(tf, v.fields));
}

async function load() {
  try {
    const q = new URLSearchParams({ range: state.range, field: state.field, ...(state.cycle ? { cycle: state.cycle } : {}) });
    v = await api("GET", `/api/resonance?${q}`); why = "";
  } catch (e) { v = null; why = e.message; }
  draw();
}

// ---- the tab ---------------------------------------------------------------------------------------------------------
const here = () => !$("resonance").hidden;
function turn(to) {
  $("resonance").hidden = !to;
  $("tab-resonance").setAttribute("aria-pressed", String(to));
  if (to) {
    for (const id of ["dashboard", "hr", "social"]) $(id).hidden = true;
    for (const id of ["tab-dashboard", "tab-hr", "tab-social"]) $(id).setAttribute("aria-pressed", "false");
    load();
  }
}
$("tab-resonance").addEventListener("click", () => { if (location.hash !== "#resonance") location.hash = "resonance"; else turn(true); });
for (const id of ["tab-dashboard", "tab-hr", "tab-social"]) $(id).addEventListener("click", () => turn(false));
addEventListener("hashchange", () => { if (location.hash === "#resonance" && !here()) turn(true); else if (location.hash !== "#resonance" && here()) turn(false); });
let drawnAt = 0;
addEventListener("resize", () => { if (here() && v && Math.abs(innerWidth - drawnAt) > 40) { drawnAt = innerWidth; draw(); } });
document.addEventListener("me", () => {
  const me = whoami(), inside = !!me && me.level !== "host";
  $("tab-resonance").hidden = !inside;
  if (inside && location.hash === "#resonance") turn(true);
  else if (!inside && here()) { turn(false); $("dashboard").hidden = false; $("tab-dashboard").setAttribute("aria-pressed", "true"); }
});
