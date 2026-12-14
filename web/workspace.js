// THE MANIFOLD WORKSPACE (d-Suite stage 2, src/workspace.ts): its tabs, HOME and one search. Nothing here writes.
import { $, api, ago, el, plural } from "./ui.js";
import { route as docs } from "./docs.js";
import { route as drive } from "./drive.js";
import { route as calendar } from "./calendar.js";
import { route as sheets } from "./sheets.js";
import { route as decks } from "./decks.js";
import { route as commons } from "./commons.js";

// which page of the workspace the address names: HOME, DOCS, SHEETS, DECKS, THE COMMONS, DRIVE or CALENDAR
async function route() {
  const h = location.hash, page = h === "#docs" || h.startsWith("#doc=") ? "docs" : h === "#sheets" || h.startsWith("#sheet=") ? "sheets" : h === "#decks" || h.startsWith("#deck=") ? "decks" : h.startsWith("#commons") ? "commons" : h.startsWith("#drive") ? "drive" : h.startsWith("#calendar") ? "calendar" : "home";
  for (const [id, p] of [["ws-home", "home"], ["ws-docs", "docs"], ["ws-sheets", "sheets"], ["ws-decks", "decks"], ["ws-commons", "commons"], ["ws-drive", "drive"], ["ws-cal", "calendar"]]) $(id).hidden = p !== page;
  for (const a of $("ws-tabs").querySelectorAll("a")) a.classList.toggle("on", a.dataset.tab === page);
  await docs();
  if (page === "sheets") await sheets();
  if (page === "decks") await decks();
  if (page === "commons") await commons();
  if (page === "drive") await drive();
  if (page === "calendar") await calendar();
}

const r = await api("GET", "/api/me").catch(() => null);
if (!r?.account || r.limited) location.replace("/");
$("ws-name").textContent = r?.account?.name ?? "";

const row = (x) => el("li", {}, el("a", { href: x.href }, el("strong", {}, x.what), " ", x.title), " ", el("span", { class: "dim" }, ago(x.when)));
const none = (words) => el("li", { class: "dim" }, words);

async function load() {
  const v = await api("GET", "/api/workspace/home");
  $("ws-tabs").replaceChildren(el("a", { class: "chip on", href: "#", "data-tab": "home" }, "HOME"),
    ...v.tabs.map((t) => el("a", { class: "chip", href: t.open, title: t.line, "data-tab": t.id }, t.name)));
  if (v.address) { $("ws-name").title = v.address; $("ws-addr").textContent = v.address; }
  const h = v.home;
  $("ws-today").replaceChildren(...(h.today.length ? h.today.map(row) : [none("Nothing on today.")]));
  $("ws-fresh").replaceChildren(...(h.fresh.length ? h.fresh.map(row) : [none("Nothing new since you last looked.")]));
  $("ws-waiting").textContent = h.waiting == null ? "This site keeps no PRAXIS." : h.waiting ? plural(h.waiting, "decision") : "Nothing waits on you.";
  if (v.commons) $("ws-waiting").append(el("a", { class: "ws-sub", href: "#commons" }, ` + ${plural(v.commons, "line")} in THE COMMONS`));
  $("ws-recent").replaceChildren(...(v.docs?.length ? v.docs.map((d) => el("li", {}, el("a", { href: `#doc=${d.handle}` }, el("strong", {}, d.title)), " ", el("span", { class: "dim" }, ago(d.made))))
                                                     : [none("No docs yet.")]));
  $("ws-recent-card").hidden = !v.tabs.some((t) => t.id === "docs");
  $("ws-mail-card").hidden = h.mail == null;
  if (h.mail != null) $("ws-mail").textContent = h.mail ? plural(h.mail, "letter") + " waiting" : "No letters waiting.";
}

// one search: what HELP knows and what you may open, as you type
let timer = 0;
$("ws-find").addEventListener("submit", (ev) => ev.preventDefault());
$("ws-q").addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const q = $("ws-q").value.trim();
    $("ws-hits").hidden = !q;
    if (!q) return route();
    for (const id of ["ws-home", "ws-docs", "ws-drive", "ws-cal"]) $(id).hidden = true;
    const { hits } = await api("GET", "/api/workspace/search?q=" + encodeURIComponent(q));
    $("ws-hits").replaceChildren(el("h2", {}, hits.length ? plural(hits.length, "thing") + " found" : "Nothing found."),
      ...hits.map((x) => el("a", { class: "ws-hit", href: x.href }, el("small", { class: "dim" }, x.group), el("strong", {}, x.title), el("span", {}, x.text))));
  }, 200);
});

if (r?.account && !r.limited) {
  await load().catch((e) => document.body.prepend(el("p", { class: "error", role: "alert" }, e.message)));
  addEventListener("hashchange", () => route().catch((e) => alert(e.message)));
  await route();
  setInterval(() => { if (document.visibilityState === "visible") load().catch(() => {}); }, 60_000);
}
