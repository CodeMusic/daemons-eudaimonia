// THE GLOSSARY (E-141): the house words from HELP's index (/api/help), A to Z. /glossary#word-arete opens at one of them,
// so any page can link a word it uses. The order, the letters and the finding are glossary_words.js's. Every word DRAFT.
import { $, api, el } from "./ui.js";
import { inline } from "./md.js";
import { inOrder, kindsOf, letterOf, matching, split } from "./glossary_words.js";

let all = [], kind = null;
/** a link inside a meaning: a word's own page of the wiki opens in HELP */
const link = (href, words) => (/^https?:\/\//.test(href) ? el("a", { href, target: "_blank", rel: "noopener" }, words) : href.startsWith("/") ? el("a", { href }, words) : null);

function word(e) {
  const { plain, means } = split(e.text);
  return el("div", { class: "gl-word", id: e.id }, el("dt", {}, el("a", { href: `#${e.id}` }, e.title), plain ? el("span", { class: "gl-plain" }, plain) : ""),
    el("dd", {}, inline(means.replace(/^\p{Ll}/u, (c) => c.toUpperCase()), { link })));
}
function draw() {
  const q = $("gl-q").value.trim(), show = matching(all, q, kind), by = new Map();
  for (const e of show) { const l = letterOf(e.title); by.set(l, [...(by.get(l) ?? []), e]); }
  for (const b of $("gl-kinds").children) b.setAttribute("aria-pressed", String((b.dataset.kind || null) === kind));
  $("gl-letters").replaceChildren(..."ABCDEFGHIJKLMNOPQRSTUVWXYZ#".split("").map((l) => (by.has(l) ? el("a", { href: `#letter-${l === "#" ? "0" : l}` }, l) : el("span", {}, l))));
  $("gl-letters").hidden = !!q;
  $("gl-count").textContent = q || kind ? `${show.length} of ${all.length} words` : `${all.length} words`;
  $("gl-words").replaceChildren(...(q ? show.map(word)   // asked for: the best answer first, not the alphabet
    : [...by].map(([l, list]) => el("div", { class: "gl-letter", id: `letter-${l === "#" ? "0" : l}` }, el("h2", {}, l === "#" ? "1, 2, 3" : l), list.map(word)))));
  if (!show.length) $("gl-words").append(el("div", { class: "help-none" }, el("p", {}, `No word here is or means “${q}”.`), el("p", { class: "dim small" }, el("a", { href: `/help?q=${encodeURIComponent(q)}` }, "Look in everything"))));
}
/** the word in the address: shown, whatever was being looked for, and lit for a moment */
function toWord() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id) return;
  if (!document.getElementById(id) && all.some((e) => e.id === id)) { $("gl-q").value = ""; kind = null; draw(); }
  for (const w of document.querySelectorAll(".gl-word.lit")) w.classList.remove("lit");
  const w = document.getElementById(id);
  w?.scrollIntoView({ block: w.classList.contains("gl-word") ? "center" : "start" });
  if (w?.classList.contains("gl-word")) w.classList.add("lit");
}

$("gl-form").addEventListener("submit", (ev) => ev.preventDefault());
$("gl-q").addEventListener("input", draw);
addEventListener("hashchange", toWord);
// come from a page's help: the arrow goes back to that one
try { const r = new URL(document.referrer); if (r.origin === location.origin && r.pathname === "/help") $("gl-back").href = r.pathname + r.search; } catch { /* come from elsewhere */ }
try { all = inOrder((await api("GET", "/api/help")).entries.filter((e) => e.group === "WORDS")); } catch { /* said below */ }
if (all.length) {
  $("gl-kinds").replaceChildren(...[null, ...kindsOf(all)].map((k) => el("button", { type: "button", class: "chip", "data-kind": k ?? "", onclick: () => { kind = k; draw(); } }, k ?? "Every word")));
  draw(); toWord();
} else $("gl-count").textContent = "THE GLOSSARY could not be read just now. The wiki has it: github.com/CodeMusic/daemons-eudaimonia/wiki/Words";
