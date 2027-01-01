// INITIATIVES (the user, 2026-12-13): what a space's tickets are FOR, above them -- each with an outcome, why it matters,
// a description and how we will know, a status, an owner and a target -- and ENHANCE, the sparkles: the gold one at the
// form's top left asks the house model to rewrite every block at once, each block's small one that block alone. Either
// opens a dialog with the rewrite beside the writer's own words (ENHANCED, ORIGINAL or SIDE BY SIDE), the rewrite
// editable, and three ways out: ORIGINAL keeps the writer's words and lets the draft go, ENHANCED puts the rewrite (as
// edited) into the form, CANCEL changes nothing and keeps the draft for next time. Nothing is saved until the form is.
// spaces.js draws the list in a space's modal; dashboard.js an initiative's page. Every word DRAFT.
import { ago, api, bar, day, el } from "./ui.js";
import { md, inline } from "./md.js";

/** the blocks the model may rewrite, in the form's order */
export const BLOCKS = [
  { key: "title", label: "TITLE", hint: "what it is called", rows: 0 },
  { key: "outcome", label: "OUTCOME", hint: "what is true when it is done", rows: 2 },
  { key: "why", label: "WHY IT MATTERS", hint: "the reason, in a line or two", rows: 2 },
  { key: "description", label: "DESCRIPTION", hint: "the rest of what it is", rows: 5 },
  { key: "measures", label: "HOW WE WILL KNOW", hint: "measures of success, one a line", rows: 3 },
];
export const STATES = [["proposed", "Proposed"], ["active", "Active"], ["paused", "Paused"], ["done", "Done"], ["dropped", "Dropped"]];
const POLL_MS = 2500, WAIT_MOST = 6 * 60_000;

const sparkle = (size = 16) => {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("width", size); svg.setAttribute("height", size);
  svg.setAttribute("aria-hidden", "true"); svg.setAttribute("class", "sparkle-icon");
  for (const d of ["M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z", "M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"]) {
    const p = document.createElementNS(ns, "path"); p.setAttribute("d", d); svg.append(p);
  }
  return svg;
};

// ---- the form ---------------------------------------------------------------------------------------------------------

/** a new initiative in `space` (its prefix), or `it` changed; `done(item)` once saved, `cancel()` for NOT NOW */
export function initiativeForm({ space, it = null, done, cancel }) {
  const kept = new Map();   // a draft CANCEL kept: by what was asked, while the words it was asked of are unchanged
  const input = (b) => b.rows
    ? el("textarea", { id: `init-${b.key}`, name: b.key, rows: b.rows, maxlength: 20000 }, it?.[b.key] ?? "")
    : el("input", { id: `init-${b.key}`, name: b.key, maxlength: 200, value: it?.title ?? "", required: true, autocomplete: "off" });
  const form = el("form", { class: "initiative-form" },
    el("div", { class: "initiative-head" },
      el("button", { type: "button", class: "primary sparkle-all", title: "Enhance every block with AI", "aria-label": "Enhance every block with AI",
        onclick: () => enhance(form, null, kept) }, sparkle(18), "ENHANCE ALL"),
      el("h3", {}, it ? `${it.id} CHANGED` : `A NEW INITIATIVE IN ${space.title.toUpperCase()}`)),
    ...BLOCKS.map((b) => el("div", { class: "block" },
      el("div", { class: "block-head" },
        el("label", { for: `init-${b.key}` }, b.label, el("span", { class: "dim" }, ` · ${b.hint}`)),
        el("button", { type: "button", class: "sparkle", title: "Enhance this block", "aria-label": `Enhance ${b.label.toLowerCase()} with AI`,
          onclick: () => enhance(form, b.key, kept) }, sparkle())),
      input(b))),
    el("div", { class: "row-fields" },
      el("label", {}, "Status ", el("select", { name: "state" }, STATES.map(([v, t]) => el("option", { value: v, selected: v === (it?.state ?? "proposed") }, t)))),
      el("label", {}, "Owner ", el("input", { name: "owner", value: it?.owner ?? "", placeholder: "a channel or a person", maxlength: 80 })),
      el("label", {}, "Target ", el("input", { name: "target", value: it?.target ?? "", placeholder: "R2, or a date", maxlength: 40 }))),
    el("p", { class: "error", role: "alert" }),
    el("div", { class: "actions" }, el("button", { type: "button", onclick: () => cancel?.() }, "NOT NOW"),
      el("button", { class: "primary make" }, it ? "SAVE" : "MAKE IT")));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const b = form.querySelector("button.make"), err = form.querySelector(".error"), f = form.elements;
    b.disabled = true; err.textContent = "";
    const v = Object.fromEntries(["title", "outcome", "why", "description", "measures", "owner", "target", "state"].map((k) => [k, f[k].value]));
    try {
      if (!it) { const { item } = await api("POST", `/api/space/${encodeURIComponent(space.prefix)}/initiatives`, v); done?.(item); }
      else {
        let item = it;
        for (const k of ["title", "outcome", "why", "description", "measures", "owner", "target"])
          if ((v[k] ?? "") !== (it[k] ?? "")) item = (await api("POST", `/api/item/${encodeURIComponent(it.id)}`, { action: "set", field: k, value: v[k] })).item;
        if (v.state !== it.state) item = (await api("POST", `/api/item/${encodeURIComponent(it.id)}`, { action: "state", state: v.state })).item;
        done?.(item);
      }
    } catch (x) { err.textContent = x.message; b.disabled = false; }
  });
  setTimeout(() => form.elements.title.focus(), 0);
  return form;
}

