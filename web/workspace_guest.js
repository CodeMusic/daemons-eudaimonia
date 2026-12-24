// E-165: THE MANIFOLD WORKSPACE for a guest: what its makers opened, read only, and noise where the rest is. The site sends
// nothing of a locked thing but that there is one (src/workspace_guests.ts). Every word DRAFT.
import { $, api, ago, el } from "./ui.js";
import { lockedCard } from "./locked.js";
import { face, present } from "./decks.js";
import { chart, col, shown } from "./sheets.js";

const SHELVES = { docs: ["DOCS", "A DOC", "📄 ", "doc"], sheets: ["SHEETS", "A SHEET", "📊 ", "sheet"], decks: ["DECKS", "A DECK", "🎞️ ", "deck"], drive: ["DRIVE", "A FILE", "🗂️ ", null] };
const LOCKED = { meet: "A CEREMONY", calendar: "A DAY", commons: "A CULTURE'S LINE" };
const by = (maker) => (maker === "eudaimonia" ? "this site" : String(maker).replace(/^agent:/, ""));
/** always three, so there is nothing to count */
const noise = (kind) => [1, 2, 3].map((n) => lockedCard(kind, `workspace ${kind} ${n}`));
const head = (x) => [el("h2", { class: "ws-title" }, x.title), el("p", { class: "dim" }, `by ${by(x.maker)} · ${ago(x.made)}`)];
const back = (id) => el("p", {}, el("a", { href: `#${id}` }, `← ${SHELVES[id][0]}`));
let tabs = [];

const row = (id, x) => el("li", {}, SHELVES[id][2], el("a", { href: id === "drive" ? `/api/workspace/drive/${x.id}/open` : `#${SHELVES[id][3]}=${x.id}` }, el("strong", {}, x.title)), " ",
  el("span", { class: "dim" }, `by ${by(x.maker)} · ${ago(x.made)}`));

async function shelf(id) {
  const v = await api("GET", `/api/workspace/${id}`), rows = v[id === "drive" ? "files" : id];
  return [el("h2", {}, SHELVES[id][0]), rows.length ? el("ul", { class: "ws-list" }, ...rows.map((x) => row(id, x))) : !v.locked && el("p", { class: "dim" }, "Nothing here yet."),
    ...(v.locked ? noise(SHELVES[id][1]) : [])];
}

const lines = (t) => t.split("\n").filter((x) => x.trim());
const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
function block(b) {
  if (b.file) return el("img", { class: "ws-picture", src: `/api/workspace/drive/${b.file}/open`, alt: "" });
  if (b.type === "heading") return el("h3", {}, b.text);
  if (b.type === "quote") return el("blockquote", { class: "ws-said" }, b.text);
  if (b.type === "list") return el("ul", {}, ...lines(b.text).map((l) => el("li", {}, l.replace(/^\s*([-*]|\d+\.)\s+/, ""))));
  if (b.type === "table") {
    const rows = lines(b.text).filter((l) => !/^[\s|:-]+$/.test(l)).map(cells);
    return el("div", { class: "ws-sheet-wrap" }, el("table", { class: "ws-sheet" }, ...rows.map((r, i) => el("tr", {}, ...r.map((c) => el(i ? "td" : "th", {}, c))))));
  }
  return el("p", { class: "ws-para" }, b.text);
}
async function doc(h) {
  const { doc: d } = await api("GET", `/api/workspace/docs/${h}`);
  return [back("docs"), ...head(d), ...d.parts.map(block), d.locked && lockedCard("PART OF A DOC", h)];
}
async function deck(h) {
  const { deck: d } = await api("GET", `/api/workspace/decks/${h}`);
  return [back("decks"), ...head(d), el("p", {}, el("button", { onclick: () => present({ title: d.title, slides: d.parts }) }, "PRESENT")),
    ...d.parts.map((s) => el("div", { class: "deck-mini" }, face(s))), d.locked && lockedCard("PART OF A DECK", h)];
}
async function sheet(h) {
  const { sheet: s } = await api("GET", `/api/workspace/sheets/${h}`);
  return [back("sheets"), ...head(s), s.charts.length > 0 && el("div", { class: "ws-charts" }, ...s.charts.map((c) => el("figure", {}, chart(s, c), el("figcaption", { class: "dim" }, c.title || c.range)))),
    el("div", { class: "ws-sheet-wrap" }, el("table", { class: "ws-sheet" },
      el("thead", {}, el("tr", {}, el("th", {}), ...Array.from({ length: s.size.cols }, (_, c) => el("th", {}, col(c))))),
      el("tbody", {}, ...Array.from({ length: s.size.rows }, (_, r) => el("tr", {}, el("th", {}, String(r + 1)),
        ...Array.from({ length: s.size.cols }, (_, c) => { const v = s.values[`${col(c)}${r + 1}`]; return el("td", { class: typeof v === "number" ? "num" : "" }, shown(v)); }))))))];
}

