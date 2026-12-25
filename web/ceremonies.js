// E-89 to E-92 (CEREMONIES, docs/superpowers/specs/2026-12-13-ceremonies-design.md sections 2 and 3): the COMMS and
// CEREMONIES fly-outs beside THE DASHBOARD, each item's list (NEW until you open a row), and NEW FOR YOU under the
// dashboard's title. The rows are the server's (src/ceremonies.ts); NEW is kept there, for your account alone. Every word DRAFT.
import { $, api, el } from "./ui.js";
import { dayColours, dayTile, player } from "./syncup.js";   // E-93
import { call, list as oneoneList } from "./oneone.js";   // E-96
import { list as parallaxList } from "./parallax.js";   // E-100
import { list as adhocList } from "./adhoc.js";   // E-101
import { lockedCard } from "./locked.js";   // E-164
import { reacts } from "./reacts.js";   // E-170
import { whoami } from "./app.js";

let items = null, latent = null, refinement = [], gameplan = false;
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

// E-164: beneath what is open: what a guest isn't given, as noise; and for a member, whether guests read it
const PART = { all: "Guests can read this. ", part: "Guests can read part of this. ", none: "Members only. " };
/** `on`: the one ceremony that is open, to react to */
function foot(v = {}, kind = "", on = null) {
  const err = el("p", { class: "error small", role: "alert" }), g = v.guests, next = g?.next ?? g?.read === "none";   // E-166: a 1:1 can wait for somebody's yes
  const say = async (read) => {
    err.textContent = "";
    try { foot({ guests: (await api("POST", "/api/ceremonies/guests", { id: g.id, read })).guests }, "", on); }
    catch (e) { err.textContent = e.message; }
  };
  $("ceremony-foot").replaceChildren(...[on && reacts(on, whoami()?.level === "guest"), v.locked && lockedCard(kind, `ceremony ${kind}`),
    g && el("p", { class: "dim small" }, g.line ? `${g.line} ` : PART[g.read], g.may && el("button", { class: "link", onclick: () => say(next) }, next ? "Let guests read it" : "Members only")),
    g && err].filter(Boolean));
}
const none = (v, words) => (v.locked ? "" : el("p", { class: "dim" }, words));

// E-93: SyncUps, a Field at a time, each with its WEEK and DAY; a row opens the player here
let field = null, stopping = null;
async function syncups(v) {
  const cs = await dayColours(), fields = [...new Set(v.rows.map((r) => r.field))];
  if (!fields.includes(field)) field = fields[0] ?? null;
  const rows = v.rows.filter((r) => r.field === field);
  $("ceremony-body").replaceChildren(
    el("div", { class: "filters", role: "group", "aria-label": "Field" }, fields.map((f) => el("button", { class: "chip", "aria-pressed": String(f === field),
      onclick: () => { field = f; syncups(v); } }, f.toUpperCase()))),
    rows.length ? el("table", { class: "ceremony-list" },
      el("thead", {}, el("tr", {}, el("th", { "aria-label": "New" }, ""), el("th", {}, "CYCLE"), el("th", {}, "WEEK"), el("th", {}, "DAY"), el("th", {}, "WHAT"))),
      el("tbody", {}, rows.map((r) => el("tr", {},
        el("td", {}, r.fresh ? el("span", { class: "new-bubble" }, "NEW") : ""),
        el("td", {}, el("a", { href: r.href, onclick: (ev) => { ev.preventDefault(); openSyncup(r); } }, r.long), el("small", { class: "dim" }, r.heading)),
        el("td", {}, `WEEK ${r.week}`), el("td", {}, dayTile(r.day, cs), el("small", { class: "dim" }, r.dates)), el("td", {}, el("small", { class: "dim" }, r.covers))))))
    : none(v, `No ${v.many} yet: the first is made at the next working day's first wake.`));
}
async function openSyncup(r) {
  const [cycle, f, wd] = r.href.slice("#syncup=".length).split("/").map(decodeURIComponent);
  seen([r.id]).then(load);
  const s = (await api("GET", `/api/syncup/${encodeURIComponent(cycle)}/${encodeURIComponent(f)}/${encodeURIComponent(wd)}`)).syncup;
  $("ceremony-title").textContent = `SYNCUP: ${f.toUpperCase()}`;
  $("ceremony-line").textContent = "Each lane: what it is working on, what it finished, what blocks it.";
  $("ceremony").dataset.kind = "";   // a redraw does not take the player away
  stopping?.();
  stopping = player($("ceremony-body"), s, { cycle, field: f, wd }, () => show("syncups"));
  foot(s, "A REPORT", r.id);
  if (!$("ceremony").open) $("ceremony").showModal();
}
$("ceremony").addEventListener("close", () => { stopping?.(); stopping = null; });

