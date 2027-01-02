// HARNESSES (E-121, E-150, E-152; its own tab since E-143): what can work a channel. OpenRouter, any OpenAI-compatible address,
// Ollama and LM Studio, and the game's own minds (E-193: the mind hub, the Tiiny, seer), each with a symbol, an address, a model
// and a key the site never shows again, and a TEST. One whose TEST
// passed is woken, and its row says what it may do, what it spent, or why it is not. The gears beside a channel's "Worked by"
// open the same list. DRAFT
import { api, el } from "./ui.js";
import { ask, sheet, sure } from "./ask.js";

/** what is being written: null, { id } of one kept, or { kind } of a new one */
let editing = null;
/** what TEST last said of each, by its id, until the page is left */
let tested = {};
export const fresh = () => { editing = null; tested = {}; };
export const left = fresh;

const test = async (b) => { try { return await api("POST", "/api/company/harness", b); } catch (x) { return { ok: false, words: x.message, models: [] }; } };
/** a TEST of one as it is kept: what it says is remembered, and may be what lets it be woken, so the company is read again */
const testKept = async (c, id) => { tested[id] = await test({ provider: id }); await c.read(); };
const said = (t) => t && el("p", { class: t.ok ? "cs-good" : "cs-bad", role: "status" }, t.words);
/** E-193: OpenRouter is paid, so it is never chosen without asking */
export const paidOk = () => sure("OPENROUTER COSTS MONEY", "Every answer it gives is paid for, up to its MOST A DAY. The house's own minds cost nothing, and the mind hub never uses OpenRouter.", "CHOOSE IT ANYWAY", { no: "NOT NOW" });   // DRAFT
/** OpenRouter itself, or one of its models through seer (or-*) */
export const paid = (x) => !!x && (x.kind === "openrouter" || (x.kind === "seer" && /^or-/i.test(x.model)));