// ---- ENHANCE: the dialog ----------------------------------------------------------------------------------------------

function dialog() {
  let d = document.getElementById("enhance");
  if (!d) { d = el("dialog", { id: "enhance", class: "wide enhance", "aria-labelledby": "enhance-title" }); document.body.append(d); }
  return d;
}

/** ask the house model for `only` (a block's key) or every block, then let the writer choose */
async function enhance(form, only, kept) {
  const blocks = Object.fromEntries(BLOCKS.map((b) => [b.key, form.elements[b.key].value]));
  const asking = only ? BLOCKS.filter((b) => b.key === only) : BLOCKS.filter((b) => blocks[b.key].trim());
  const d = dialog(), title = only ? `ENHANCE · ${asking[0].label}` : `ENHANCE ALL · ${asking.length} BLOCKS`;
  const head = el("div", { class: "dialog-head" }, el("div", {}, el("h2", { id: "enhance-title" }, title),
    el("p", { class: "dim small" }, "DRAFT by the house model · nothing is saved until you choose, and then only when the form is")));
  if (!asking.length) {
    d.replaceChildren(head, el("p", {}, "Write something first: there is nothing to enhance yet."),
      el("div", { class: "actions" }, el("button", { onclick: () => d.close() }, "CANCEL")));
    return d.showModal();
  }
  const key = JSON.stringify([only, blocks]);
  let cancelled = false;
  if (!kept.has(key)) {
    d.replaceChildren(head, el("p", { class: "thinking" }, sparkle(), " Thinking… the house model takes up to a minute."),
      el("p", { class: "error", role: "alert" }),
      el("div", { class: "actions" }, el("button", { onclick: () => { cancelled = true; d.close(); } }, "CANCEL")));
    d.showModal();
    try {
      const { job } = await api("POST", "/api/enhance", { what: "initiative", blocks, only });
      const until = Date.now() + WAIT_MOST;
      for (;;) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        if (cancelled) return;
        const j = await api("GET", `/api/enhance/job/${job}`);
        if (j.state === "done") { kept.set(key, j.result); break; }
        if (j.state === "failed") throw new Error(j.error || "The house model did not answer.");
        if (Date.now() > until) throw new Error("The house model took too long. Try again in a minute.");
      }
    } catch (e) {
      if (!cancelled) d.querySelector(".error").textContent = e.message;
      return;
    }
    if (cancelled) return;
  }
  choose(d, head, form, blocks, kept.get(key), () => kept.delete(key));
}