// E-101: an ad-hoc meeting, in the SyncUp's player
async function openAdhoc(r) {
  const [cycle, id] = r.href.slice("#adhoc=".length).split("/");
  seen([r.id]).then(load);
  const s = (await api("GET", `/api/adhoc/${encodeURIComponent(cycle)}/${encodeURIComponent(id)}`)).adhoc;
  $("ceremony-title").textContent = `AD-HOC: ${s.topic}`;
  $("ceremony-line").textContent = `Called by ${s.by}${s.ticket ? `, about ${s.ticket}${s.ticketTitle ? ` (${s.ticketTitle})` : ""}` : ""}. Their question is the first hand.`;
  $("ceremony").dataset.kind = "";
  stopping?.();
  stopping = player($("ceremony-body"), s, { cycle, field: "AD-HOC", adhoc: id }, () => show("adhoc"));
  foot(s, "A REPORT", r.id);
  if (!$("ceremony").open) $("ceremony").showModal();
}

// E-96: a 1:1, opened in its call view
async function openOneone(r) {
  const [cycle, pair] = r.href.slice("#oneone=".length).split("/");
  seen([r.id]).then(load);
  const one = (await api("GET", `/api/oneone/${encodeURIComponent(cycle)}/${encodeURIComponent(pair)}`)).oneone;
  $("ceremony-title").textContent = `1:1: ${one.manager === "navigator" ? "YOU" : one.manager.toUpperCase()} ← ${one.report.toUpperCase()}`;
  $("ceremony-line").textContent = one.live ? "Its opener was made ahead; the rest is yours, live." : one.withPerson ? "Its opener was made ahead; the rest was held live." : "Made ahead, between two daemons. Click the small box to swap who fills the frame.";
  $("ceremony").dataset.kind = "";
  stopping?.();
  stopping = call($("ceremony-body"), one, { cycle, pair }, () => show("oneones"));
  foot(one, "", r.id);
  if (!$("ceremony").open) $("ceremony").showModal();
}

// E-100: a Parallax, opened in the same call view
async function openParallax(r) {
  const [cycle, pair] = r.href.slice("#parallax=".length).split("/");
  seen([r.id]).then(load);
  const one = (await api("GET", `/api/parallax/${encodeURIComponent(cycle)}/${encodeURIComponent(pair)}`)).parallax;
  $("ceremony-title").textContent = `PARALLAX: ${one.a.toUpperCase()} ⇄ ${one.b === "navigator" ? "YOU" : one.b.toUpperCase()}`;
  $("ceremony-line").textContent = one.live ? "Its opener was made ahead; the rest is yours, live. No status: three questions." : `${one.group}. Made ahead, between two daemons: three questions, no status.`;
  $("ceremony").dataset.kind = "";
  stopping?.();
  stopping = call($("ceremony-body"), one, { cycle, pair }, () => show("parallax"), "parallax");
  foot(one, "", r.id);
  if (!$("ceremony").open) $("ceremony").showModal();
}

