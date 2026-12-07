// E-24: PRIVATE MERGES -- how many private files were changed on both machines, a button for them, and the place to make
// each one file again (src/private_merges.ts). Anyone sees how many; only a signed-in admin sees which. Every word DRAFT.
import { $, api, el, plural } from "./ui.js";
import { whoami } from "./app.js";
import { parts, together } from "./linediff.js";

const EVERY_MS = 120_000, AROUND = 3;
let wanted = false;   // pressed before signing in
let turn = 0;         // what is being looked at: an answer that comes after it has moved on is dropped
let dirty = () => false;
const may = () => { const me = whoami(); return !!(me?.admin && me.kind === "person" && !me.mustChange); };
const body = () => $("merges-body");
const told = (e) => el("p", { class: "error", role: "alert" }, e.message);

async function count() {
  let n = 0;
  try { n = (await api("GET", "/api/private-merges/count")).count; } catch { return; }
  const me = whoami(), b = $("merges-open");
  b.hidden = !n || (!!me && !may());
  b.textContent = plural(n, "PRIVATE MERGE").toUpperCase();
}

/** a new thing to look at; what it gives says whether it is still the one, and may still be shown */
const begin = () => { const mine = ++turn; dirty = () => false; return () => mine === turn && $("merges").open && may(); };
const leave = () => !dirty() || confirm("Leave without saving what you chose?");   // DRAFT

async function openList() {
  if (!$("merges").open) return;
  const still = begin();
  body().replaceChildren(el("p", { class: "dim" }, "Looking…"));
  try {
    const { files, cut } = await api("GET", "/api/private-merges");
    if (!still()) return;
    body().replaceChildren(...(files.length ? [
      el("p", { class: "dim" }, "Each of these was changed on both machines. Pick one, and make it one file again."),
      el("ul", { class: "accounts" }, files.map((f) => el("li", { class: "row" },
        el("div", { class: "grow" }, el("b", {}, f.path), el("small", {}, `${f.repo} · set aside ${f.at.replace("T", ", ").slice(0, 17)}, from ${f.other}`)),
        el("button", { "aria-label": `Open ${f.path}`, onclick: () => openOne(f.id) }, "OPEN"))))]
      : [el("p", {}, "None found on this machine.")]), cut ? el("p", { class: "dim" }, "There was too much to look through: there may be more.") : "");
  } catch (e) { if (still()) body().replaceChildren(told(e)); }
}

