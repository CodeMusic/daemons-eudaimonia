// E-131 (the user, 2026-12-17: "as form appears and builds"): who is building a Campaign or a Quest, over the page. The whole
// MANIFOLD, those building it lit; each open Challenge a light where it rests; each finished one part of the form at the top.
// Read again each minute, so one that is finished meanwhile rises while you watch. Every word DRAFT.
import { api, el, plural } from "./ui.js";
import { builtOf, PIECES_MOST, shapeOf } from "./form_model.js";

const LIGHTS_MOST = 12, LIST_STEP = 8, RISE_MOST = 8, EVERY = 60_000, HUES = 8;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const svg = (tag, props = {}, ...kids) => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
  e.append(...kids); return e;
};
/** a Field keeps its colour wherever it is shown; past the last colour, and with no Field, it is grey */
const hue = (field) => (field && field.hue < HUES ? `mf-h${field.hue}` : "mf-h-none");
const newest = (a, b) => b.closed.localeCompare(a.closed);

/** open it for a Campaign (G-1) or a Quest (Q-1); `ticket` opens a Challenge, `closed` is called when it is put away */
export function openForm(id, { ticket, closed = () => {} }) {
  let v = null, chosen = "all", shown = LIST_STEP;
  const title = el("h2", {}, "Reading it…"), chart = el("div", { class: "mf-chart" }), panel = el("aside", { class: "mf-panel", "aria-live": "polite" });
  const err = el("p", { class: "error", role: "alert" });
  const d = el("dialog", { class: "go-goal mf", "aria-label": "Who is building it" },
    el("div", { class: "dialog-head" }, el("div", {}, el("p", { class: "go-term" }, "WHO IS BUILDING IT"), title), el("button", { "aria-label": "Close", onclick: () => d.close() }, "✕")),
    err, el("div", { class: "mf-page" }, chart, panel));

  const fields = () => v.bands.flatMap((b) => b.fields);
  const fieldOf = (fid) => fields().find((f) => f.id === fid);
  /** what is chosen, and the Challenges under it */
  const under = (key) => {
    const [kind, at] = key.split(":");
    return kind === "all" ? v.pieces : v.pieces.filter((p) => p[kind] === at);
  };
  const said = (its) => { const n = (s) => its.filter((p) => p.state === s).length; return `${n("work")} at work, ${n("next")} waiting, ${n("done")} done`; };

  /** the open Challenges that rest in one place, each a light */
  const lights = (its) => {
    const open = its.filter((p) => p.state !== "done").sort((a, b) => (a.state === "work" ? 0 : 1) - (b.state === "work" ? 0 : 1));
    return el("span", { class: "mf-lights", "aria-hidden": "true" }, open.slice(0, LIGHTS_MOST).map((p) => el("i", { class: p.state === "work" ? "on" : "", title: `${p.id} ${p.title} · ${p.status}` })),
      open.length > LIGHTS_MOST && el("span", { class: "dim small" }, `+${open.length - LIGHTS_MOST}`));
  };
  const node = (key, name, cls, ...kids) => {
    const its = under(key);
    return el("button", { class: `mf-node ${cls}${its.length ? " lit" : ""}${its.some((p) => p.state === "work") ? " at-work" : ""}`, "data-key": key, "aria-pressed": String(chosen === key),
                          "aria-label": `${name}: ${said(its)}`, title: `${name}: ${said(its)}`, onclick: () => { chosen = key; shown = LIST_STEP; mark(); side();
                            if (panel.offsetTop > chart.offsetTop) panel.scrollIntoView({ block: "start" }); } }, kids);   // on a phone the panel is under the chart
  };
  const picture = (sprite, player, own) => (own || sprite != null ? el("img", { class: "sprite", src: own ?? `/sprite/${sprite}.png`, width: 48, height: 48, alt: "" })
    : player ? el("img", { class: "sprite", src: "/art/player.png", width: 48, height: 48, alt: "" }) : el("span", { class: "go-nobody" }, "?"));
  const seat = (s, role) => node(`lane:${s.lane}`, `${s.name}, the ${s.lane} channel`, "mf-seat", role && el("span", { class: "mf-role" }, role), picture(s.sprite), el("span", { class: "mf-name" }, s.name), lights(under(`lane:${s.lane}`)));

  /** the form: its outline, and the pieces that are there, stacked by the Field that made them */
  const form = () => {
    const n = Math.min(v.pieces.length, PIECES_MOST), cells = shapeOf(v.id, n), done = v.pieces.filter((p) => p.state === "done");
    const built = builtOf(n, v.pieces.length, [...fields().map((f) => [f.id, done.filter((p) => p.field === f.id).length]), [null, done.filter((p) => !p.field).length]]);
    if (!n) return svg("svg", { class: "mf-form", viewBox: "-1 -1 2 2", "aria-hidden": "true" });
    const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]), x0 = Math.min(...xs) - 1, y0 = Math.min(...ys) - 1;
    const g = svg("svg", { class: "mf-form", viewBox: `${x0} ${y0} ${Math.max(...xs) - x0 + 1} ${Math.max(...ys) - y0 + 1}`, "aria-hidden": "true" });
    cells.forEach(([x, y], i) => {
      const there = i < built.length, r = svg("rect", { x: x - 0.44, y: y - 0.44, width: 0.88, height: 0.88, rx: 0.16, class: there ? `there ${hue(fieldOf(built[i]))}` : "outline" });
      if (there) r.append(svg("title", {}, fieldOf(built[i])?.name ?? "In no Field"));
      g.append(r);
    });
    return g;
  };

  /** who navigates a band: the daemons in its places (E-147), else the company's own Navigator */
  const navigates = (b) => (b.navigators?.length ? b.navigators.map((n) => n.name).join(" and ") : v.navigator ? (v.navigator.you ? "you" : v.navigator.name) : "nobody yet");
  function draw(risen = []) {
    const focus = chart.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const homeless = v.pieces.filter((p) => !p.band), done = v.pieces.filter((p) => p.state === "done").length;
    title.textContent = v.title;
    chart.replaceChildren(
      node("all", v.title, "mf-top", form(), el("span", { class: "mf-count" }, v.pieces.length ? `${done} of ${plural(v.pieces.length, "Challenge")} done` : "No Challenges yet"), lights(homeless)),
      el("div", { class: "mf-bands" }, v.bands.map((b) => el("section", { class: "mf-band" },
        node(`band:${b.id}`, `${b.name}, its Navigator ${navigates(b)}`, "mf-seat mf-navigator", el("span", { class: "mf-role" }, `${b.icon} ${b.name}`), el("span", { class: "mf-role dim" }, "NAVIGATOR"),
          b.navigators?.length ? picture(b.navigators[0].sprite, true) : picture(v.navigator?.sprite, !!v.navigator, v.navigator?.picture), el("span", { class: "mf-name" }, navigates(b)), lights(under(`band:${b.id}`).filter((p) => !p.field))),
        el("div", { class: "mf-fields" }, b.fields.length ? b.fields.map((f) => {
          const head = f.seats.find((s) => s.lane === f.conductor), rest = f.seats.filter((s) => s !== head);
          return el("div", { class: "mf-field" },
            node(`field:${f.id}`, `${f.name}, a Field`, "mf-field-name", el("span", {}, el("i", { class: `mf-key ${hue(f)}` }), ` ${f.icon} ${f.name}`), lights(under(`field:${f.id}`).filter((p) => !p.lane))),
            el("div", { class: "mf-head" }, head ? seat(head, "CONDUCTOR") : el("p", { class: "dim small" }, "No Conductor yet")),
            rest.length > 0 && el("p", { class: "mf-role dim" }, `${b.name} workers`), el("div", { class: "mf-seats" }, rest.map((s) => seat(s))));
        }) : el("p", { class: "dim small" }, "No Fields yet"))))));
    if (focus) chart.querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus();
    requestAnimationFrame(() => { lines(); rise(risen); });
  }
  const mark = () => { for (const n of chart.querySelectorAll(".mf-node")) n.setAttribute("aria-pressed", String(n.dataset.key === chosen)); };

  /** who answers to whom: the form to each band's Navigator, and on to its Fields */
  function lines() {
    chart.querySelector(".mf-lines")?.remove();
    const box = chart.getBoundingClientRect(), at = (n, low) => { const b = n.getBoundingClientRect(); return [b.left - box.left + chart.scrollLeft + b.width / 2, (low ? b.bottom : b.top) - box.top + chart.scrollTop]; };
    const s = svg("svg", { class: "mf-lines", "aria-hidden": "true", width: chart.scrollWidth, height: chart.scrollHeight });
    const join = (a, b) => { const [x, y] = at(a, true), [u, w] = at(b, false), m = (y + w) / 2; s.append(svg("path", { d: `M${x},${y}V${m}H${u}V${w}`, class: b.classList.contains("lit") ? "lit" : "" })); };
    for (const b of chart.querySelectorAll(".mf-band")) {
      const nav = b.querySelector(".mf-navigator");
      join(chart.querySelector(".mf-top"), nav);
      for (const f of b.querySelectorAll(".mf-field-name")) join(nav, f);
    }
    chart.prepend(s);
  }

  /** finished Challenges go from whoever finished them up into the form, and its pieces settle as they arrive */
  function rise(them) {
    if (still() || !them.length) return;
    const box = chart.getBoundingClientRect(), to = chart.querySelector(".mf-form").getBoundingClientRect();
    them.slice(0, RISE_MOST).forEach((p, i) => {
      const from = (chart.querySelector(p.lane ? `[data-key="lane:${p.lane}"]` : p.field ? `[data-key="field:${p.field}"]` : p.band ? `[data-key="band:${p.band}"]` : ".mf-top") ?? chart).getBoundingClientRect();
      const l = el("i", { class: `mf-riser ${hue(fieldOf(p.field))}` }), x = from.left - box.left + chart.scrollLeft + from.width / 2, y = from.top - box.top + chart.scrollTop;
      const u = to.left - box.left + chart.scrollLeft + to.width / 2, w = to.top - box.top + chart.scrollTop + to.height / 2;
      chart.append(l);
      l.animate([{ transform: `translate(${x}px, ${y}px) scale(.6)`, opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: `translate(${(x + u) / 2}px, ${Math.min(y, w) + (y - w) * 0.25}px)`, opacity: 1, offset: 0.6 },
                 { transform: `translate(${u}px, ${w}px) scale(1.2)`, opacity: 0 }], { duration: 1500, delay: i * 160, easing: "ease-in-out", fill: "both" }).finished.finally(() => l.remove()).catch(() => {});
    });
    const there = [...chart.querySelectorAll(".mf-form .there")];
    there.forEach((r, i) => r.animate([{ opacity: 0, transform: "translateY(.5px) scale(.2)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 500 + (1300 * i) / there.length, easing: "ease-out", fill: "backwards" }));
  }

  /** the panel: what is chosen, and the Challenges under it */
  function side() {
    const [kind, at] = chosen.split(":"), its = under(chosen), head = [];
    if (kind === "all") head.push(el("h3", {}, "THE WHOLE OF IT"), v.why && el("p", {}, v.why));
    if (kind === "band") { const b = v.bands.find((x) => x.id === at); head.push(el("h3", {}, `${b.icon} ${b.name}`), el("p", { class: "dim small" }, `A band. Its Navigator: ${navigates(b)}`)); }
    if (kind === "field") { const f = fieldOf(at), c = f.seats.find((s) => s.lane === f.conductor); head.push(el("h3", {}, `${f.icon} ${f.name}`), el("p", { class: "dim small" }, `A Field: ${f.about}. Its Conductor: ${c?.name ?? "nobody yet"}`)); }
    if (kind === "lane") {
      const f = fields().find((x) => x.seats.some((s) => s.lane === at)), s = f.seats.find((x) => x.lane === at);
      head.push(el("h3", {}, s.name), el("p", { class: "dim small" }, `${s.lane === f.conductor ? "Conductor of" : "Works in"} ${f.name}, the ${s.lane} channel${s.role ? `: ${s.role}` : ""}`), el("p", { class: "small" }, el("a", { href: `/dashboard#lane=${encodeURIComponent(at)}` }, "Its page, on THE DASHBOARD")));
    }
    const list = (name, some) => some.length > 0 && el("section", {}, el("h4", {}, `${name} (${some.length})`),
      el("ul", {}, some.slice(0, shown).map((p) => el("li", {}, el("button", { class: "link tid", onclick: () => ticket(p.id) }, p.id), ` ${p.title}`))),
      some.length > shown && el("button", { class: "small", onclick: () => { shown += 20; side(); } }, "MORE"));
    const by = kind === "all" ? [...fields(), null].map((f) => [f, its.filter((p) => p.state === "done" && p.field === (f?.id ?? null)).length]).filter(([, n]) => n) : [];
    panel.replaceChildren(...[...head, el("p", { class: "go-facts" }, its.length ? said(its) : "No part in this one."),
      by.length > 0 && el("section", {}, el("h4", {}, "BUILT BY"), el("ul", { class: "mf-by" }, by.map(([f, n]) => el("li", {}, el("i", { class: `mf-key ${hue(f)}` }), ` ${f?.name ?? "In no Field"}: ${n}`))),
        v.pieces.length > PIECES_MOST && el("p", { class: "dim small" }, `${v.pieces.length} Challenges, in a form of ${PIECES_MOST} pieces.`)),
      list("AT WORK", its.filter((p) => p.state === "work")), list("WAITING", its.filter((p) => p.state === "next")), list("DONE", its.filter((p) => p.state === "done").sort(newest))].filter(Boolean));
  }

  async function read() {
    try {
      const was = v && new Set(v.pieces.filter((p) => p.state === "done").map((p) => p.id)), now = await api("GET", `/api/form?of=${encodeURIComponent(id)}`);
      if (!d.open || (v && JSON.stringify(now) === JSON.stringify(v))) return;
      v = now; err.textContent = "";
      const done = v.pieces.filter((p) => p.state === "done").sort(newest);
      if (chosen !== "all" && !chart.querySelector(`[data-key="${CSS.escape(chosen)}"]`)) chosen = "all";
      draw(was ? done.filter((p) => !was.has(p.id)) : done); side();
    } catch (e) { err.textContent = v ? `Not read again just now: ${e.message}` : e.message; }
  }
  const again = setInterval(() => { if (!document.hidden) void read(); }, EVERY), fit = new ResizeObserver(() => { if (v) lines(); });
  d.addEventListener("close", () => { clearInterval(again); fit.disconnect(); d.remove(); closed(); });
  document.body.append(d); d.showModal(); fit.observe(chart);
  void read();
}