export async function show(kind) {
  shut();
  const v = await api("GET", `/api/ceremonies/${kind}`);
  foot(v, v.one?.toUpperCase());
  if (kind === "oneones") {
    $("ceremony-title").textContent = `${v.symbol} ${v.name}`; $("ceremony-line").textContent = v.line;
    $("ceremony").dataset.kind = kind;
    await oneoneList($("ceremony-body"), v, (r) => openOneone(r).catch((e) => alert(e.message)));
    if (!$("ceremony").open) $("ceremony").showModal();
    return;
  }
  if (kind === "adhoc") {
    $("ceremony-title").textContent = `${v.symbol} ${v.name}`; $("ceremony-line").textContent = v.line;
    $("ceremony").dataset.kind = kind;
    await adhocList($("ceremony-body"), v, (r) => openAdhoc(r).catch((e) => alert(e.message)));
    if (!$("ceremony").open) $("ceremony").showModal();
    return;
  }
  if (kind === "parallax") {
    $("ceremony-title").textContent = `${v.symbol} ${v.name}`; $("ceremony-line").textContent = v.line;
    $("ceremony").dataset.kind = kind;
    await parallaxList($("ceremony-body"), v, (r) => openParallax(r).catch((e) => alert(e.message)));
    if (!$("ceremony").open) $("ceremony").showModal();
    return;
  }
  if (kind === "syncups") {
    $("ceremony-title").textContent = `${v.symbol} ${v.name}`; $("ceremony-line").textContent = v.line;
    $("ceremony").dataset.kind = kind;
    await syncups(v);
    if (!$("ceremony").open) $("ceremony").showModal();
    return;
  }
  $("ceremony-title").textContent = `${v.symbol} ${v.name}`;
  $("ceremony-line").textContent = v.line;
  $("ceremony-body").replaceChildren(v.rows.length
    ? el("table", { class: "ceremony-list" },
        el("thead", {}, el("tr", {}, el("th", { "aria-label": "New" }, ""), el("th", {}, "CYCLE"), el("th", {}, "HEADING"), el("th", {}, "WHEN"))),
        el("tbody", {}, v.rows.map(row)))
    : none(v, `No ${v.many} yet.`));
  $("ceremony").dataset.kind = kind;   // so a mark made meanwhile redraws it
  if (!$("ceremony").open) $("ceremony").showModal();
}

// ---- the fly-out's items, and NEW FOR YOU --------------------------------------------------------------------------
function menu() {
  const fresh = items.reduce((n, i) => n + i.fresh.length, 0);
  $("ceremonies-count").hidden = !fresh; $("ceremonies-count").textContent = String(fresh);
  $("ceremonies-menu").replaceChildren(...items.map((i) =>
    el("button", { role: "menuitem", onclick: () => show(i.kind).catch((e) => alert(e.message)) },
      `${i.symbol} ${i.name}`, i.fresh.length ? el("span", { class: "count" }, String(i.fresh.length)) : "", el("small", {}, i.line))),
    el("a", { class: "fly-foot", href: "/ceremonies", role: "menuitem" }, "EVERY CEREMONY, on one page"),   // E-84
    // E-126, E-130: the picks for the next cycle, on their own page, one a band
    ...(refinement ?? []).map((r) => el("a", { class: "fly-foot", href: r.href, role: "menuitem" }, `🔍 ${r.name}: pick the next cycle's tickets`)),
    gameplan && el("a", { class: "fly-foot", href: "/gameplan", role: "menuitem" }, "⛳️ GAMEPLAN: the next cycle's estimates"),
    // E-102: the fly-out's foot, from THE DIALS' LATENT credit
    ...(latent ? [el("a", { class: "fly-foot", href: "/dials#latent", role: "menuitem" }, `LATENT: ${latent.credit} in credit, next ${latent.next === "the next cycle" ? "is the next cycle" : `in ${latent.next.split(" ")[0]}`}`)] : []));
}