async function openOne(id) {
  const still = begin();
  let v;
  try { v = await api("GET", `/api/private-merges/${id}`); } catch (e) { if (still()) body().replaceChildren(el("button", { onclick: openList }, "← BACK"), told(e)); return; }
  if (!still()) return;
  const error = el("p", { class: "error", role: "alert", hidden: true });
  const buttons = [];
  const button = (label, send, cls) => {
    const b = el("button", { class: cls ?? "", onclick: async () => {
      buttons.forEach((x) => (x.disabled = true));
      body().querySelectorAll("textarea").forEach((x) => (x.readOnly = true));   // nothing typed now would be sent
      error.hidden = true;
      try { await api("POST", `/api/private-merges/${id}`, { ...send(), hereWas: v.hereWas, otherWas: v.otherWas }); }
      catch (e) { error.textContent = e.message; error.hidden = false; buttons.forEach((x) => (x.disabled = false)); body().querySelectorAll("textarea").forEach((x) => (x.readOnly = false)); return; }
      if (still()) openList();
      await count();
    } }, label);
    buttons.push(b);
    return b;
  };
  const size = (n) => `${n.toLocaleString()} bytes`;
  const head = [el("p", {}, el("button", { onclick: () => { if (leave()) openList(); } }, "← BACK"), " ", el("b", {}, v.path)), error];
  const whole = el("div", { class: "actions" }, button(v.gone ? `LEAVE IT GONE` : `TAKE ALL OF ${v.here}`, () => ({ take: "here" })), button(`TAKE ALL OF ${v.other}`, () => ({ take: "other" })));
  const kept = el("p", { class: "dim small" }, "Both are kept as they are now, on the site's own machine, whatever you choose.");
  if (!v.text) {
    body().replaceChildren(...head, el("p", {}, `It can't be shown as words. ${v.here}: ${v.gone ? "gone" : size(v.hereSize)}. ${v.other}: ${size(v.otherSize)}.`), whole, kept);
    return;
  }
  const ps = v.gone ? [{ here: [], other: v.otherText.split("\n") }] : parts(v.hereText, v.otherText), ticks = ps.map(() => ({ here: true, other: true }));
  const kind = v.gone ? v.otherText : v.hereText, crlf = kind.split("\r\n").length * 2 > kind.split("\n").length + 1;   // how most of its lines end
  let merged = "", byHand = false;
  const out = el("textarea", { class: "merge-out", rows: 16, spellcheck: "false", "aria-label": "The merged file" });
  const again = el("button", { hidden: true, onclick: () => { byHand = false; make(); } }, "UNDO MY TYPING");
  const boxes = [];
  dirty = () => byHand || ticks.some((t) => !t.here || !t.other);
  const make = () => {
    if (!byHand) { merged = together(ps, ticks); out.value = merged; }
    again.hidden = !byHand;
    boxes.forEach((b) => (b.disabled = byHand));
  };
  out.addEventListener("input", () => { byHand = true; merged = crlf ? out.value.replaceAll("\n", "\r\n") : out.value; make(); });
  const side = (p, i, k) => {
    if (!p[k].length) return el("div", { class: "merge-side none" }, el("small", { class: "dim" }, "nothing here"));
    const tick = el("input", { type: "checkbox", checked: true, onchange: () => { ticks[i][k] = tick.checked; lab.classList.toggle("off", !tick.checked); make(); } });
    const lab = el("label", { class: "merge-side" }, tick, el("pre", {}, p[k].join("\n")));
    boxes.push(tick);
    return lab;
  };
  const rows = ps.map((p, i) => {
    if (!p.same) return el("div", { class: "merge-row" }, side(p, i, "here"), side(p, i, "other"));
    const first = i === 0 ? 0 : AROUND, last = i === ps.length - 1 ? 0 : AROUND, hid = p.same.length - first - last;
    const lines = hid > 1 ? [...p.same.slice(0, first), `… ${plural(hid, "line")} the same …`, ...(last ? p.same.slice(-last) : [])] : p.same;
    return el("pre", { class: "merge-same dim" }, lines.join("\n"));
  });
  body().replaceChildren(...head, el("p", { class: "dim" }, "Tick the parts you want on each side. The file they make is below, and you can type in it."),
    el("div", { class: "merge-row merge-head" }, el("b", {}, v.here, v.gone && " (gone)"), el("b", {}, v.other)),
    el("div", { class: "merge-parts" }, rows), el("h3", {}, "THE MERGED FILE"), out,
    el("div", { class: "actions" }, again, button("SAVE", () => ({ text: merged }), "primary")), whole, kept);
  make();
}

const show = () => { if (!$("merges").open) $("merges").showModal(); openList(); };
$("merges-open").addEventListener("click", () => {
  if (may()) return show();
  wanted = true;
  if (!whoami()) $("signin-open").click();
});
$("signin").addEventListener("close", () => setTimeout(() => { if (!whoami()) wanted = false; }, 3000));
$("merges-full").addEventListener("click", () => { const on = $("merges").classList.toggle("full"); $("merges-full").textContent = on ? "SMALLER" : "FULL SCREEN"; });
$("merges").addEventListener("close", () => { begin(); body().replaceChildren(); });
$("merges").addEventListener("cancel", (e) => { if (e.target === $("merges") && !leave()) e.preventDefault(); });
$("merges").addEventListener("click", (e) => { if (e.target.closest("[data-close]") && !leave()) { e.preventDefault(); e.stopPropagation(); } }, true);
addEventListener("beforeunload", (e) => { if (dirty()) e.preventDefault(); });
document.addEventListener("me", () => {
  if (!may() && $("merges").open) $("merges").close();   // signed out
  if (may() && wanted) { wanted = false; show(); }
  count();
});
await count();
setInterval(() => { if (document.visibilityState === "visible") count(); }, EVERY_MS);
