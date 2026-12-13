// E-65: HR, the tab beside THE DASHBOARD (src/hr.ts): PEOPLE, FIELDS, FEED and, for an admin, SETTINGS. At /#hr. Every word DRAFT.
import { $, ago, api, day, el } from "./ui.js";

const TABS = [["people", "PEOPLE"], ["fields", "FIELDS"], ["feed", "FEED"], ["settings", "SETTINGS"]];
const ROLES = { engineer: "Engineer", "resolution-conductor": "Resolution Conductor", "cadence-conductor": "Cadence Conductor", navigator: "Navigator" };
let v = null, why = "", tab = "people", open = null, daemons = null;

const face = (d, size = 48) => (d?.daemon != null ? el("img", { class: "sprite", src: `/sprite/${d.daemon}.png`, width: size, height: size, alt: "" })
  : el("span", { class: "sprite nobody", "aria-hidden": "true" }, "?"));
const name = (p) => (p?.daemonName ?? p?.lane ?? "").toUpperCase();
const of = (lane) => v.people.find((p) => p.lane === lane);
const field = (id) => v.fields.find((f) => f.id === id);
const shift = (s) => s && `on shift from ${s.start}, ${s.hours} h (${s.zone})`;
const said = (title, list, line) => list.length ? [el("h4", {}, title), el("ul", { class: "small" }, list.map((x) => el("li", {}, el("small", { class: "dim" }, day(x.at)), ` ${line?.(x) ?? ""}${x.words}`)))] : [];

function person(p) {
  const x = p.private, isOpen = open === p.lane;
  return el("article", { class: "person" }, el("div", { class: "person-head" }, face(p), el("div", { class: "grow" }, el("b", {}, name(p)),
      el("small", { class: "dim" }, [`${ROLES[p.role] ?? p.role}, ${p.lane}`, field(p.field)?.name, shift(p.shift)].filter(Boolean).join(" · ")))),
    el("p", { class: "small" }, el("span", { class: "dim" }, "TRUSTED TO "), p.rungs.length ? p.rungs.map((r) => r.replace(/-/g, " ")).join(", ") : "nothing alone yet"),
    el("p", { class: "small" }, el("span", { class: "dim" }, "FEATS "), p.feats.length ? p.feats.join("; ") : "none yet"),
    el("div", { class: "actions" }, el("button", { class: "link", onclick: () => { location.hash = `lane=${p.lane}`; } }, "Its page"),
      x && el("button", { class: "link", "aria-expanded": String(isOpen), onclick: () => { open = isOpen ? null : p.lane; draw(); } }, isOpen ? "Less" : "Its record")),
    x && isOpen && el("div", {}, el("p", { class: "small" }, el("span", { class: "dim" }, "STATERS "), String(x.staters)),
      said("REVIEWS", x.reviews), said("SELF-REVIEWS", x.selfReviews), said("1:1S", x.oneOnOnes, (o) => `with ${o.with === "user" ? "you" : o.with}: `),
      !x.reviews.length && !x.selfReviews.length && !x.oneOnOnes.length && el("p", { class: "dim small" }, "No review or 1:1 yet.")));
}

// T-777: an admin appoints the Conductors (the site refuses anyone else). `now`: who holds it; `send`: the company log's
// rulings, in turn, that give it to the one picked ("" is nobody)
function appoint(what, now, options, send) {
  if (!v.settings) return null;
  const s = el("select", { "aria-label": what }, el("option", { value: "" }, "nobody"), options), b = el("button", { disabled: true }, "APPOINT");
  const error = el("p", { class: "error", role: "alert" });
  s.value = now;
  s.addEventListener("change", () => { b.disabled = s.value === now; });
  b.addEventListener("click", async () => {
    if (now && !confirm("Someone holds this already. They will lose it, and what it lets them do.")) return;
    b.disabled = s.disabled = true; error.textContent = "";
    try { for (const r of send(s.value)) await api("POST", "/api/company/log", r); }
    catch (e) { error.textContent = e.message; b.disabled = s.disabled = false; return; }
    await load();
  });
  return el("div", {}, el("div", { class: "actions" }, s, b), error);
}
function cadence() {
  if (!v.cadence) return [];
  const now = v.cadence.daemon == null ? "" : String(v.cadence.daemon);
  if (v.settings && !daemons) api("GET", "/api/avatars").then((r) => {
    daemons = r.groups.flatMap((g) => g.daemons).sort((a, b) => a.name.localeCompare(b.name));
    if (tab === "fields") draw();
  }, () => {});
  return [el("article", { class: "panel" }, el("h3", {}, "EVERY FIELD"), el("p", { class: "dim" }, "Keeps them all on time, and has no lane of its own."),
    el("p", { class: "small" }, el("span", { class: "dim" }, "CADENCE CONDUCTOR "), v.cadence.daemonName ?? "nobody yet"),
    daemons && appoint("The Cadence Conductor", now, daemons.map((d) => el("option", { value: d.id }, d.name)), (x) => [{ do: "cadence", daemon: x ? Number(x) : null }]))];
}

