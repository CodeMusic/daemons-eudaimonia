// E-63: NOTICES -- the bell beside SIGN IN, its list, and a toast when one arrives (src/notices.ts). A standing notice is
// ruled on here or in WAITING ON YOU (dashboard.js draws it with standingRow); a fading one goes once the list is closed.
// For a signed-in admin. Every word DRAFT.
// E-159 (the user, 2026-12-21): the bell opens them over the page it is pressed on, whatever page that is: bar.js brings
// this file to every page and tells it who is here (tell). Pressing one notice goes where it applies: its daemon's page,
// or the moment a parked talk links to.
import { $, ago, api, el } from "./ui.js";

const TOAST_MS = 8000, EVERY_MS = 60_000, SEEN = "eudaimonia-notices-seen";
let v = null, shown = [], me = null;   // shown: the fading ones the open list has drawn; me: who is here (/api/me's account)
/** the list and its toasts, on a page that has none of its own (THE DASHBOARD's are in index.html). Where the page loads
 *  no style.css they go inside the bar, whose own sheet styles them (bar.css keeps to #topbar) */
function place() {
  if ($("notices")) return;
  const own = document.querySelector('link[href="/style.css"]') ? "" : "bar-notices";
  const list = el("dialog", { id: "notices", class: `wide ${own}`.trim(), "aria-labelledby": "notices-title" },
    el("div", { class: "dialog-head" }, el("h2", { id: "notices-title" }, "NOTICES"), el("button", { "aria-label": "Close", onclick: () => list.close() }, "\u2715")),
    el("div", { id: "notices-body" }));
  (own && document.getElementById("topbar") || document.body).append(el("div", { id: "notice-toasts", class: own || null, role: "status", "aria-live": "polite" }), list);
}
place();
/** where a notice applies: the moment it links to, else its daemon's own page */
const where = (n) => n.link || (/^[a-z0-9-]{1,24}$/.test(n.lane ?? "") ? `/dashboard#lane=${n.lane}` : null);
const all = () => (v ? [...v.standing, ...v.fading] : []);
const face = (n) => (n.daemon != null ? el("img", { class: "sprite small", src: `/sprite/${n.daemon}.png`, width: 32, height: 32, alt: "" })
  : el("span", { class: "sprite small nobody", "aria-hidden": "true" }, "?"));
const who = (n) => (n.daemonName ?? `channel ${n.lane}`).toUpperCase();

const seen = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN) ?? "[]")); } catch { return new Set(); } };
/** one toast for what this browser has not shown yet */
function toast() {
  const had = seen(), now = all(), fresh = now.filter((n) => !had.has(n.id));
  try { localStorage.setItem(SEEN, JSON.stringify(now.map((n) => n.id))); } catch { /* a private window: told again next time */ }
  if (!fresh.length || $("notices").open) return;
  const t = el("button", { class: "notice-toast", onclick: () => { t.remove(); open(); } }, face(fresh[0]),
    el("span", {}, el("b", {}, who(fresh[0])), ` ${fresh[0].title}`, fresh.length > 1 && el("small", { class: "dim" }, ` and ${fresh.length - 1} more`)));
  $("notice-toasts").replaceChildren(t);
  setTimeout(() => t.remove(), TOAST_MS);
}

