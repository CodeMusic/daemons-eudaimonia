// E-89 to E-92 (CEREMONIES, docs/superpowers/specs/2026-12-13-ceremonies-design.md sections 2 and 3): the COMMS and
// CEREMONIES fly-outs beside THE DASHBOARD, each item's list (NEW until you open a row), and NEW FOR YOU under the
// dashboard's title. The rows are the server's (src/ceremonies.ts); NEW is kept there, for your account alone. Every word DRAFT.
import { $, api, el } from "./ui.js";

let items = null;
const flies = [["comms-open", "comms-menu"], ["ceremonies-open", "ceremonies-menu"]];

// ---- the fly-outs: a click or Enter opens one, Escape or a click outside closes it, arrows walk its items ----------
function shut(except = null) {
  for (const [b, m] of flies) if (m !== except) { $(m).hidden = true; $(b).setAttribute("aria-expanded", "false"); }
}
const entries = (m) => [...$(m).querySelectorAll("[role=menuitem]")].filter((x) => !x.hidden);
for (const [b, m] of flies) {
  $(b).addEventListener("click", (ev) => {
    ev.stopPropagation();
    const open = $(m).hidden;
    shut(m); $(m).hidden = !open; $(b).setAttribute("aria-expanded", String(open));
    if (open) entries(m)[0]?.focus();
  });
  $(m).addEventListener("keydown", (ev) => {
    const list = entries(m), at = list.indexOf(document.activeElement);
    if (ev.key === "Escape") { shut(); $(b).focus(); }
    else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      list[(at + (ev.key === "ArrowDown" ? 1 : list.length - 1)) % list.length]?.focus();
    } else return;
    ev.preventDefault();
  });
  $(m).addEventListener("click", (ev) => { if (ev.target.closest("[role=menuitem]")) shut(); });
}
document.addEventListener("click", () => shut());
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") shut(); });

// HR's tab is in COMMS now: COMMS shows pressed while HR is open (hr.js turns tab-hr)
new MutationObserver(() => $("comms-open").setAttribute("aria-pressed", $("tab-hr").getAttribute("aria-pressed")))
  .observe($("tab-hr"), { attributes: true, attributeFilter: ["aria-pressed"] });

// ---- one item's list --------------------------------------------------------------------------------------------
const when = (iso) => new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

async function seen(ids) {
  try { await api("POST", "/api/ceremonies/seen", { ids }); } catch { /* still opens; NEW stays until the next time */ }
}
// a row's page opens once it is marked, so leaving the page does not lose the mark; a new tab stays here and redraws
function go(r) {
  return (ev) => {
    if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey) { seen([r.id]).then(load); return; }
    ev.preventDefault();
    seen([r.id]).then(() => { location.href = r.href; });
  };
}

function row(r) {
  const open = el("a", { href: r.href, onclick: go(r) }, r.long);
  return el("tr", {},
    el("td", {}, r.fresh ? el("span", { class: "new-bubble" }, "NEW") : ""),
    el("td", {}, open, r.dates && el("small", { class: "dim" }, r.dates)),
    el("td", {}, el("span", { class: `heading heading-${r.heading.toLowerCase()}` }, r.heading), r.covers && el("small", { class: "dim" }, r.covers)),
    el("td", {}, when(r.when)));
}

export async function show(kind) {
  shut();
  const v = await api("GET", `/api/ceremonies/${kind}`);
  $("ceremony-title").textContent = v.name;
  $("ceremony-line").textContent = v.line;
  $("ceremony-body").replaceChildren(v.rows.length
    ? el("table", { class: "ceremony-list" },
        el("thead", {}, el("tr", {}, el("th", { "aria-label": "New" }, ""), el("th", {}, "CYCLE"), el("th", {}, "HEADING"), el("th", {}, "WHEN"))),
        el("tbody", {}, v.rows.map(row)))
    : el("p", { class: "dim" }, `No ${v.many} yet.`));
  $("ceremony").dataset.kind = kind;   // so a mark made meanwhile redraws it
  if (!$("ceremony").open) $("ceremony").showModal();
}

// ---- the fly-out's items, and NEW FOR YOU --------------------------------------------------------------------------
function menu() {
  const fresh = items.reduce((n, i) => n + i.fresh.length, 0);
  $("ceremonies-count").hidden = !fresh; $("ceremonies-count").textContent = String(fresh);
  $("ceremonies-menu").replaceChildren(...items.map((i) =>
    el("button", { role: "menuitem", onclick: () => show(i.kind).catch((e) => alert(e.message)) },
      i.name, i.fresh.length ? el("span", { class: "count" }, String(i.fresh.length)) : "", el("small", {}, i.line))));
}

function whatsNew() {
  const line = $("new-for-you"), parts = items.filter((i) => i.fresh.length).map((i) => {
    const n = i.fresh.length, words = `${n} new ${n === 1 ? i.one : i.many}`;
    // one new: straight to it; more: its list, already open
    return n === 1 ? el("a", { href: i.fresh[0].href, onclick: go(i.fresh[0]) }, words)
      : el("button", { class: "link", onclick: () => show(i.kind).catch((e) => alert(e.message)) }, words);
  });
  line.replaceChildren(el("span", { class: "dim" }, "NEW FOR YOU: "),
    ...(parts.length ? parts.flatMap((p, k) => (k ? [el("span", { class: "dim" }, "  ·  "), p] : [p])) : [el("span", { class: "dim" }, "Nothing new since you last looked.")]));
}

async function load() {
  try { items = (await api("GET", "/api/ceremonies")).items; } catch { items = null; }
  $("ceremonies-fly").hidden = $("new-for-you").hidden = !items;
  if (!items) return;
  menu(); whatsNew();
  if ($("ceremony").open) { const k = $("ceremony").dataset.kind; if (k) show(k).catch(() => {}); }
}
$("ceremony").addEventListener("close", () => { delete $("ceremony").dataset.kind; });

document.addEventListener("me", load);