const DRAW = {
  people: () => [el("div", { class: "people" }, v.people.map(person))],
  fields: () => [...cadence(), ...v.fields.map((f) => el("article", { class: "panel" }, el("h3", {}, f.name.toUpperCase()), el("p", { class: "dim" }, f.about),
    el("p", { class: "small" }, el("span", { class: "dim" }, "RESOLUTION CONDUCTOR "), f.conductor ? name(of(f.conductor)) : "nobody yet"),
    appoint(`${f.name}'s Resolution Conductor`, f.conductor ?? "", f.lanes.map((l) => el("option", { value: l }, of(l)?.daemonName ? `${name(of(l))} (${l})` : `${l}, no daemon yet`)),
      (x) => [x ? { do: "role", lane: x, role: "resolution-conductor" } : { do: "role", lane: f.conductor, role: "engineer" }]),
    el("div", { class: "field-lanes" }, f.lanes.map((l) => el("button", { class: "lane-chip", onclick: () => { location.hash = `lane=${l}`; } }, face(of(l), 32), el("span", {}, name(of(l)), el("small", { class: "dim" }, ` ${l}`)))))))],
  feed: () => [v.feed.length ? el("ul", { class: "pulls" }, v.feed.map((f) => el("li", { class: "pull" }, f.lane ? face(of(f.lane), 32) : null,
    el("span", { class: "pull-body" }, el("span", {}, f.lane && el("b", {}, `${name(of(f.lane))} `), f.what), el("small", { class: "dim" }, ago(f.at.replace(" ", "T")))))))
    : el("p", { class: "dim" }, "Nothing yet.")],
  settings: () => {
    const error = el("p", { class: "error", role: "alert" });
    const dial = (label, note, now, [min, max], send) => {
      const i = el("input", { type: "number", min, max, step: 1, value: now });
      i.addEventListener("change", async () => {
        error.textContent = "";
        try { v.settings = (await api("POST", "/api/hr", { ...send, to: i.valueAsNumber })).settings; } catch (e) { error.textContent = e.message; i.value = now; return; }
        now = i.valueAsNumber;
      });
      return el("label", { class: "dial" }, el("span", {}, label, el("small", { class: "dim" }, ` ${note}`)), i);
    };
    const s = v.settings, d = v.dials;
    return [el("p", { class: "dim" }, "Nothing acts on these yet: payday, the reviews and the letters will. The Fields, the Navigator and working hours are THE COMPANY's, in your menu."),
      dial("A daemon's year", "in Revolutions", s.year, d.year, { dial: "year" }), dial("Letters to you", "a week, at most", s.letters, d.letters, { dial: "letters" }),
      dial("A raise", "per cent", s.raise, d.raise, { dial: "raise" }),
      ...Object.entries(s.salaries).map(([r, n]) => dial(ROLES[r] ?? r, "staters a week", n, d.salary, { dial: "salary", role: r })), error];
  },
};

function draw() {
  const tabs = TABS.filter(([t]) => t !== "settings" || v?.settings);
  if (!tabs.some(([t]) => t === tab)) tab = "people";
  $("hr-tabs").replaceChildren(...tabs.map(([t, label]) => el("button", { class: "chip", "aria-pressed": String(t === tab), onclick: () => { tab = t; draw(); } }, label)));
  $("hr-body").replaceChildren(...(v ? DRAW[tab]() : [el("p", { class: "dim" }, why || "Reading the company…")]));
}
async function load() {
  try { v = (await api("GET", "/api/hr")).hr; why = v ? "" : "This site keeps no company."; } catch (e) { why = e.message; }
  draw();
}

const here = () => !$("hr").hidden;
function turn(to) {
  $("hr").hidden = !to; $("dashboard").hidden = to; if (to) { $("social").hidden = true; $("tab-social").setAttribute("aria-pressed", "false"); }   // SOCIAL
  $("tab-hr").setAttribute("aria-pressed", String(to)); $("tab-dashboard").setAttribute("aria-pressed", String(!to));
  if (to) load();
}
$("tab-hr").addEventListener("click", () => { turn(true); history.replaceState(null, "", "#hr"); });
$("tab-dashboard").addEventListener("click", () => { turn(false); history.replaceState(null, "", location.pathname); });
addEventListener("hashchange", () => { if (location.hash === "#hr") turn(true); });
document.addEventListener("me", () => { if (here()) load(); });
document.addEventListener("fields", () => { if (here()) load(); });   // E-59
if (location.hash === "#hr") turn(true);
