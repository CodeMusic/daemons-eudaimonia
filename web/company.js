// THE COMPANY'S SETTINGS (E-143; docs/superpowers/specs/2026-12-21-company-settings-design.md): one window for the whole
// company, over whatever page you are on. This is its frame: the head, the tabs (bar_model.js, as the fly-out has them),
// the path of names, and the question asked before a changed page is left. Each tab is a file of its own, whose draw(c)
// gives the page's nodes; `c` is the frame as a page sees it (below). Every word DRAFT.
import { api, el } from "./ui.js";
import { ask, sheet } from "./ask.js";
import { COMPANY, companyName, companyOver } from "./bar_model.js";
import * as bands from "./company_bands.js";
import * as farm from "./company_farm.js";
import * as harnesses from "./company_harnesses.js";
import * as hours from "./company_hours.js";
import * as reporting from "./company_reporting.js";

const PAGES = { farm, bands, harnesses, hours, reporting };
const TABS = COMPANY.filter((t) => PAGES[t.id]);

let d = null, v = null, at = { tab: "bands" }, page = { changed: false, keep: null }, saidFor = 0;
const title = el("h2", { id: "cs-title" }), tabs = el("div", { class: "cs-tabs", role: "tablist", "aria-label": "Settings" }), crumbs = el("p", { class: "cs-crumbs" });
const help = el("a", { class: "cs-sign", "data-help": "company", href: "/help?page=company", "aria-label": "HELP with this", title: "HELP (press ?)" }, "?");
const error = el("p", { class: "cs-error", role: "alert" }), said = el("p", { class: "cs-said", role: "status" }), body = el("div", { class: "cs-body", role: "tabpanel" });

function say(words, bad = false) {
  error.textContent = bad ? words : ""; said.textContent = bad ? "" : words;
  clearTimeout(saidFor);
  if (words && !bad) saidFor = setTimeout(() => { said.textContent = ""; }, 4000);
  if (bad && words) error.scrollIntoView({ block: "nearest" });
}

/** what a page is given */
const c = {
  /** the company as last read: /api/company's answer */
  get v() { return v; },
  get at() { return at; },
  say,
  /** one change, sent; what comes back takes its place in v. A page that shows the org draws again after it. */
  async post(b) {
    const r = await api("POST", "/api/company", b);
    v = { ...v, ...r };
    if (r.org) document.dispatchEvent(new CustomEvent("fields"));   // whatever else on the page draws the org
    return r;
  },
  /** read it all again, for a change made by another way in */
  async read() { v = await api("GET", "/api/company"); },
  /** do it, say why it can't be, and draw the page again when it was */
  async run(does, done = "") {
    say("");
    try { await does(); } catch (x) { say(x.message, true); return false; }
    draw(); if (done) say(done);
    return true;
  },
  go, draw, head,
  changed() { page.changed = true; },
  /** the page's own form, kept whole by its SAVE; `keep` sends it and throws what is wrong */
  form(keep, ...kids) {
    const f = el("form", { class: "cs-form", novalidate: true, onsubmit: (ev) => { ev.preventDefault(); void save(); } }, ...kids,
      el("div", { class: "cs-act" }, el("button", { class: "main" }, "SAVE")));
    for (const e of ["input", "change"]) f.addEventListener(e, () => { page.changed = true; });
    page.keep = keep;
    return f;
  },
};

async function save() {
  say("");
  try { await page.keep(); } catch (x) { say(x.message, true); return false; }
  page.changed = false;
  draw(); say("Saved.");
  return true;
}
/** a page with something changed is not left without a word */
async function mayLeave() {
  if (!page.changed) return true;
  const a = await ask({ title: "YOU CHANGED SOMETHING", words: "Save it before you go?",
    choices: [{ id: "back", name: "GO BACK" }, { id: "no", name: "DON'T SAVE" }, { id: "yes", name: "SAVE", main: true }] });
  if (a === "yes") return save();
  if (a === "no") page.changed = false;
  return a === "no";
}
/** to a tab, or a place within BANDS */
async function go(to) {
  if (!(await mayLeave())) return;
  PAGES[at.tab].left?.();
  at = { band: null, field: null, lane: null, ...to };
  say(""); draw(); body.scrollTop = 0;
}
async function shut() { if (await mayLeave()) { PAGES[at.tab].left?.(); d.close(); } }

/** the farm's name, with its logo beside it */
function head() {
  const name = companyName(v.farm?.name);
  title.textContent = v.farm?.name ? `${name} \u00B7 SETTINGS` : `${name} SETTINGS`;
  if (v.farm?.mark) title.prepend(el("a", { href: "/will", title: "UNIFIED & ALIGNED WILL", onclick: async (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); if (await mayLeave()) location.assign("/will"); } }, el("img", { class: v.farm.mark === "sprout" ? "cs-mark" : "cs-mark cs-drawn", src: `/farm-mark?v=${v.farm.mark}${v.farm.colours.accent.slice(1)}${v.farm.colours.ok.slice(1)}`, alt: "UNIFIED & ALIGNED WILL" })));   // E-162; E-83: it opens the meeting
}
function draw() {
  page = { changed: false, keep: null };
  const name = companyName(v.farm?.name), you = v.you?.first || v.you?.name, one = TABS.find((t) => t.id === at.tab);
  head();
  tabs.replaceChildren(...TABS.map((t) => el("button", { type: "button", role: "tab", "aria-selected": String(t.id === at.tab), title: t.line, onclick: () => go({ tab: t.id }) }, t.name)));
  tabs.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  const nodes = PAGES[at.tab].draw(c), path = [[you ? `${name} (${you})` : name, { tab: "bands" }], ...(PAGES[at.tab].path?.(c) ?? [[one.name, null]])];
  crumbs.replaceChildren(...path.flatMap(([words, to], i) => [i ? " \u2192 " : "", i === path.length - 1 ? el("b", { "aria-current": "page" }, words) : el("button", { type: "button", onclick: () => go(to) }, words)]));
  help.dataset.helpTo = companyOver(location.pathname, location.search, location.hash, at);
  body.replaceChildren(...nodes.flat().filter(Boolean));
}

function make() {
  sheet("/company.css");
  d = el("dialog", { id: "cs", "aria-labelledby": "cs-title" },
    el("header", { class: "cs-head" }, title, help, el("button", { type: "button", class: "cs-sign", "aria-label": "Close", onclick: shut }, "\u2715")), tabs, crumbs, error, said, body);
  d.addEventListener("keydown", (ev) => { if (ev.key === "Escape") { ev.preventDefault(); void shut(); } });
  d.addEventListener("cancel", (ev) => { ev.preventDefault(); void shut(); });   // a phone's Back
  document.body.append(d);
}

/** opened at a tab, or a place in BANDS: {tab, band?, field?, lane?} */
export async function openCompany(to) {
  if (!d) make();
  if (d.open) return go(to);
  at = { band: null, field: null, lane: null, ...to };
  for (const p of Object.values(PAGES)) p.fresh?.();
  title.textContent = "SETTINGS"; tabs.replaceChildren(); crumbs.replaceChildren(); say("");
  body.replaceChildren(el("p", { class: "cs-dim" }, "Reading the company\u2026"));
  d.showModal();
  try { await c.read(); draw(); } catch (x) { body.replaceChildren(); say(x.message, true); }
}