// E-166: the letters everyone in them opened, a correspondence at a time
async function mail() {
  const { threads, locked } = await api("GET", "/api/workspace/mail"), to = (l) => (l.to ? `to ${l.to}` : "sent up");
  return [el("h2", {}, tabs.find((t) => t.id === "mail")?.name ?? "MAIL"), ...threads.map((t, i) => el("article", { class: "panel ws-letters" }, el("h3", {}, t.subject),
      ...t.letters.map((l) => el("section", {}, el("p", { class: "dim" }, `${l.from}, ${to(l)} · ${l.kind.replace("-", " ")} · ${ago(l.at)}`), el("p", { class: "ws-para" }, l.body),
        l.tickets.length > 0 && el("p", { class: "dim" }, `About ${l.tickets.join(", ")}`))), t.locked && lockedCard("PART OF A CORRESPONDENCE", `mail ${i}`))),
    ...(locked ? noise("A LETTER") : threads.length ? [] : [el("p", { class: "dim" }, "No letters yet.")])];
}

// E-167: the conversations in FIELDS that everyone in them opened, as far as they did
async function chat() {
  const { chats, locked } = await api("GET", "/api/workspace/chat");
  return [el("h2", {}, tabs.find((t) => t.id === "chat")?.name ?? "CHAT"), ...chats.map((c, i) => el("article", { class: "panel ws-letters" }, el("h3", {}, c.name), el("p", { class: "dim" }, c.with.length ? `Between a member${c.with.slice(0, -1).map((w) => `, ${w}`).join("")} and ${c.with.at(-1)}` : "From a member"),
      ...c.messages.map((m) => el("section", {}, el("p", { class: "dim" }, `${m.from} · ${ago(m.at)}`), el("p", { class: "ws-para" }, m.text),
        m.tickets.length > 0 && el("p", { class: "dim" }, `From ${m.tickets.join(", ")}`))), c.more && lockedCard("PART OF A CHAT", `chat ${i}`))),
    ...(locked ? noise("A CHAT") : chats.length ? [] : [el("p", { class: "dim" }, "Nothing said yet.")])];
}

async function route() {
  const [, page = "home", what] = /^#(\w+)(?:=([\w-]+))?$/.exec(location.hash) ?? [], tab = { doc: "docs", sheet: "sheets", deck: "decks" }[page] ?? (page === "locked" ? what : page);
  for (const a of $("ws-tabs").querySelectorAll("a")) a.classList.toggle("on", a.dataset.tab === tab);
  const one = { doc, sheet, deck }[page];
  let v;
  if (page === "locked" && Object.hasOwn(LOCKED, what)) v = [el("h2", {}, tabs.find((t) => t.id === what)?.name ?? what.toUpperCase()), ...noise(LOCKED[what])];
  else if (Object.hasOwn(SHELVES, page)) v = await shelf(page);
  else if (page === "mail" && !tabs.find((t) => t.id === "mail")?.locked) v = await mail();
  else if (page === "chat" && !tabs.find((t) => t.id === "chat")?.locked) v = await chat();
  else if (one) v = await one(what).catch((e) => { if (e.status !== 404) throw e; return [back(tab), lockedCard(SHELVES[tab][1], String(what))]; });
  else v = [el("p", {}, "You are looking round as a guest. What its makers opened to guests reads as it is; the rest shows as noise."), ...await shelf("docs")];
  $("ws-guest").replaceChildren(...v.filter(Boolean));
}

const draw = () => route().catch((e) => $("ws-guest").replaceChildren(el("p", { class: "error", role: "alert" }, e.message)));
const r = await api("GET", "/api/workspace/home").catch(() => null);
if (!r) location.replace("/");
else {
  tabs = r.tabs;
  $("ws-tabs").replaceChildren(el("a", { class: "chip on", href: "#", "data-tab": "home" }, "HOME"),
    ...tabs.map((t) => el("a", { class: "chip", href: t.open, title: t.line, "data-tab": t.id, ...(t.locked ? { "aria-label": `${t.name}, members only` } : {}) }, t.name, t.locked && " 🔒")));
  addEventListener("hashchange", draw);
  await draw();
}