function whatsNew() {
  const line = $("new-for-you"), parts = items.filter((i) => i.fresh.length).map((i) => {
    const n = i.fresh.length, words = `${n} new ${n === 1 ? i.one : i.many}`;
    // one new: straight to it; more: its list, already open
    if (n === 1 && i.kind === "oneones") return el("a", { href: i.fresh[0].href, onclick: (ev) => { ev.preventDefault(); openOneone(i.fresh[0]).catch((e) => alert(e.message)); } }, words);
    if (n === 1 && i.kind === "adhoc") return el("a", { href: i.fresh[0].href, onclick: (ev) => { ev.preventDefault(); openAdhoc(i.fresh[0]).catch((e) => alert(e.message)); } }, words);
    if (n === 1 && i.kind === "parallax") return el("a", { href: i.fresh[0].href, onclick: (ev) => { ev.preventDefault(); openParallax(i.fresh[0]).catch((e) => alert(e.message)); } }, words);
    if (n === 1 && i.kind === "syncups") return el("a", { href: i.fresh[0].href, onclick: (ev) => { ev.preventDefault(); openSyncup(i.fresh[0]).catch((e) => alert(e.message)); } }, `${words} (${i.fresh[0].field})`);
    return n === 1 ? el("a", { href: i.fresh[0].href, onclick: go(i.fresh[0]) }, words)
      : el("button", { class: "link", onclick: () => show(i.kind).catch((e) => alert(e.message)) }, words);
  });
  line.replaceChildren(el("span", { class: "dim" }, "NEW FOR YOU: "),
    ...(parts.length ? parts.flatMap((p, k) => (k ? [el("span", { class: "dim" }, "  ·  "), p] : [p])) : [el("span", { class: "dim" }, "Nothing new since you last looked.")]));
}

async function load() {
  try { ({ items, latent, refinement, gameplan } = await api("GET", "/api/ceremonies")); } catch { items = null; }
  $("ceremonies-fly").hidden = $("new-for-you").hidden = !items;
  if (!items) return;
  menu(); whatsNew();
  // THE MANIFOLD WORKSPACE's MEET tab lands here: the fly-out already open
  if (location.hash === "#ceremonies" && $("ceremonies-menu").hidden) $("ceremonies-open").click();
  if ($("ceremony").open) { const k = $("ceremony").dataset.kind; if (k) show(k).catch(() => {}); }
}
$("ceremony").addEventListener("close", () => { delete $("ceremony").dataset.kind; });

document.addEventListener("me", load);
// a link to one SyncUp: #syncup=<cycle>/<Field>/W<w>D<d>
async function fromHash() {
  const m = /^#syncup=(R\d+(?:C\d+[FHL]|L))\/([^/]+)\/(W\dD\d)$/.exec(location.hash);
  if (m) openSyncup({ id: `syncups:${m[1]}-${decodeURIComponent(m[2])}-${m[3]}`, href: m[0] }).catch(() => {});
  const o = /^#oneone=(R\d+(?:C\d+[FHL]|L))\/([a-z0-9-]+)$/.exec(location.hash);
  if (o) openOneone({ id: `oneones:${o[1]}-${o[2]}`, href: o[0] }).catch(() => {});
  const x = /^#parallax=(R\d+(?:C\d+[FHL]|L))\/([a-z0-9-]+)$/.exec(location.hash);
  if (x) openParallax({ id: `parallax:${x[1]}-${x[2]}`, href: x[0] }).catch(() => {});
  const k = /^#ceremony=([a-z]+)$/.exec(location.hash);   // E-84: one kind's list, from /ceremonies
  if (k) show(k[1]).catch(() => {});
  const h = /^#adhoc=(R\d+(?:C\d+[FHL]|L))\/([a-z0-9-]+)$/.exec(location.hash);
  if (h) openAdhoc({ id: `adhoc:${h[1]}-${h[2]}`, href: h[0] }).catch(() => {});
}
addEventListener("hashchange", fromHash);
document.addEventListener("me", fromHash, { once: true });