function form(c, p, kind) {
  const kinds = c.v.org.kinds, its = (id) => kinds.find((k) => k.id === id) ?? kinds[0], start = its(p?.kind ?? kind), text = (o) => el("input", o);
  const name = text({ maxlength: 40, value: p?.name ?? (start.id === "openai" ? "" : start.name) }), icon = text({ maxlength: 16, value: p?.icon ?? start.icon, class: "cs-icon" });
  const url = text({ type: "url", maxlength: 200, placeholder: start.address || "https://.../v1", value: p?.url ?? start.address });
  const names = el("datalist", { id: `cs-models-${p?.id ?? "new"}` }), model = text({ maxlength: 100, value: p?.model ?? "", list: names.id, placeholder: "TEST lists them" });
  const key = text({ type: "password", maxlength: 500, autocomplete: "new-password", placeholder: p?.keyed ? "One is kept. Type another to change it" : start.keyed ? "It needs one" : "None" });
  // what it may do and spend (E-152). OpenRouter says its own prices, when it is tested
  const code = el("input", { type: "checkbox", checked: p?.code ?? false }), amount = (v) => text({ type: "number", min: 0, step: "any", inputmode: "decimal", value: v ?? "" });
  const most = amount(p?.most ?? 0), reads = amount(p?.price?.in), writes = amount(p?.price?.out), says = start.id === "openrouter", hub = start.id === "mind";
  const prices = () => { if (says || hub) return {}; if (!reads.value && !writes.value) return { price: null }; return { price: { in: Number(reads.value || NaN), out: Number(writes.value || NaN) } }; };
  const out = el("div"), sent = () => ({ provider: p?.id, kind: start.id, url: url.value, model: model.value, ...(key.value ? { key: key.value } : {}) });
  const trying = el("button", { type: "button", onclick: async () => {
    trying.disabled = true; out.replaceChildren(el("p", { class: "cs-dim", role: "status" }, "Asking it\u2026"));
    const t = await test(sent());
    trying.disabled = false; names.replaceChildren(...t.models.map((m) => el("option", { value: m }))); out.replaceChildren(said(t));
  } }, "TEST");
  const keep = async () => {
    const r = await c.post({ do: p ? "provider-edit" : "provider-add", name: name.value, icon: icon.value, ...sent(), code: code.checked, most: Number(most.value || 0), ...prices() });
    out.replaceChildren(el("p", { class: "cs-dim", role: "status" }, "Saved. Asking it\u2026"));
    const now = r.org.providers.find((x) => (p ? x.id === p.id : x.name.toLowerCase() === name.value.trim().toLowerCase()));
    if (now) await testKept(c, now.id);
    editing = null;
  };
  return c.form(keep,
    el("h3", {}, p ? `CHANGE ${p.name.toUpperCase()}` : `ADD ${start.name.toUpperCase()}`),
    el("div", { class: "cs-two" },
      el("div", {}, el("div", { class: "cs-named" }, el("label", {}, "Symbol", icon), el("label", { class: "cs-grow" }, "Its name", name)), el("label", {}, "Its address, as the site's own machine reaches it", url)),
      hub ? el("div", {}, el("label", {}, "Its model, or none for each mind's own", model, names),
          el("p", { class: "cs-dim" }, "It has no key of its own. It asks the hub which mind it is using and whether it is well, then speaks through this site's Tiiny or seer harness, with that one's key. When the hub can't say, it tries the Tiiny, then seer. Never OpenRouter."))
        : el("div", {}, el("label", {}, "Its model", model, names), el("label", {}, "Its key", key), el("p", { class: "cs-dim" }, "A key is kept apart from everything else and is never shown again. It goes only to this address."))),
    el("div", { class: "cs-two" },
      el("div", {}, el("label", { class: "cs-tick" }, code, el("span", {}, el("b", {}, "CHANGES CODE"), ": it takes tickets and opens pull requests")),
        el("p", { class: "cs-dim" }, "Without this it answers questions and reviews, and the tickets of its channels wait. It never merges, and never signs a change as ready.")),
      el("div", {}, el("label", {}, "MOST A DAY, in dollars", most), el("p", { class: "cs-dim" }, "At 0, nothing that costs money runs. Its real cost is counted, and it stops there."),
        hub ? el("p", { class: "cs-dim" }, "The Tiiny and seer cost nothing, and it uses no other.") : says ? el("p", { class: "cs-dim" }, "TEST reads its prices.") : [el("div", { class: "cs-named cs-even" }, el("label", {}, "$ for a million tokens read", reads), el("label", {}, "$ for a million written", writes)), el("p", { class: "cs-dim" }, start.id === "openai" ? "Its prices. Type 0 in both if it is free: until they are typed it is not woken." : "Its prices. Leave them empty for one at home that is free.")])),
    el("div", { class: "cs-line" }, trying, el("button", { type: "button", onclick: () => { editing = null; c.draw(); } }, "NOT NOW"),
      p?.keyed && el("button", { type: "button", class: "bad", onclick: async () => {
        if (await sure("FORGET ITS KEY?", `${p.name} will have none until you give it one.`, "FORGET IT")) await c.run(() => c.post({ do: "provider-edit", provider: p.id, name: p.name, url: p.url, model: p.model, key: null }), "Its key is gone.");
      } }, "FORGET ITS KEY")), out,
    el("p", { class: "cs-dim" }, hub ? "TEST asks the hub which mind, then which models that mind has, and says which answered. It writes nothing and costs nothing. SAVE does one too, since only a harness whose TEST passed is woken."
      : "TEST asks which models it has. It writes nothing and costs nothing. SAVE does one too, since only a harness whose TEST passed is woken."));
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
  // what it may do, whether it is woken, what it spent and what it did last, each on a line of its own
  const does = (x) => (x.code ? "Answers, reviews and changes code" : "Answers and reviews only"), dear = (n) => `$${Number.isInteger(n) || !Number.isInteger(n * 100) ? n : n.toFixed(2)}`;
  const spends = (x) => x.costs && [`${x.today.spent} of ${dear(x.most)} spent today`, x.price && `${dear(x.price.in)} read and ${dear(x.price.out)} written, a million tokens`].filter(Boolean).join(" \u00B7 ");
  const last = (x) => x.today.last && `Last: ${x.today.last.ticket} for ${x.today.last.lane}, ${x.today.last.came}`;
  return [el("p", { class: "cs-dim" }, "What works a channel. THE METRONOME wakes Claude's channels, and the channels of any other harness once its TEST has passed. Choose one under Worked by, on a channel's page."),
    ...built.map((w) => row(w, [w.runs ? "Works every channel that names no other" : `Not woken: ${w.why} \u00B7 ${on(w.id)}`])),
    ...org.providers.map((x) => row(x, [[org.kinds.find((k) => k.id === x.kind)?.name, x.model].filter(Boolean).join(" \u00B7 "), `${does(x)} \u00B7 ${on(x.id)}`, x.runs ? "Ready to be woken" : `Not woken: ${x.why}`, spends(x), last(x),
        x.out && "Outside this house: it is sent the ticket, its notes and the files it reads", x.kind === "mind" ? "Its chat: the Tiiny's or seer's harness, as the hub says" : `Its chat: ${x.asks.chat} \u00B7 ${x.keyed ? "a key is kept" : "no key"}`],
      el("div", { class: "cs-does" }, el("button", { "aria-label": `Test ${x.name}`, onclick: async (ev) => { ev.currentTarget.disabled = true; await c.run(() => testKept(c, x.id)); } }, "TEST"),
        el("button", { "aria-label": `Change ${x.name}`, onclick: () => edit({ id: x.id }) }, "CHANGE"),
        el("button", { class: "bad", "aria-label": `Remove ${x.name}`, onclick: async () => { if (await sure(`REMOVE ${x.name.toUpperCase()}?`, "Its name, its address and its key go for good. No channel uses it, or it would say so.", "REMOVE IT")) await c.run(() => c.post({ do: "provider-remove", provider: x.id }), "It is gone."); } }, "REMOVE")),
      said(tested[x.id]))),
    el("div", { class: "cs-box" }, el("b", {}, "Add a harness"), el("div", { class: "cs-line" }, org.kinds.map((k) => el("button", { type: "button", onclick: async () => { if (k.id !== "openrouter" || await paidOk()) edit({ kind: k.id }); } }, `${k.icon} ${k.name}`))))];
}

/** the same list over a channel's page, which keeps what is typed there: resolves when it closes */
export function allHarnesses(c) {
  sheet("/company.css"); fresh();
  let changed = false, keep = null;
  const error = el("p", { class: "cs-error", role: "alert" }), word = el("p", { class: "cs-said", role: "status" }), body = el("div");
  const say = (words, bad = false) => { error.textContent = bad ? words : ""; word.textContent = bad ? "" : words; };
  const paint = () => { changed = false; keep = null; body.replaceChildren(...draw(its).filter(Boolean)); };
  const save = async () => { say(""); try { await keep(); } catch (x) { say(x.message, true); return false; } paint(); say("Saved."); return true; };
  const its = { get v() { return c.v; }, post: c.post, read: c.read, say, draw: paint,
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
