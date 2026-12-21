// HARNESSES (E-121, E-150; its own tab since E-143): what can work a channel. OpenRouter, any OpenAI-compatible address,
// Ollama and LM Studio, each with a symbol, an address, a model and a key the site never shows again, and a TEST. Only
// Claude is woken today; the others say so. The gears beside a channel's "Worked by" open the same list. DRAFT
import { api, el } from "./ui.js";
import { ask, sheet, sure } from "./ask.js";

/** what is being written: null, { id } of one kept, or { kind } of a new one */
let editing = null;
/** what TEST last said of each, by its id, until the page is left */
let tested = {};
export const fresh = () => { editing = null; tested = {}; };
export const left = fresh;

const test = async (b) => { try { return await api("POST", "/api/company/harness", b); } catch (x) { return { ok: false, words: x.message, models: [] }; } };
const said = (t) => t && el("p", { class: t.ok ? "cs-good" : "cs-bad", role: "status" }, t.words);

function form(c, p, kind) {
  const kinds = c.v.org.kinds, its = (id) => kinds.find((k) => k.id === id) ?? kinds[0], start = its(p?.kind ?? kind), text = (o) => el("input", o);
  const name = text({ maxlength: 40, value: p?.name ?? (start.id === "openai" ? "" : start.name) }), icon = text({ maxlength: 16, value: p?.icon ?? start.icon, class: "cs-icon" });
  const url = text({ type: "url", maxlength: 200, placeholder: start.address || "https://.../v1", value: p?.url ?? start.address });
  const names = el("datalist", { id: `cs-models-${p?.id ?? "new"}` }), model = text({ maxlength: 100, value: p?.model ?? "", list: names.id, placeholder: "TEST lists them" });
  const key = text({ type: "password", maxlength: 500, autocomplete: "new-password", placeholder: p?.keyed ? "One is kept. Type another to change it" : start.keyed ? "It needs one" : "None" });
  const out = el("div"), sent = () => ({ provider: p?.id, kind: start.id, url: url.value, model: model.value, ...(key.value ? { key: key.value } : {}) });
  const trying = el("button", { type: "button", onclick: async () => {
    trying.disabled = true; out.replaceChildren(el("p", { class: "cs-dim", role: "status" }, "Asking it\u2026"));
    const t = await test(sent());
    trying.disabled = false; names.replaceChildren(...t.models.map((m) => el("option", { value: m }))); out.replaceChildren(said(t));
  } }, "TEST");
  return c.form(async () => { await c.post({ do: p ? "provider-edit" : "provider-add", name: name.value, icon: icon.value, ...sent() }); if (p) delete tested[p.id]; editing = null; },
    el("h3", {}, p ? `CHANGE ${p.name.toUpperCase()}` : `ADD ${start.name.toUpperCase()}`),
    el("div", { class: "cs-two" },
      el("div", {}, el("div", { class: "cs-named" }, el("label", {}, "Symbol", icon), el("label", { class: "cs-grow" }, "Its name", name)), el("label", {}, "Its address, as the site's own machine reaches it", url)),
      el("div", {}, el("label", {}, "Its model", model, names), el("label", {}, "Its key", key), el("p", { class: "cs-dim" }, "A key is kept apart from everything else and is never shown again. It goes only to this address."))),
    el("div", { class: "cs-line" }, trying, el("button", { type: "button", onclick: () => { editing = null; c.draw(); } }, "NOT NOW"),
      p?.keyed && el("button", { type: "button", class: "bad", onclick: async () => {
        if (await sure("FORGET ITS KEY?", `${p.name} will have none until you give it one.`, "FORGET IT")) await c.run(() => c.post({ do: "provider-edit", provider: p.id, name: p.name, url: p.url, model: p.model, key: null }), "Its key is gone.");
      } }, "FORGET ITS KEY")), out,
    el("p", { class: "cs-dim" }, "TEST asks which models it has. It writes nothing and costs nothing."));
}

