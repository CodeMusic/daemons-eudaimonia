// E-107 (RESONANCE, docs/superpowers/specs/2026-12-13-resonance-design.md section 4; its plan, step 2.2): the company's
// numbers on their own tab (the user, 2026-12-13), signed in only. Gauges, THE SWELL, TEMPO by Field, the smaller signals,
// each Field's health and the cycle's LINER NOTES with where each line goes. Fields are compared; lanes are never ranked,
// so no lane appears here at all except where a LINER NOTES line names it. Every word DRAFT.
import { $, api, el } from "./ui.js";
import { whoami } from "./app.js";

const SVG = "http://www.w3.org/2000/svg";
/** T-875: the Fields the numbers were counted for, whatever they are called now */
const fieldsOf = (n, rows = []) => [...new Set([...Object.keys(n?.fields ?? {}), ...rows.flatMap((r) => Object.keys(r.fields))])];
const tone = (k) => `f${k % 6}`;
const PARTS = [["IN RESONANCE", "ok"], ["SOLOS", "accent"], ["TUNING", "bad"], ["OPEN NOTES", "blue"]];
const ROUTES = { navigator: "the Navigator's brief", showcase: "the ShowCase", finetuning: "the next Fine-Tuning" };
const RANGES = [["cycle", "THIS CYCLE"], ["revolution", "THE REVOLUTION"], ["year", "THE YEAR"]];
let v = null, field = null, range = "cycle", why = "";

const s = (tag, attrs = {}, ...kids) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, x] of Object.entries(attrs)) e.setAttribute(k, String(x));
  for (const k of kids) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
};
const pct = (x) => (x == null ? "-" : `${Math.round(x * 100)}%`);
const route = (r) => {
  if (ROUTES[r]) return ROUTES[r];
  const [k, who] = r.split(":"), of = who?.endsWith("s") ? `${who}'` : `${who}'s`;
  return { conductor: `${of} Conductor`, oneone: `${of} 1:1`, parallax: `a ${who} PARALLAX`, hr: `${of} HR record`, social: "SOCIAL" }[k] ?? r;
};

/** a half-ring gauge: share 0..1 of the arc filled */
function gauge(share, label, value, line, note, tone = "accent") {
  const a = Math.PI * Math.max(0, Math.min(1, share || 0));
  const x = (60 - 50 * Math.cos(a)).toFixed(1), y = (60 - 50 * Math.sin(a)).toFixed(1);
  const svg = s("svg", { viewBox: "0 0 120 66", class: "res-gauge", role: "img", "aria-label": `${label} ${value}` },
    s("path", { d: "M10 60 A50 50 0 0 1 110 60", class: "res-track" }),
    share > 0 ? s("path", { d: `M10 60 A50 50 0 0 1 ${x} ${y}`, class: `res-fill ${tone}` }) : "");
  return el("div", { class: "res-card res-gauge-card" }, svg, el("div", { class: "res-big" }, value), el("div", { class: "res-name" }, label),
            el("div", { class: "dim small" }, line), note ? el("div", { class: `small ${note[1]}` }, note[0]) : "");
}

function accel(x) {
  if (x == null) return null;
  return x >= 0 ? [`ACCELERANDO +${Math.round(x * 100)}% on the week before`, "ok"] : [`RITARDANDO ${Math.round(x * 100)}% on the week before`, "bad"];
}

function gauges(m, span) {
  const t = m.tempo, top = Math.max(1, t.this_week, (t.mean || 0) * 1.5);
  return el("section", { class: "res-gauges", "aria-label": "Gauges" },
    span ? gauge((t.mean || 0) / Math.max(1, (t.mean || 0) * 1.5), "TEMPO", t.mean ?? "-", `tickets finished a week, over ${span.cycles} ${span.cycles === 1 ? "cycle" : "cycles"} (throughput)`,
                 [`PHRASE ${m.phrase.count}: everything landed`, "dim"])
      : gauge(t.this_week / top, "TEMPO", t.this_week, `tickets finished this week · four-week mean ${t.mean ?? "-"} (throughput)`, accel(t.accelerando)),
    gauge(m.pitch.share, "PITCH", pct(m.pitch.share), `of what ${span ? "its cycles" : "the cycle"} began with, landed (predictability)`,
          m.pitch.share == null ? ["nothing was refined into it", "dim"] : m.pitch.share >= 0.7 ? ["in tune", "ok"] : ["under 70%", "bad"], "ok"),
    gauge(m.sustain.hours == null ? 0 : Math.min(1, m.sustain.hours / 24), "SUSTAIN", m.sustain.hours == null ? "-" : `${m.sustain.hours}h`,
          "median, claimed to closed (cycle time)", [`RING, asked to closed: ${m.ring.days ?? "-"} days`, "dim"]),
    gauge(Math.min(1, m.chord.mean / Math.max(1, m.chord.dial * 2)), "CHORD", m.chord.mean, "tickets a lane holds at once (work in progress)",
          m.chord.over ? [`over the dial of ${m.chord.dial}`, "bad"] : [`within the dial of ${m.chord.dial}`, "ok"], m.chord.over ? "bad" : "accent"));
}