/** the rewrite beside the writer's own: ENHANCED, ORIGINAL or SIDE BY SIDE; then ORIGINAL, ENHANCED or CANCEL */
function choose(d, head, form, original, result, letGo) {
  const keys = BLOCKS.filter((b) => b.key in result.blocks);
  const drafts = new Map(keys.map((b) => [b.key, el("textarea", { rows: Math.max(b.rows, 2), "aria-label": `Enhanced ${b.label.toLowerCase()}, editable` },
    result.blocks[b.key])]));
  let view = "enhanced";
  const body = el("div", { class: "enhance-blocks" }), note = el("span", { class: "dim small" });
  const edited = () => keys.filter((b) => drafts.get(b.key).value !== result.blocks[b.key]).length;
  const draw = () => {
    body.replaceChildren(...keys.map((b) => el("section", { class: "enhance-block" }, el("h3", {}, b.label),
      view === "enhanced" ? drafts.get(b.key)
        : view === "original" ? el("div", { class: "was" }, original[b.key] || "(empty)")
        : el("div", { class: "side" }, el("div", { class: "was" }, el("small", { class: "dim" }, "ORIGINAL"), original[b.key] || "(empty)"),
          el("div", { class: "now" }, el("small", {}, "ENHANCED"), drafts.get(b.key).value)))));
    tabs.querySelectorAll("button").forEach((t) => t.setAttribute("aria-pressed", String(t.dataset.v === view)));
    const n = edited();
    note.textContent = n ? `You edited ${n} of the enhanced blocks: ENHANCED keeps your edits.` : "Edit the enhanced words if you like, then choose.";
  };
  const tabs = el("div", { class: "segmented", role: "group", "aria-label": "Show" },
    [["enhanced", "Enhanced"], ["original", "Original"], ["compare", "Side by side"]].map(([v, t]) =>
      el("button", { type: "button", "data-v": v, onclick: () => { view = v; draw(); } }, t)));
  for (const t of drafts.values()) t.addEventListener("input", () => { note.textContent = `You edited ${edited()} of the enhanced blocks: ENHANCED keeps your edits.`; });
  d.replaceChildren(el("div", { class: "enhance-top" }, head, tabs), body,
    el("div", { class: "enhance-foot" }, note, el("div", { class: "actions" },
      el("button", { type: "button", onclick: () => { letGo(); d.close(); } }, "ORIGINAL"),
      el("button", { type: "button", class: "primary", onclick: () => {
        for (const b of keys) form.elements[b.key].value = drafts.get(b.key).value;
        letGo(); d.close();
        form.elements[keys[0].key].focus();
      } }, "ENHANCED"),
      el("button", { type: "button", onclick: () => d.close() }, "CANCEL"))),
    el("p", { class: "dim small" }, `Written by ${result.model}. Every word DRAFT.`));
  draw();
  if (!d.open) d.showModal();
}

// ---- the list in a space, and one initiative's page ----------------------------------------------------------------

/** a space's initiatives as rows; `open(id)` opens one */
export function initiativeList(rows, open) {
  if (!rows.length) return el("p", { class: "dim" }, "No initiatives yet. An initiative says what a group of tickets is for.");
  return el("ul", { class: "initiatives" }, rows.map((r) => el("li", {}, el("button", { class: "initiative", onclick: () => open(r.id) },
    el("span", { class: "tid" }, r.id),
    el("span", { class: "ttl" }, el("b", {}, inline(r.title)), r.outcome && el("small", { class: "dim" }, inline(r.outcome.split("\n")[0]))),
    el("span", { class: "init-meta" }, bar(r.done, r.tickets), el("small", { class: "dim" }, `${r.done} of ${r.tickets} tickets`)),
    el("span", { class: "dim small" }, [r.owner, r.target].filter(Boolean).join(" · ")),
    el("span", { class: `tag st-${r.state}` }, r.status.toUpperCase())))));
}

