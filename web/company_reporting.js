// REPORTING (E-95; its own tab since E-151): who the channels answer to, and meet for their 1:1s. DRAFT
// E-157 (the user, 2026-12-21): AS IT STANDS by band, under its Navigator, and by Field, under its Conductor. Each line is
// a daemon's sprite, the daemon (or its role, with the daemon in brackets), reports to, the same, and that one's sprite.
// E-158: a line, pressed, shows every 1:1 the two have had, each opened on THE DASHBOARD.
import { api, el } from "./ui.js";

const WAYS = [["conductor", "To their Conductor", "Each channel reports to its Field's Conductor, and the Conductors to their Navigator."],
  ["navigator", "To the Navigator", "Channels and Conductors both report to the Navigator."]];
const SIZE = 28;

/** your own face, as the bar shows it */
function yours() {
  const bar = document.getElementById("me-avatar");
  return bar && !bar.hidden && bar.getAttribute("src") ? el("img", { class: "cs-rep-face", src: bar.getAttribute("src"), width: SIZE, height: SIZE, alt: "" })
    : el("span", { class: "cs-rep-face cs-rep-none", "aria-hidden": "true" }, "\u25CB");
}
const sprite = (daemon) => (daemon != null ? el("img", { class: "cs-rep-face", src: `/sprite/${daemon}.png`, width: SIZE, height: SIZE, alt: "" })
  : el("span", { class: "cs-rep-face cs-rep-none", "aria-hidden": "true" }, "\u25CB"));
const upper = (s) => String(s ?? "").toUpperCase();

/** who stands where, read once from the org: each channel's band, Field and daemon, and each place's holders */
function placesOf(org) {
  const lanes = new Map(), navOf = new Map(), condOf = new Map();
  for (const b of org.bands) {
    for (const h of b.navigators.holders) if (h.lane) navOf.set(h.lane, b);
    for (const f of b.fields) {
      for (const h of f.conductors.holders) if (h.lane) condOf.set(h.lane, f);
      for (const l of f.lanes) lanes.set(l.lane, { l, band: b, field: f });
    }
  }
  return { lanes, navOf, condOf };
}

/** one end of a line: its sprite and its words. `band`: the band a "navigator" stands for, when it is you; `top`: the
 *  line is a Navigator's own, so the one above it is you, as the CEO */
function party(at, who, band, top = false) {
  if (who === "navigator" && top) return { face: yours(), words: ["the CEO", el("span", { class: "cs-rep-who" }, " (you)")] };
  if (who === "navigator") return { face: yours(), words: [band ? `the ${band.name} Navigator` : "the Navigator", el("span", { class: "cs-rep-who" }, " (you)")] };
  if (who === "ceo") return { face: yours(), words: ["the CEO", el("span", { class: "cs-rep-who" }, " (you)")] };
  if (who === "cadence") return { face: sprite(at.org.cadence), words: ["the Cadence Conductor", el("span", { class: "cs-rep-who" }, ` (${upper(at.org.cadenceName) || "no daemon"})`)] };
  const x = at.lanes.get(who), d = x?.l.daemon ?? null, name = upper(x?.l.daemonName);
  const nav = at.navOf.get(who), cond = at.condOf.get(who);
  if (nav) return { face: sprite(d), words: [`the ${nav.name} Navigator`, el("span", { class: "cs-rep-who" }, ` (${name || "no daemon"})`)] };
  if (cond) return { face: sprite(d), words: [`the ${cond.name} Conductor`, el("span", { class: "cs-rep-who" }, ` (${name || "no daemon"})`)] };
  if (!name) return { face: sprite(null), words: [`the ${who} channel`, el("span", { class: "cs-dim" }, " (no daemon yet)")] };
  return { face: sprite(d), words: [el("b", { title: `the ${who} channel` }, name)] };
}

/** E-158: every 1:1 the two have had, newest first, read once for the tab */
function oneones() {
  let rows = null;
  return async () => (rows ??= api("GET", "/api/ceremonies/oneones").then((v) => v.rows ?? []).catch((e) => { rows = null; throw e; }));
}
/** the names a 1:1 may give one end of a line: tools/oneone.py writes a band's Navigator as "navigator", and the user as "user" */
const names = (at, who, top) => (top && who === "navigator" ? ["user", "ceo"] : who === "navigator" ? ["navigator", "user"] : at.navOf.has(who) ? [who, "navigator"] : [who]);
const between = (r, a, b) => (a.includes(r.manager) && b.includes(r.report)) || (b.includes(r.manager) && a.includes(r.report));