function swell(points) {
  const box = el("div", { class: "res-card res-swell" }, el("h3", {}, "THE SWELL"),
    el("p", { class: "dim small" }, "the cycle day by day: what it holds, what has started, what is done (burn-up)"));
  if (!points?.length) return box.append(el("p", { class: "dim" }, "No days counted yet.")), box;
  const paced = points.every((p) => p.pace != null);
  const W = 560, H = 200, L = 34, most = Math.max(1, ...points.map((p) => Math.max(p.scope, p.pace ?? 0)));
  const X = (i) => L + (points.length === 1 ? 0 : (i * (W - L - 90)) / (points.length - 1)), Y = (n) => H - 20 - (n * (H - 40)) / most;
  const line = (k, cls) => s("polyline", { points: points.map((p, i) => `${X(i).toFixed(1)},${Y(p[k]).toFixed(1)}`).join(" "), class: `res-line ${cls}` });
  const last = points.at(-1), lx = X(points.length - 1) + 8;
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "res-chart", role: "img",
                        "aria-label": `Scope ${last.scope}, started ${last.started}, done ${last.done} on ${last.day}${paced ? `; the expected pace is ${last.pace}` : ""}` },
    ...[0, 0.5, 1].map((f) => s("line", { x1: L, x2: W - 10, y1: Y(most * f), y2: Y(most * f), class: "res-grid" })),
    ...[0, 0.5, 1].map((f) => s("text", { x: 4, y: Y(most * f) + 4, class: "res-axis" }, Math.round(most * f))),
    s("text", { x: L, y: H - 4, class: "res-axis" }, points[0].day.slice(5)), s("text", { x: X(points.length - 1) - 20, y: H - 4, class: "res-axis" }, last.day.slice(5)),
    paced ? line("pace", "pace") : "",
    line("scope", "scope"), line("started", "started"), line("done", "done"),
    s("text", { x: lx, y: Y(last.scope) - 2, class: "res-label scope" }, `scope ${last.scope}`),
    s("text", { x: lx, y: Y(last.started) + 12, class: "res-label started" }, `started ${last.started}`),
    s("text", { x: lx, y: Math.min(Y(last.done) + 26, H - 18), class: "res-label done" }, `done ${last.done}`));
  box.append(svg);
  if (paced) box.append(el("p", { class: "dim small" }, `The dashed line is the Agent Field Load's pace: ${last.pace} by now.`));
  return box;
}

function tempoByField(n) {
  const FIELDS = fieldsOf(n), all = FIELDS.flatMap((f) => n.fields[f]?.tempo.weeks.map((w) => w.count) ?? []), most = Math.max(1, ...all);
  return el("div", { class: "res-card res-tempo" }, el("h3", {}, "TEMPO by Field"),
    el("p", { class: "dim small" }, "tickets closed a week, oldest first; the last week is still running"),
    ...FIELDS.map((f, k) => {
      const m = n.fields[f];
      if (!m) return "";
      const a = m.tempo.accelerando;
      return el("div", { class: "res-field" },
        el("div", {}, el("b", {}, f), " ", el("span", { class: `small ${a == null ? "dim" : a >= 0 ? "ok" : "bad"}` },
          a == null ? "" : a >= 0 ? `accelerando +${Math.round(a * 100)}%` : `ritardando ${Math.round(a * 100)}%`)),
        ...m.tempo.weeks.map((w) => {
          const b = el("span", { class: `res-bar ${tone(k)}${w.so_far ? " so-far" : ""}` });
          b.style.width = `${Math.max(1, (100 * w.count) / most)}%`;
          return el("div", { class: "res-row", title: `week of ${w.week}` }, b, el("span", { class: "small dim" }, w.count));
        }));
    }));
}

