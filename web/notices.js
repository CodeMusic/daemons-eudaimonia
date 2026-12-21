// E-63: NOTICES -- the bell beside SIGN IN, its list, and a toast when one arrives (src/notices.ts). A standing notice is
// ruled on here or in WAITING ON YOU (dashboard.js draws it with standingRow); a fading one goes once the list is closed.
// For a signed-in admin. Every word DRAFT.
import { $, ago, api, el } from "./ui.js";
import { whoami } from "./app.js";

const TOAST_MS = 8000, EVERY_MS = 60_000, SEEN = "eudaimonia-notices-seen";
let v = null, shown = [];   // shown: the fading ones the open list has drawn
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
  const li = el("li", { class: "pull" }, face(n), el("span", { class: "pull-body grow" },
    el("span", {}, el("b", {}, who(n)), ` ${n.title}`), el("small", { class: "dim" }, ago(n.at)),
    n.said && el("p", { class: "small notice-said" }, n.said), n.link ? el("a", { class: "small", href: n.link }, "the moment ↗") : null,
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
  const me = whoami();
  if (!(me?.admin && me.kind === "person" && !me.mustChange)) v = null;
  else try { v = await api("GET", "/api/notices"); } catch { /* not answered: what was read last stands */ }
  if (v) toast();
  draw();
  document.dispatchEvent(new CustomEvent("notices"));
}
$("bell").addEventListener("click", (ev) => { ev.preventDefault(); open(); });   // the bar's, a link elsewhere (E-139)
$("notices").addEventListener("close", async () => {
  const ids = shown;
  shown = [];
  $("notices-body").replaceChildren();
  if (v && ids.length) await api("POST", "/api/notices", { read: ids }).catch(() => {});
  await load();
});
if (location.hash === "#notices") document.addEventListener("notices", () => { if (v) { open(); history.replaceState(null, "", location.pathname); } }, { once: true });   // E-134: the bell of another page
document.addEventListener("me", load);
document.addEventListener("ruled", load);   // E-64: on a daemon's page
await load();
setInterval(() => { if (document.visibilityState === "visible") load(); }, EVERY_MS);