function line(at, l, band) {
  const top = at.navOf.has(l.report) || l.report === "cadence", from = party(at, l.report, band), to = party(at, l.manager, band, top);
  const ends = [names(at, l.report, false), names(at, l.manager, top)];
  const list = el("div", { class: "cs-rep-ones", hidden: true });
  const b = el("button", { type: "button", class: "cs-rep-line", "aria-expanded": "false" },
    from.face, el("span", { class: "cs-rep-words" }, ...from.words, el("span", { class: "cs-rep-to" }, " reports to "), ...to.words), to.face);
  b.addEventListener("click", async () => {
    const open = b.getAttribute("aria-expanded") !== "true";
    b.setAttribute("aria-expanded", String(open)); list.hidden = !open;
    if (!open || list.dataset.read) return;
    list.replaceChildren(el("p", { class: "cs-dim" }, "Reading their 1:1s\u2026"));
    try {
      const mine = (await at.read()).filter((r) => between(r, ...ends));
      list.dataset.read = "1";
      list.replaceChildren(mine.length
        ? el("ul", { class: "cs-rep-list" }, mine.map((r) => el("li", {}, el("a", { href: `/dashboard${r.href}`, target: "_blank", rel: "noopener" },
            `${r.dates || String(r.when).slice(0, 10)} \u00B7 ${r.long || r.cycle}`, el("span", { class: "cs-dim" }, r.live ? " \u00B7 live, with you" : " \u00B7 between the two"), " \u2197"))))
        : el("p", { class: "cs-dim" }, "No 1:1 between them yet."));
    } catch { list.replaceChildren(el("p", { class: "cs-dim" }, "Their 1:1s can't be read just now. Press again to try.")); b.setAttribute("aria-expanded", "false"); list.hidden = true; }
  });
  return el("li", {}, b, list);
}

/** a place's holders, each a sprite and a name; `none` when it has nobody */
const holders = (hs, none) => (hs.length ? hs.map((h) => el("span", { class: "cs-rep-holder" }, sprite(h.daemon), upper(h.daemonName) || `the ${h.lane} channel`, h.temp ? el("span", { class: "cs-dim" }, " TEMP") : null))
  : [none]);

function stands(c) {
  const org = c.v.org, r = c.v.reporting;
  if (!org) return r.lines.length ? [el("p", { class: "cs-dim" }, "The bands can't be read just now.")] : [];
  const at = { org, ...placesOf(org), read: oneones() }, placed = new Set();
  const take = (pred) => r.lines.filter((l) => !placed.has(l) && pred(l)).map((l) => (placed.add(l), l));
  const bands = org.bands.map((band) => {
    const lead = take((l) => at.navOf.get(l.report) === band);
    const fields = band.fields.map((f) => {
      const here = new Set(f.lanes.map((x) => x.lane)), mine = take((l) => here.has(l.report));
      mine.sort((a, b) => Number(!at.condOf.has(a.report)) - Number(!at.condOf.has(b.report)));   // its Conductors' own lines first
      return el("section", { class: "cs-rep-field" },
        el("h5", {}, el("span", { class: "cs-rep-head" }, `${f.name} Field`), el("span", { class: "cs-rep-place" }, "Conductor"),
          ...holders(f.conductors.holders, el("span", { class: "cs-dim" }, "none yet, so its channels report to the Navigator"))),
        mine.length ? el("ul", { class: "cs-rep-lines" }, mine.map((l) => line(at, l, band)))
          : el("p", { class: "cs-dim" }, f.lanes.some((x) => at.navOf.has(x.lane)) ? "Its daemon is the band's Navigator, above." : "No channel at work here yet."));
    });
    return el("section", { class: "cs-rep-band" },
      el("h4", {}, el("span", { class: "cs-rep-head" }, `${band.name} Band`), el("span", { class: "cs-rep-place" }, "Navigator"),
        ...holders(band.navigators.holders, el("span", { class: "cs-rep-holder" }, yours(), "you"))),
      lead.length ? el("ul", { class: "cs-rep-lines" }, lead.map((l) => line(at, l, band))) : null, ...fields);
  });
  const rest = take(() => true);
  return [...bands, rest.length ? el("section", { class: "cs-rep-band" }, el("h4", {}, el("span", { class: "cs-rep-head" }, "The company")),
    el("ul", { class: "cs-rep-lines" }, rest.map((l) => line(at, l, null)))) : null];
}

export function draw(c) {
  const r = c.v.reporting;
  if (!r) return [el("p", { class: "cs-dim" }, "This site keeps no reporting lines.")];
  const boxes = WAYS.map(([id, name, line]) => [id, el("input", { type: "radio", name: "cs-reporting", value: id, checked: r.engineers === id }), name, line]);
  return [el("p", { class: "cs-dim" }, "Who each daemon answers to, and meets for its 1:1. A Field with no Conductor reports to the Navigator."),
    c.form(() => c.post({ reporting: boxes.find((b) => b[1].checked)[0] }), boxes.map(([, box, name, line]) => el("label", { class: "cs-choice" }, box, el("span", {}, el("b", {}, name), el("small", {}, line))))),
    el("h3", {}, "AS IT STANDS"),
    el("p", { class: "cs-dim" }, "Press a line to see the 1:1s those two have had."),
    ...stands(c)];
}