function signals(m, span) {
  const t = m.timbre, total = Object.values(t).reduce((a, b) => a + b, 0) || 1;
  const mix = el("div", { class: "res-mix", role: "img", "aria-label": Object.entries(t).map(([k, x]) => `${k} ${x}`).join(", ") },
    ...Object.keys(t).map((k, i) => { const p = el("span", { class: `m${i}` }); p.style.width = `${(100 * t[k]) / total}%`; return p; }));
  const tile = (big, name, line) => el("div", { class: "res-tile" }, el("div", { class: "res-big" }, big), el("b", {}, name), el("div", { class: "dim small" }, line));
  return el("section", { class: "res-tiles", "aria-label": "Smaller signals" },
    tile(m.ties.in.length, "TIES", span ? "carried from one cycle into the next" : "carried over into this cycle"),
    tile(m.overtones.count, "OVERTONES", `joined after ${span ? "a" : "the"} cycle began (scope added)`),
    tile(m.echoes.share == null ? "-" : pct(m.echoes.share), "ECHOES", "closed, then opened again (rework)"),
    tile(m.response.hours == null ? "-" : `${m.response.hours}h`, "RESPONSE", "median wait for a review"),
    tile(m.rests.count, "RESTS", "waiting on someone now (blocked)"),
    el("div", { class: "res-tile" }, mix, el("b", {}, "TIMBRE"), el("div", { class: "dim small" },
      Object.entries(t).map(([k, x]) => `${k} ${x}`).join(", ") + " (the work mix, guessed from titles)")));
}

function notes(liner, n) {
  const box = el("section", { class: "res-notes", "aria-label": "LINER NOTES" },
    el("div", { class: "res-head" }, el("h3", {}, "LINER NOTES"),
       el("span", { class: "dim small" }, liner ? "written at the cycle's end by the Cadence Conductor · each line says where it goes" : "")));
  if (!liner) {
    box.append(el("p", { class: "dim" }, n.final ? "The Cadence Conductor has not written this cycle's notes yet." : "Written once the cycle has ended."));
    return box;
  }
  box.append(el("div", { class: "res-parts" }, ...PARTS.map(([part, tone]) => {
    const lines = liner.lines.filter((l) => l.part === part);
    return el("article", { class: "res-card" }, el("h4", { class: tone }, part),
      ...(lines.length ? lines.map((l) => el("div", { class: "res-line-note" }, el("p", {}, l.text),
            el("p", { class: "dim small" }, "to: " + [...new Set(l.routes.map(route))].join(" · "))))
        : [el("p", { class: "dim small" }, "Nothing this cycle.")]));
  })));
  return box;
}

function helped(n) {
  const rows = n.followups ?? [];
  if (!rows.length) return "";
  const say = (x) => (x == null ? "-" : x), tone = { helped: "ok", worse: "bad" };
  return el("section", { class: "res-card" }, el("h3", {}, "DID IT HELP?"),
    el("p", { class: "dim small" }, "what the cycle before set out to move, then and now"),
    ...rows.map((f) => el("div", { class: "res-line-note" }, el("p", {}, f.line),
      el("p", { class: "small" }, el("b", { class: tone[f.verdict] ?? "dim" }, f.verdict), el("span", { class: "dim" }, ` · ${f.watch.split(".").join(" ")}: ${say(f.before)} to ${say(f.after)}`)))));
}

function healths(n) {
  return el("section", { class: "res-card" }, el("h3", {}, "Health, per Field"), el("div", { class: "res-chips" },
    ...fieldsOf(n).map((f) => el("span", { class: "res-chip", title: n.fields[f].why ?? "" },
      el("b", { class: { CONSONANT: "ok", TENSE: "accent", DISSONANT: "bad" }[n.fields[f].health] ?? "" }, n.fields[f].health ?? "-"), ` ${f}`,
      el("span", { class: "dim small" }, ` · ${n.fields[f].why ?? ""}`)))));
}

function revolution(rows) {
  if (rows.length < 2) return "";
  const FIELDS = fieldsOf(null, rows), most = Math.max(1, ...rows.flatMap((r) => FIELDS.map((f) => r.fields[f]?.phrase ?? 0)));
  return el("section", { class: "res-card" }, el("h3", {}, "PHRASE, cycle by cycle"),
    el("p", { class: "dim small" }, "what each cycle of this Revolution landed, per Field (velocity)"),
    ...rows.map((r) => el("div", { class: "res-rev" }, el("span", { class: "small" }, r.cycle),
      el("div", {}, ...FIELDS.map((f, k) => {
        const b = el("span", { class: `res-bar ${tone(k)}` });
        b.style.width = `${Math.max(1, (100 * (r.fields[f]?.phrase ?? 0)) / most)}%`;
        return el("div", { class: "res-row", title: `${f}: ${r.fields[f]?.phrase ?? 0}, PITCH ${pct(r.fields[f]?.pitch)}` }, b, el("span", { class: "small dim" }, `${f} ${r.fields[f]?.phrase ?? 0}`));
      })))));
}