/** an initiative's page, into `box`; `openTicket(id)` opens one of its tickets */
export function drawInitiative(box, it, canEdit, openTicket, redraw) {
  const err = el("p", { class: "error", role: "alert" });
  const change = async (body) => {
    try { const r = await api("POST", `/api/item/${encodeURIComponent(it.id)}`, body); document.dispatchEvent(new CustomEvent("spaces-changed")); redraw(r.item, r.canEdit); }
    catch (e) { err.textContent = e.message; }
  };
  const edit = () => box.replaceChildren(initiativeForm({ space: { prefix: it.space, title: it.spaceTitle }, it,
    done: (item) => { document.dispatchEvent(new CustomEvent("spaces-changed")); redraw(item, canEdit); }, cancel: () => redraw(it, canEdit) }));
  const block = (label, text) => text && [el("h3", {}, label), el("div", { class: "md" }, md(text))];
  const notes = [...it.notes].reverse();
  const noteForm = canEdit && (() => {
    const f = el("form", { class: "note-form" }, el("textarea", { name: "text", rows: 3, "aria-label": "A note", placeholder: "A note: where it stands" }),
      el("div", { class: "actions" }, el("button", { class: "primary" }, "ADD THE NOTE")));
    f.addEventListener("submit", (e) => { e.preventDefault(); f.querySelector("button").disabled = true; change({ action: "note", text: f.elements.text.value }); });
    return f;
  })();
  box.replaceChildren(...[
    el("h2", { class: "ticket-title" }, inline(it.title)),
    el("p", { class: "dim small" }, [it.spaceTitle, "an initiative", it.owner && `owned by ${it.owner}`, it.target && `target ${it.target}`,
      `opened ${day(it.opened)} by ${it.by}`, `updated ${ago(it.updated)}`].filter(Boolean).join(" · ")),
    el("div", { class: "init-progress" }, bar(it.done, it.tickets), el("small", { class: "dim" }, `${it.done} of ${it.tickets} of its tickets closed`)),
    canEdit && el("div", { class: "controls" },
      el("label", {}, "Status ", el("select", { onchange: (e) => change({ action: "state", state: e.target.value }) },
        it.states.map((s) => el("option", { value: s.name, selected: s.name === it.state }, s.title)))),
      el("button", { class: "link", onclick: edit }, "EDIT")),
    err,
    ...(block("OUTCOME", it.outcome) || []), ...(block("WHY IT MATTERS", it.why) || []), ...(block("DESCRIPTION", it.description) || []),
    ...(block("HOW WE WILL KNOW", it.measures) || []),
    !it.outcome && !it.why && !it.description && !it.measures && el("p", { class: "dim" }, "No words yet."),
    el("h3", {}, `ITS TICKETS (${it.ticketRows.length})`),
    it.ticketRows.length ? el("ul", { class: "tickets" }, it.ticketRows.map((r) => el("li", {}, el("button", { class: "ticket", onclick: () => openTicket(r.id) },
      el("span", { class: "tid" }, r.id), el("span", { class: "ttl" }, inline(r.title)), r.lane && el("span", { class: "lane-chip dim" }, r.lane),
      el("span", { class: `tag st-${r.state}` }, r.status.toUpperCase())))))
      : el("p", { class: "dim" }, "No tickets serve it yet: a ticket's page chooses its initiative."),
    (notes.length || noteForm) && el("h3", {}, `NOTES${notes.length ? ` (${notes.length})` : ""}`), noteForm,
    ...notes.map((n) => el("article", { class: "note" }, el("small", { class: "dim" }, `${n.by} · ${ago(n.at)}`), el("div", { class: "md" }, md(n.text)))),
    it.history.length && el("details", { class: "changes" }, el("summary", {}, `ITS HISTORY (${it.history.length})`),
      el("ol", {}, [...it.history].reverse().map((h) => el("li", {}, el("small", { class: "dim" }, `${day(h.at)} · ${h.by} `), h.what)))),
  ].filter(Boolean));
}