export function draw(c) {
  const org = c.v.org;
  if (!org) return [el("p", { class: "cs-dim" }, "This site keeps no company.")];
  const edit = (to) => { editing = to; c.draw(); }, p = editing?.id && org.providers.find((x) => x.id === editing.id);
  if (editing && (editing.kind || p)) return [form(c, p || null, editing.kind)];
  const uses = (id) => org.bands.flatMap((b) => b.fields.flatMap((f) => f.lanes)).filter((l) => l.worker === id).map((l) => l.lane);
  const built = org.workers.filter((w) => !org.providers.some((x) => x.id === w.id));
  const row = (x, lines, ...kids) => el("div", { class: "cs-row" }, el("span", { class: "cs-mark", "aria-hidden": "true" }, x.icon), el("div", { class: "cs-grow" }, el("b", {}, x.name), lines.filter(Boolean).map((s) => el("small", {}, s))), ...kids);
  const on = (id) => { const u = uses(id); return u.length ? `Works ${u.join(", ")}` : "Works no channel"; };
  return [el("p", { class: "cs-dim" }, "What works a channel. THE METRONOME wakes only Claude's channels. The others can be set up, tested and chosen, but nothing wakes them yet."),
    ...built.map((w) => row(w, [w.runs ? "Works every channel that names no other" : `Not woken yet \u00B7 ${on(w.id)}`])),
    ...org.providers.map((x) => row(x, [[org.kinds.find((k) => k.id === x.kind)?.name, x.model].filter(Boolean).join(" \u00B7 "), `Its models: ${x.asks.models}`, `Its chat: ${x.asks.chat}`, `${x.keyed ? "A key is kept" : "No key"} \u00B7 not woken yet \u00B7 ${on(x.id)}`],
      el("div", { class: "cs-does" }, el("button", { "aria-label": `Test ${x.name}`, onclick: async (ev) => { ev.currentTarget.disabled = true; tested[x.id] = await test({ provider: x.id }); c.draw(); } }, "TEST"),
        el("button", { "aria-label": `Change ${x.name}`, onclick: () => edit({ id: x.id }) }, "CHANGE"),
        el("button", { class: "bad", "aria-label": `Remove ${x.name}`, onclick: async () => { if (await sure(`REMOVE ${x.name.toUpperCase()}?`, "Its name, its address and its key go for good. No channel uses it, or it would say so.", "REMOVE IT")) await c.run(() => c.post({ do: "provider-remove", provider: x.id }), "It is gone."); } }, "REMOVE")),
      said(tested[x.id]))),
    el("div", { class: "cs-box" }, el("b", {}, "Add a harness"), el("div", { class: "cs-line" }, org.kinds.map((k) => el("button", { type: "button", onclick: () => edit({ kind: k.id }) }, `${k.icon} ${k.name}`))))];
}

/** the same list over a channel's page, which keeps what is typed there: resolves when it closes */
export function allHarnesses(c) {
  sheet("/company.css"); fresh();
  let changed = false, keep = null;
  const error = el("p", { class: "cs-error", role: "alert" }), word = el("p", { class: "cs-said", role: "status" }), body = el("div");
  const say = (words, bad = false) => { error.textContent = bad ? words : ""; word.textContent = bad ? "" : words; };
  const paint = () => { changed = false; keep = null; body.replaceChildren(...draw(its).filter(Boolean)); };
  const save = async () => { say(""); try { await keep(); } catch (x) { say(x.message, true); return false; } paint(); say("Saved."); return true; };
  const its = { get v() { return c.v; }, post: c.post, say, draw: paint,
    async run(does, done = "") { say(""); try { await does(); } catch (x) { say(x.message, true); return false; } paint(); if (done) say(done); return true; },
    form(k, ...kids) {
      const f = el("form", { class: "cs-form", novalidate: true, onsubmit: (ev) => { ev.preventDefault(); void save(); } }, ...kids, el("div", { class: "cs-act" }, el("button", { class: "main" }, "SAVE")));
      f.addEventListener("input", () => { changed = true; });
      keep = k;
      return f;
    } };
  const shut = async () => {
    if (changed) {
      const a = await ask({ title: "YOU CHANGED SOMETHING", words: "Save it before you go?", choices: [{ id: "back", name: "GO BACK" }, { id: "no", name: "DON'T SAVE" }, { id: "yes", name: "SAVE", main: true }] });
      if (a === "yes" ? !(await save()) : a !== "no") return;
    }
    d.close();
  };
  const d = el("dialog", { id: "cs-pop", "aria-label": "All harnesses" }, el("header", { class: "cs-head" }, el("h2", {}, "ALL HARNESSES"), el("button", { type: "button", class: "cs-sign", "aria-label": "Close", onclick: () => void shut() }, "\u2715")), error, word, body);
  d.addEventListener("keydown", (ev) => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); void shut(); } });
  paint();
  return new Promise((done) => { d.addEventListener("close", () => { d.remove(); fresh(); done(); }, { once: true }); document.body.append(d); d.showModal(); });
}