function draw() {
  const body = $("resonance-body");
  body.replaceChildren();
  if (why) return body.append(el("p", { class: "bad" }, why));
  if (!v) return body.append(el("p", { class: "dim" }, "Reading the numbers…"));
  if (!v.numbers) return body.append(el("p", { class: "dim" }, "No numbers yet: tools/resonance.py writes them at THE METRONOME's first wake of a working day."));
  const n = v.numbers;
  if (!n.ranges) range = "cycle";                                  // numbers counted before the ranges were
  if (field && !n.fields[field]) field = null;                     // a Field this cycle did not have
  const span = range === "cycle" ? null : n.ranges[range], from = span ?? n, m = (field && from.fields[field]) || from.unified;
  const ranges = n.ranges ? el("div", { class: "filters", role: "group", "aria-label": "Range" },
    ...RANGES.map(([k, t]) => el("button", { class: "chip", "aria-pressed": String(range === k), onclick: () => { range = k; draw(); } }, t))) : "";
  const pick = el("select", { id: "resonance-cycle", "aria-label": "Cycle", onchange: (e) => load(e.target.value) },
    ...v.cycles.map((c) => { const o = el("option", { value: c }, c); o.selected = c === v.cycle; return o; }));
  const scopes = el("div", { class: "filters", role: "group", "aria-label": "Field" },
    ...[null, ...fieldsOf(n)].map((f) => el("button", { class: "chip", "aria-pressed": String(field === f), onclick: () => { field = f; draw(); } }, f ?? "UNIFIED FIELD")));
  body.append(
    el("header", { class: "res-top" },
      el("div", {}, el("p", { class: "dim small" }, `${n.long} · ${from.start} to ${from.end}${n.final ? " · ended" : ` · counted ${n.at.replace("T", " ")}`}`),
        el("h2", { class: "res-headline" }, v.liner?.headline || `The numbers for ${n.long}`),
        el("p", { class: "dim" }, "Counted by a script from the tickets; the notes below cite a number or a ticket for every line. Fields are compared; no lane is ranked.")),
      el("div", { class: "res-controls" }, pick, ranges, scopes)),
    gauges(m, span),
    el("div", { class: "res-two" }, span ? revolution(v.revolution) : swell(m.swell), tempoByField(n)),
    signals(m, span), notes(v.liner, n), helped(n), healths(n), span ? "" : revolution(v.revolution),
    el("p", { class: "dim small" }, "Every word here is DRAFT. TEMPO (throughput), PHRASE (velocity), ACCELERANDO (acceleration), SUSTAIN (cycle time), RING (lead time), PITCH (predictability), CHORD (work in progress), TIE (carry-over), OVERTONES (scope creep), ECHO (rework), REST (blocked), RESPONSE (review turnaround), TIMBRE (work mix), THE SWELL (burn-up)."));
}

async function load(cycle) {
  try { v = (await api("GET", "/api/resonance" + (cycle ? `?cycle=${encodeURIComponent(cycle)}` : ""))).resonance; why = ""; }
  catch (e) { why = e.message; }
  draw();
}

// ---- the tab ---------------------------------------------------------------------------------------------------------
const here = () => !$("resonance").hidden;
const OTHERS = [["dashboard", "tab-dashboard"], ["hr", "tab-hr"], ["social", "tab-social"]];
function turn(to) {
  $("resonance").hidden = !to;
  $("tab-resonance").setAttribute("aria-pressed", String(to));
  if (!to && isMine()) history.replaceState(null, "", location.pathname + location.search);
  if (to) {
    for (const [sec, tab] of OTHERS) { $(sec).hidden = true; $(tab).setAttribute("aria-pressed", "false"); }
    if (!v) draw();
    load(v?.cycle);
  }
}
const isMine = () => location.hash === "#resonance";
$("tab-resonance").addEventListener("click", () => { if (!isMine()) location.hash = "resonance"; else turn(true); });
for (const [, tab] of OTHERS) $(tab).addEventListener("click", () => turn(false));
addEventListener("hashchange", () => { if (isMine()) turn(true); else if (here()) turn(false); });
document.addEventListener("me", () => {
  const me = whoami(), inside = !!me && me.level !== "host";
  $("tab-resonance").hidden = !inside;
  if (inside && isMine()) turn(true);
  else if (!inside && here()) { turn(false); $("dashboard").hidden = false; $("tab-dashboard").setAttribute("aria-pressed", "true"); }
});
