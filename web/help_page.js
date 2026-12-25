// HELP BY PAGE (E-140, the user 2026-12-21): the help of one page of the site. Your daemon is reading up on it and asks you
// where things are; you show it, on the page drawn small. Each thing found brings a book to its pile, carried over by
// another daemon, and a page whose every question is answered is a book of yours on THE SHELF. What was answered is kept in
// this browser and nowhere else, and it earns nothing: it is for finding your way. The questions and maps are
// help_pages.js's; what is read beneath them is the wiki's own (src/help.ts). Every word DRAFT.
import { api, el, plural } from "./ui.js";
import { md } from "./md.js";
import { PAGES, helpTitle, isKnown, nextPage, toWatch } from "./help_pages.js";
import { back } from "./help_where.js";

const KNOWN = "help.known", still = matchMedia("(prefers-reduced-motion: reduce)");
const known = () => { try { const v = JSON.parse(localStorage.getItem(KNOWN) ?? "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
function learn(page, i) {
  const k = known();
  k[page] = [...new Set([...(Array.isArray(k[page]) ? k[page] : []), i])];
  try { localStorage.setItem(KNOWN, JSON.stringify(k)); } catch { /* a private window: it is known until it closes */ }
}
const lower = (s) => s[0].toLowerCase() + s.slice(1);
const img = (src, cls) => el("img", { src, class: cls, alt: "", draggable: "false" });

/** who reads: your own daemon, or the player when you have none (or are not signed in) */
let reader = null, carriers = null;
async function faces() {
  if (reader) return;
  const [me, all] = await Promise.all([api("GET", "/api/me").catch(() => null), api("GET", "/api/avatars").catch(() => null)]);
  const mine = me?.account?.avatar;
  reader = me?.account?.picture ?? (mine ? `/sprite/${mine}.png` : "/art/player.png");
  const ids = (all?.groups ?? []).flatMap((g) => g.daemons.map((d) => d.id)).filter((id) => id !== mine);
  carriers = Array.from({ length: Math.min(8, ids.length) }, () => ids[Math.floor(Math.random() * ids.length)]);
}

/** a daemon walks in from the right with a book, leaves it on the pile, and goes back; one at a time */
let walking = false, clock = 0;
function carry(stage, done) {
  if (!carriers?.length || walking || !stage.isConnected || still.matches || document.hidden) { done?.(); return; }
  walking = true;
  const id = carriers[Math.floor(Math.random() * carriers.length)], book = img("/help_shut.svg", "hp-load");
  const w = el("div", { class: "hp-walker", "aria-hidden": "true" }, img(`/sprite/${id}.png`, "sprite"), book);
  stage.append(w);
  const far = stage.clientWidth, ms = Math.max(2200, far * 5);
  const go = w.animate([{ transform: `translateX(${far}px)` }, { transform: "translateX(0)" }], { duration: ms, easing: "linear" });
  go.onfinish = () => {
    book.remove(); done?.();
    const home = w.animate([{ transform: "translateX(0) scaleX(-1)" }, { transform: `translateX(${far}px) scaleX(-1)` }], { duration: ms, easing: "linear" });
    home.onfinish = home.oncancel = () => { w.remove(); walking = false; };
  };
  go.oncancel = () => { w.remove(); walking = false; };
}

/** THEORIA's shows about this page, a link each; nothing where there is none, or the site has no THEORIA */
let seasons = null;
async function shows(key, box) {
  seasons ??= await api("GET", "/api/theoria").then((v) => v.seasons, () => null);
  box.replaceChildren(...toWatch(seasons ?? [], key).map((w) => el("a", { class: "chip", href: w.href }, w.words)));
}

let drawn = null;   // the page standing now: the same one is not drawn again
/** @param {HTMLElement} box @param {string} key @param {any[]} entries @param {(href: string, words: any) => any} link */
export function drawPage(box, key, entries, link) {
  if (drawn === key && box.childElementCount) return;
  drawn = key; clearInterval(clock); walking = false;
  const p = PAGES[key], n = p.quests.length, isHelp = key === "help";
  document.title = `${helpTitle(key)} · EUDAIMONIA`;
  const inTab = new URLSearchParams(location.search).get("tab") === "1";
  const to = back(key, p.at);
  const out = inTab
    ? el("button", { type: "button", class: "hp-back", onclick: () => { close(); setTimeout(() => location.assign(p.at), 300); } }, `← CLOSE THIS, AND BACK TO ${p.name}`)
    : isHelp ? el("a", { class: "hp-back", href: to === p.at ? "/home" : to }, to === p.at ? "← HOME" : "← BACK") : el("a", { class: "hp-back", href: to }, `← ${p.name}`);

  const has = Array.isArray(known()[key]) ? known()[key].filter((i) => i < n) : [];
  let at = p.quests.findIndex((_, i) => !has.includes(i)), misses = 0, again = false;
  const face = img("/art/player.png", "sprite hp-face"), pile = el("div", { class: "hp-pile", "aria-hidden": "true" });
  const says = el("div", { class: "hp-says", "aria-live": "polite" }), stage = el("div", { class: "hp-stage" }), map = el("div", { class: "hp-map", role: "group", "aria-label": `${p.name}, drawn small` });
  const lineOf = (id) => p.quests.find((q) => q[1] === id)?.[2];

  const book = () => pile.append(el("span", { class: `hp-book b${pile.childElementCount % 5}` }));
  for (const _ of has) book();

  const spots = p.map.map(([id, name, col, row, cols, rows, shape]) => {
    const b = el("button", { type: "button", class: `hp-spot${shape ? ` ${shape}` : ""}`, "data-id": id, onclick: () => press(id, name, b) }, el("span", {}, name));
    b.style.gridColumn = `${col} / span ${cols}`; b.style.gridRow = `${row} / span ${rows}`;
    return b;
  });
  map.append(...spots);

  function ask() {
    misses = 0;
    for (const s of spots) s.classList.remove("miss", "found", "show");
    if (at < 0) return finish();
    says.replaceChildren(
      el("p", { class: "hp-ask" }, el("span", { class: "hp-count" }, `${at + 1} OF ${n}`), "Where would you go to ", el("strong", {}, lower(p.quests[at][0])), "?"),
      el("p", { class: "dim small" }, "Press the place on the small page. ", el("button", { type: "button", class: "link", onclick: show }, "SHOW ME")));
  }
  function show() {
    const s = spots.find((x) => x.dataset.id === p.quests[at][1]);
    s.classList.add("show"); s.focus();
  }
  function press(id, name, b) {
    if (at < 0) {   // all found: the map tells what each place is for
      for (const s of spots) s.classList.toggle("found", s === b);
      says.replaceChildren(el("p", {}, el("strong", {}, name), ". ", lineOf(id) ?? "Nothing to learn here: it is what it says."), done());
      return;
    }
    const q = p.quests[at];
    if (q[1] !== id) {
      misses++;
      b.classList.remove("miss"); void b.offsetWidth; b.classList.add("miss");
      const told = lineOf(id);
      missed(el("p", { class: "hp-not" }, `That is ${name}. ${told ? `${told} ` : ""}`, "Try another."));
      if (misses >= 2) show();
      return;
    }
    learn(key, at);
    b.classList.add("found");
    face.classList.remove("glad"); void face.offsetWidth; face.classList.add("glad");
    if (!again) carry(stage, book);
    shelf();
    at = again ? (at + 1 < n ? at + 1 : -1) : p.quests.findIndex((_, i) => !(known()[key] ?? []).includes(i));
    found(q[2]);
  }
  /** the same question, after a wrong place: what that place is, first */
  function missed(first) { const old = says.querySelector(".hp-not"); if (old) old.replaceWith(first); else says.prepend(first); }
  /** found: say what it does, and wait for the reader, so it can be read */
  function found(line) {
    says.replaceChildren(el("p", { class: "hp-yes" }, el("strong", {}, "Found it. "), line),
      el("p", {}, el("button", { type: "button", class: "primary", onclick: () => ask() }, at < 0 ? "THAT WAS THE LAST" : "NEXT")));
    says.querySelector("button").focus({ preventScroll: true });
  }
  function done() {
    const next = nextPage(key, known());
    return el("p", { class: "hp-then" }, el("button", { type: "button", onclick: () => { again = true; at = 0; ask(); } }, "ASK ME AGAIN"),
      next ? el("a", { class: "chip", href: `/help?page=${next}` }, `NEXT: ${helpTitle(next)}`) : "");
  }
  function finish() {
    again = false;
    says.replaceChildren(el("p", {}, el("strong", {}, `We know ${p.name} now. `), "Its book is on THE SHELF. Press any place on the page and I will tell you what it is for."), done());
  }

  const shelfBox = el("section", { class: "hp-shelf", "aria-label": "THE SHELF" });
  function shelf() {
    const k = known(), all = Object.keys(PAGES), read = all.filter((x) => isKnown(x, k)).length;
    shelfBox.replaceChildren(el("h2", {}, "THE SHELF"), el("p", { class: "dim small" }, read === all.length ? "Every book is yours. You could teach this." : `Every page has a book, yours once you have found everything on it. ${read} of ${all.length}.`),
      el("ul", {}, all.map((x) => el("li", {}, el("a", { class: `hp-spine${isKnown(x, k) ? " yours" : ""}${x === key ? " here" : ""}`, href: `/help?page=${x}`, "aria-current": x === key ? "page" : null },
        img(isKnown(x, k) ? "/help_open.svg" : "/help_shut.svg", ""), PAGES[x].name, isKnown(x, k) ? el("span", { class: "visually-hidden" }, " (yours)") : "")))));
  }

  const watch = el("p", { class: "hp-watch" });
  void shows(key, watch);
  box.replaceChildren(
    el("p", { class: "hp-top" }, out, el("span", { class: "hp-ways" }, el("a", { class: "chip", href: "/theoria" }, "THEORIA"), el("a", { class: "chip", href: "/glossary" }, "THE GLOSSARY"), el("a", { class: "chip", href: "/help?all" }, "EVERYTHING, WITH A SEARCH"))),
    el("h1", {}, helpTitle(key)), el("p", { class: "hp-line" }, p.line), watch,
    el("section", { class: "hp-game", "aria-label": "Find your way" },
      el("div", { class: "hp-reader" }, says, el("div", { class: "hp-seat" }, el("div", { class: "hp-body" }, face, img("/help_open.svg", "hp-open")), pile)),
      map, stage),
    reads(p, entries, link), wordsOf(p, entries), shelfBox);
  ask(); shelf();
  scrollTo(0, 0);
  void faces().then(() => { if (drawn !== key) return; face.src = reader; clock = setInterval(() => carry(stage), 14000); setTimeout(() => carry(stage), 2500); });
}

/** the wiki's own pages about it, each section shut but the first */
function reads(p, entries, link) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const heads = p.read.map((id) => byId.get(id)).filter(Boolean);
  if (!heads.length) return el("p", { class: "dim" }, "The pages about it could not be read just now.");
  const list = [...new Set(heads.flatMap((h) => (h.title === h.page ? entries.filter((e) => e.group === "SITE" && e.page === h.page) : [h])))]
    .filter((e) => !/^For whoever runs it$/i.test(e.title));
  return el("section", { class: "hp-read" }, el("h2", {}, "READ ABOUT IT"),
    list.map((e, i) => el("details", { open: i === 0 }, el("summary", {}, e.title === e.page ? `About ${e.title}` : e.title), el("div", { class: "md" }, md(e.text, { link })))),
    el("p", { class: "dim small" }, "From the wiki: ", heads.filter((h) => h.title === h.page).flatMap((h, i) => [i ? ", " : "", el("a", { href: h.source, target: "_blank", rel: "noopener" }, h.title)])));
}

/** the house words this page's help uses, each to its place in THE GLOSSARY */
function wordsOf(p, entries) {
  const said = [p.line, ...p.map.map((m) => m[1]), ...p.quests.flat()].join(" · ");
  const uses = entries.filter((e) => e.group === "WORDS" && new RegExp(`(^|[^\\p{L}])${e.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(s|es)?($|[^\\p{L}+])`, "u").test(said));
  if (!uses.length) return "";
  return el("section", { class: "hp-words" }, el("h2", {}, "ITS WORDS"), el("p", { class: "dim small" }, `${plural(uses.length, "word")} this page uses, in THE GLOSSARY.`),
    el("p", { class: "hp-chips" }, uses.sort((a, b) => a.title.localeCompare(b.title)).map((e) => el("a", { class: "chip", href: `/glossary#${e.id}` }, e.title))));
}