function row(n) {
  const error = el("p", { class: "error", role: "alert", hidden: true }), box = el("div", { class: "actions" });
  const send = async (r, why) => {
    box.replaceChildren(el("small", { class: "dim" }, "Sending…"));
    error.hidden = true;
    try { await api("POST", "/api/company/log", { ...r.send, ...(why ? { why } : {}) }); li.remove(); await load(); }
    catch (e) { error.textContent = e.message; error.hidden = false; if (why) ask(r, why); else buttons(); }
  };
  const ask = (r, words = "") => {
    const t = el("textarea", { rows: 2, maxlength: 4000, "aria-label": "Your words", placeholder: r.words === "must" ? "Your words" : "Your words, if you like" });
    t.value = words;
    box.replaceChildren(t, el("button", { onclick: buttons }, "BACK"),
      el("button", { class: "primary", onclick: () => { const w = t.value.trim(); if (w || r.words !== "must") send(r, w); else t.focus(); } }, r.label));
    t.focus();
  };
  function buttons() { box.replaceChildren(...n.rulings.map((r) => el("button", { onclick: () => (r.words === "no" ? send(r) : ask(r)) }, r.label))); }
  buttons();
  const to = where(n), shut = (ev) => { if (!(ev.metaKey || ev.ctrlKey || ev.shiftKey)) $("notices").close(); };   // the list closes as you go
  const words = el("span", {}, el("b", {}, who(n)), ` ${n.title}`);
  const li = el("li", { class: "pull" }, to ? el("a", { href: to, tabindex: "-1", "aria-hidden": "true", onclick: shut }, face(n)) : face(n), el("span", { class: "pull-body grow" },
    to ? el("a", { class: "notice-go", href: to, title: n.link ? "Go to the moment" : "Go to its page", onclick: shut }, words, " \u2192") : words,
    el("small", { class: "dim" }, ago(n.at)),
    n.said && el("p", { class: "small notice-said" }, n.said),
    n.rulings.length ? box : null, error));
  return li;
}
/** what the user owes a ruling, for WAITING ON YOU */
export const standingRows = () => (v?.standing ?? []).map(row);
/** a ruling being written in words is never drawn over */
export const writing = (under) => [...under.querySelectorAll("textarea")].some((t) => t.value.trim() || t === document.activeElement);

function draw() {
  const bell = $("bell"), n = all().length;
  bell.hidden = !v;
  bell.classList.toggle("standing", !!v?.standing.length);
  $("bell-count").textContent = n || "";
  bell.setAttribute("aria-label", n ? `NOTICES, ${n}` : "NOTICES");
  if (!v && $("notices").open) { $("notices-body").replaceChildren(); $("notices").close(); }   // signed out
  if (!$("notices").open || writing($("notices"))) return;
  shown = v?.fading.map((n) => n.id) ?? [];
  const part = (title, list) => list.length ? [el("h3", {}, title), el("ul", { class: "pulls" }, list.map(row))] : [];
  $("notices-body").replaceChildren(...(n ? [...part("TO RULE ON", v.standing), ...part("LATELY", v.fading)] : [el("p", { class: "dim" }, "Nothing new.")]));
}

function open() { $("notices").showModal(); draw(); }
async function load() {
  if (!(me?.admin && me.kind === "person" && !me.mustChange)) v = null;
  else try { v = await api("GET", "/api/notices"); } catch { /* not answered: what was read last stands */ }
  if (v) toast();
  draw();
  document.dispatchEvent(new CustomEvent("notices"));
}
/** E-159: bar.js says who is here, on every page, as /api/me answers */
export function tell(r) { me = r?.account ?? null; return load(); }
$("bell").addEventListener("click", (ev) => { if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return; ev.preventDefault(); open(); });   // the bar's: a link to THE DASHBOARD's, until this has come
$("notices").addEventListener("close", async () => {
  const ids = shown;
  shown = [];
  $("notices-body").replaceChildren();
  if (v && ids.length) await api("POST", "/api/notices", { read: ids }).catch(() => {});
  await load();
});
if (location.hash === "#notices") {   // E-134: an old link to them; once they have come (E-159: not the first, empty answer)
  const at = () => { if (!v) return; document.removeEventListener("notices", at); open(); history.replaceState(null, "", location.pathname + location.search); };
  document.addEventListener("notices", at);
}
document.addEventListener("ruled", load);   // E-64: on a daemon's page
await load();
setInterval(() => { if (document.visibilityState === "visible") load(); }, EVERY_MS);
