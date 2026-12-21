// HELP (src/help.ts). /help?page=dashboard is that page's own help (E-140, help_page.js), and /help alone is help's own.
// /help?all is everything: search every page of the wiki, the house words and how the company works, as you type. Nothing
// typed leaves the page: the whole index is fetched once and searched here (help_search.js). /help?q=words searches,
// /help#<id> opens one entry; with nothing asked, everything is listed by group, the words A to Z. Every word DRAFT.
import { $, api, el } from "./ui.js";
import { md } from "./md.js";
import { search, snippet } from "./help_search.js";
import { drawPage } from "./help_page.js";
import { PAGES } from "./help_pages.js";

const GROUPS = [[null, "EVERYTHING"], ["SITE", "THE SITE"], ["WORDS", "WORDS"], ["HOW WE WORK", "HOW WE WORK"]];
const ABOUT = { SITE: "Every page of the site, and how to use it", WORDS: "The house words, A to Z", "HOW WE WORK": "How the company of daemons works: cycles, tickets, letters, pay" };
let entries = [], byId = new Map(), group = null;

/** a link in an entry: another entry stays here; a page of the site or the web opens as itself */
function link(href, words) {
  if (href.startsWith("/help#")) return el("a", { href: href.slice(5) }, words);   // stays on this page, the search kept
  if (/^https?:\/\//.test(href)) return el("a", { href, target: "_blank", rel: "noopener" }, words);
  if (href.startsWith("/")) return el("a", { href }, words);
  return null;
}

function marked({ text, marks }) {
  const out = []; let at = 0;
  for (const [a, b] of marks) { out.push(text.slice(at, a), el("mark", {}, text.slice(a, b))); at = b; }
  out.push(text.slice(at));
  return out;
}

function row(e, q) {
  return el("li", {}, el("a", { href: `#${e.id}`, class: "help-hit" },
    el("span", { class: "help-tag" }, e.group),
    el("strong", {}, e.title), e.page && e.page !== e.title ? el("span", { class: "dim" }, ` · ${e.page}`) : "",
    el("p", { class: "dim small" }, q ? marked(snippet(e.text, q)) : snippet(e.text, "").text)));
}

const asks = () => new URLSearchParams(location.search);
/** the page whose help this is, or null when everything is asked for */
const pageAsked = () => (location.hash.length > 1 || asks().has("q") || asks().has("all") ? null : Object.hasOwn(PAGES, asks().get("page") ?? "") ? asks().get("page") : "help");

function draw() {
  const page = pageAsked();
  $("help-page").hidden = page === null; $("help-all").hidden = page !== null;
  if (page !== null) return drawPage($("help-page"), page, entries, link);
  document.title = "HELP · EUDAIMONIA";
  const q = $("help-q").value.trim(), open = location.hash.slice(1) && byId.get(decodeURIComponent(location.hash.slice(1)));
  for (const b of $("help-groups").children) b.setAttribute("aria-pressed", String((b.dataset.group || null) === group));
  $("help-entry").hidden = !open;
  $("help-results").hidden = $("help-browse").hidden = $("help-count").hidden = !!open;
  if (open) return drawEntry(open);
  if (!q) { $("help-results").replaceChildren(); $("help-count").textContent = ""; return drawBrowse(); }
  $("help-browse").replaceChildren();
  const hits = search(entries, q, group);
  $("help-count").textContent = hits.length ? `${hits.length} found` : "";
  $("help-results").replaceChildren(...hits.slice(0, 60).map(({ e }) => row(e, q)));
  if (!hits.length) $("help-results").append(el("li", { class: "help-none" },
    el("p", {}, `Nothing in HELP says “${q}”${group ? ` in ${GROUPS.find(([g]) => g === group)[1]}` : ""}.`),
    el("p", { class: "dim small" }, "Try one word, or another word for it (a team is a Field, a seat a channel, a sprint a cycle). ",
      group ? el("button", { type: "button", class: "link", onclick: () => { group = null; draw(); } }, "Look in EVERYTHING") : "")));
}

function drawBrowse() {
  const show = GROUPS.slice(1).filter(([g]) => !group || g === group);
  $("help-browse").replaceChildren(...show.map(([g, name]) => {
    let list = entries.filter((e) => e.group === g);
    if (g === "WORDS") list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    const pages = g === "WORDS" ? null : [...new Set(list.map((e) => e.page))];
    return el("section", { class: "help-group" }, el("h2", {}, name), el("p", { class: "dim small" }, ABOUT[g]),
      g === "WORDS"
        ? el("p", { class: "help-words" }, list.flatMap((e, i) => [i ? " · " : "", el("a", { href: `#${e.id}` }, e.title)]))
        : el("ul", { class: "help-pages" }, pages.map((p) => {
            const parts = list.filter((e) => e.page === p), head = parts.find((e) => e.title === p) ?? parts[0];
            return el("li", {}, el("a", { href: `#${head.id}` }, el("strong", {}, p)),
              parts.length > 1 ? el("span", { class: "dim small" }, " · ", parts.filter((e) => e !== head).flatMap((e, i) => [i ? ", " : "", el("a", { href: `#${e.id}` }, e.title)])) : "");
          })));
  }));
}

function drawEntry(e) {
  const same = entries.filter((x) => x.page === e.page && x.group === e.group && x !== e);
  $("help-entry").replaceChildren(
    el("p", { class: "dim small" }, el("a", { href: "#", onclick: (ev) => { ev.preventDefault(); history.pushState(null, "", location.pathname + (location.search || "?all")); draw(); if (!$("help-all").hidden) $("help-q").focus(); } }, "← BACK"), ` · ${e.group} · ${e.page}`),
    el("h2", {}, e.title),
    el("div", { class: "md" }, md(e.text, { link })),
    el("p", { class: "help-ways" },
      e.open ? el("a", { class: "chip", href: e.open }, "OPEN IT ON THE SITE") : "",
      el("a", { class: "chip", href: e.source, target: "_blank", rel: "noopener" }, e.group === "SITE" ? "ON THE WIKI" : "WHERE IT IS KEPT")),
    same.length ? el("nav", { class: "help-also" }, el("h3", {}, `More of ${e.page}`),
      el("ul", {}, same.map((x) => el("li", {}, el("a", { href: `#${x.id}` }, x.title))))) : "");
  scrollTo(0, 0);
}

$("help-groups").replaceChildren(...GROUPS.map(([g, name]) =>
  el("button", { type: "button", class: "chip", "data-group": g ?? "", onclick: () => { group = g; draw(); } }, name)));
$("help-form").addEventListener("submit", (ev) => { ev.preventDefault(); const first = $("help-results").querySelector("a"); if (first) location.hash = first.getAttribute("href"); });
$("help-q").addEventListener("input", () => {
  const q = $("help-q").value.trim();
  history.replaceState(null, "", q ? `?q=${encodeURIComponent(q)}` : "?all");
  draw();
});
addEventListener("hashchange", draw);
addEventListener("popstate", draw);

$("help-q").value = asks().get("q") ?? "";
try { ({ entries } = await api("GET", "/api/help")); } catch { entries = []; }
byId = new Map(entries.map((e) => [e.id, e]));
if (!entries.length) $("help-count").textContent = "HELP could not be read just now. The wiki has it all: github.com/CodeMusic/daemons-eudaimonia/wiki";
draw();
if (!$("help-all").hidden && $("help-entry").hidden) $("help-q").focus();
