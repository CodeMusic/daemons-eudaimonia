// THE TYPES (E-35, the user 2026-11-30): the first layer is the type of management, not a list of projects. Signed in,
// you make a TYPE -- what its item is called, its states (picked from the ones already in use, or written new), its
// levels, its run mode and the parts it switches on -- then a TENANCY from it, a tree of levels, each of which may call
// things by its own words and run in its own mode, for itself and every level under it. Every word DRAFT.
import { $, api, el, plural } from "./ui.js";

const MODE_TITLES = { human: "All human", hybrid: "Hybrid", ai: "All AI" };
const MODE_SAYS = {
  human: "People carry and decide. Agents help only when asked.",
  hybrid: "Agents carry, people decide: their work waits until it is taken.",
  ai: "Agents carry and decide routine work inside their walls. Outward acts still wait for a person.",
};
const PHASE_TITLES = { open: "Not started", doing: "Under way", done: "Finished", aside: "Set aside" };
let canMake = false, types = [], states = [], modes = [], components = [], phases = [], levelsMost = 6, tenancies = [], why = "";

const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "x";
const modeTag = (m) => el("span", { class: `tag mode-${m}`, title: MODE_SAYS[m] }, (MODE_TITLES[m] ?? m).toUpperCase());

async function load() {
  try {
    ({ types, canMake, states, modes, components, phases, levelsMost } = await api("GET", "/api/types"));
    ({ tenancies } = await api("GET", "/api/tenancies"));
    why = "";
  } catch (e) { why = e.message; types = []; tenancies = []; }
  draw();
}

function draw() {
  const box = $("types");
  if (why) { box.replaceChildren(el("p", { class: "dim" }, why)); return; }
  box.replaceChildren(
    el("div", { class: "types-cols" },
      el("div", {},
        el("h4", {}, "TYPES"),
        el("ul", { class: "types" }, types.map((t) => el("li", { class: "type-row" },
          el("b", {}, t.name), t.starter ? el("span", { class: "tag", title: "Offered at first; keep it to change it" }, "STARTER") : null,
          modeTag(t.form.tenancy.mode),
          el("small", { class: "dim" }, ` ${Object.values(t.form.kinds).map((k) => k.title).join(", ")} · ${t.form.tenancy.levels.join(" › ")}`),
          el("span", { class: "space-views" },
            canMake && (t.starter || t.canEdit) && el("button", { class: "link", onclick: () => openBuilder(t) }, t.starter ? "START FROM" : "EDIT"),
            canMake && el("button", { class: "link", onclick: () => openTenancy(t) }, "MAKE A TENANCY"))))),
        canMake && el("button", { class: "link make-space", onclick: () => openBuilder(null) }, "+ A TYPE OF YOUR OWN"),
        canMake && el("button", { class: "link make-space", onclick: openDescribe }, "+ DESCRIBE IT IN A SENTENCE")),
      el("div", {},
        el("h4", {}, "TENANCIES"),
        tenancies.length ? el("ul", { class: "tree" }, tenancies.map(branch)) : el("p", { class: "dim" }, "None yet. Make one from a type."))));
}

function branch(v) {
  const last = v.level + 1 >= v.levels.length;
  return el("li", {},
    el("div", { class: "tree-row" },
      el("small", { class: "dim" }, `${v.levelName.toUpperCase()} `), el("b", {}, v.title), el("small", { class: "dim" }, ` ${v.prefix}- · ${v.type}`),
      modeTag(v.mode), v.own ? el("span", { class: "tag warn", title: "This level calls things by its own words, or runs in its own mode" }, "OWN WORDS") : null,
      el("small", { class: "dim" }, ` ${v.kinds.map((k) => k.title).join(", ")} · ${plural(v.items, "item")}`),
      el("span", { class: "space-views" },
        last || !v.canEdit ? null : el("button", { class: "link", onclick: () => openLevel(v) }, `+ ${v.levels[v.level + 1].toUpperCase()}`),
        v.canEdit && el("button", { class: "link", onclick: () => openWords(v) }, "WORDS AND MODE"))),
    v.children.length ? el("ul", {}, v.children.map(branch)) : null);
}

// ---- the dialog: one at a time, each drawn into it ------------------------------------------------------------------

function show(title, ...body) {
  $("types-title").textContent = title;
  $("types-body").replaceChildren(...body);
  $("types-error").textContent = "";
  if (!$("types-dialog").open) $("types-dialog").showModal();
}
const fail = (e) => { $("types-error").textContent = e.message; };
const done = async () => { $("types-dialog").close(); await load(); };

// ---- the builder ----------------------------------------------------------------------------------------------------

// E-42: a type drafted from a sentence by the house model, opened in the builder: nothing is kept until KEEP THIS TYPE
function openDescribe() {
  const said = el("textarea", { id: "type-sentence", rows: 3, maxlength: 300, placeholder: "I want to track my garden" });
  const go = el("button", { class: "primary", onclick: async () => {
    go.disabled = true; go.textContent = "DRAFTING…";
    try {
      const { job } = await api("POST", "/api/drafts/type", { sentence: said.value });
      let j; do { await new Promise((r) => setTimeout(r, 1500)); j = await api("GET", `/api/drafts/job/${job}`); } while (j.state === "thinking");
      if (j.state === "failed") throw new Error(j.error);
      const { form, guesses } = j.result.type;
      openBuilder({ name: form.tenancy.type, form, drafted: true, guesses });
    } catch (e) { fail(e); go.disabled = false; go.textContent = "DRAFT IT"; }
  } }, "DRAFT IT");
  show("Describe it", el("label", {}, "What do you want to keep track of? Say it in a sentence.", said),
    el("p", { class: "dim small" }, "The house model drafts a type from it: its items, their states, its levels and who runs it. You change what you like before it is kept."),
    el("div", { class: "actions" }, go));
}

function openBuilder(from) {
  const f = from ? structuredClone(from.form) : null;
  const draft = {
    name: from && (!from.starter || from.drafted) ? from.name : from ? `${from.name} (mine)` : "",
    version: from?.drafted ? 1 : from && !from.starter ? from.form.version + 1 : 1,
    levels: f ? f.tenancy.levels.join(", ") : "Space, Project",
    mode: f ? f.tenancy.mode : "hybrid",
    components: new Set(f ? f.tenancy.components : ["board", "points"]),
    kinds: f ? Object.entries(f.kinds).map(([key, k]) => ({ key, ...k, states: k.states.map((s) => ({ ...s, title: s.title ?? s.name })) }))
      : [{ key: "", title: "", prefix: "", states: [] }],
  };
  const body = el("div", { class: "builder" });
  const redraw = () => body.replaceChildren(...builderParts(draft, redraw));
  redraw();
  const guessed = from?.guesses?.length ? el("div", { class: "box-note" }, el("p", { class: "dim small" }, "DRAFTED FROM YOUR SENTENCE. What it guessed:"),
    el("ul", { class: "dim small" }, from.guesses.map((g) => el("li", {}, g)))) : from?.drafted ? el("p", { class: "dim small" }, "DRAFTED FROM YOUR SENTENCE. Change what you like.") : null;
  show(from?.drafted ? "A drafted type" : from && !from.starter ? `Edit ${from.name}` : "A type of your own", ...(guessed ? [guessed] : []), body,
    el("div", { class: "actions" }, el("button", { class: "primary", onclick: () => save(draft).catch(fail) }, "KEEP THIS TYPE")));
}

function builderParts(d, redraw) {
  const input = (label, value, set, attrs = {}) => el("label", {}, label,
    el("input", { value, oninput: (e) => set(e.target.value), ...attrs }));
  return [
    input("What kind of management is it?", d.name, (v) => (d.name = v), { placeholder: "Recipe Management", id: "type-name" }),
    input("What are its levels called, from the top? (commas)", d.levels, (v) => (d.levels = v), { placeholder: "Kitchen, Collection, Month", id: "type-levels" }),
    el("fieldset", { class: "modes" }, el("legend", {}, "Who runs it?"),
      modes.map((m) => el("label", { class: "check", title: MODE_SAYS[m] },
        el("input", { type: "radio", name: "type-mode", value: m, checked: d.mode === m, onchange: () => (d.mode = m) }), MODE_TITLES[m])),
      el("p", { class: "dim small" }, MODE_SAYS[d.mode])),
    el("fieldset", {}, el("legend", {}, "What does it switch on?"),
      components.map((c) => el("label", { class: "check" },
        el("input", { type: "checkbox", checked: d.components.has(c), onchange: (e) => (e.target.checked ? d.components.add(c) : d.components.delete(c)) }), c))),
    ...d.kinds.map((k, i) => kindParts(d, k, i, redraw)),
    el("button", { class: "link", onclick: () => { d.kinds.push({ key: "", title: "", prefix: "", states: [] }); redraw(); } }, "+ ANOTHER KIND OF ITEM"),
  ];
}

function kindParts(d, k, i, redraw) {
  const taken = new Set(k.states.map((s) => s.name));
  return el("fieldset", { class: "kind" },
    el("legend", {}, `Item ${i + 1}`),
    el("div", { class: "kind-head" },
      el("label", {}, "What is an item called?", el("input", { value: k.title, placeholder: "Recipe", oninput: (e) => (k.title = e.target.value) })),
      el("label", {}, "Its handle", el("input", { value: k.prefix ?? "", placeholder: "RECIPE", maxlength: 10, oninput: (e) => (k.prefix = e.target.value) })),
      d.kinds.length > 1 ? el("button", { class: "link", onclick: () => { d.kinds.splice(i, 1); redraw(); } }, "REMOVE") : null),
    el("p", { class: "dim small" }, "Its states, in order. Each is one of four phases, and none is ever \"failed\"."),
    el("ol", { class: "states-edit" }, k.states.map((s, j) => el("li", {},
      el("input", { value: s.title, "aria-label": "The state's name", oninput: (e) => (s.title = e.target.value) }),
      el("select", { "aria-label": "Its phase", onchange: (e) => (s.phase = e.target.value) },
        phases.map((p) => el("option", { value: p, selected: s.phase === p }, PHASE_TITLES[p]))),
      el("button", { class: "link", onclick: () => { k.states.splice(j, 1); redraw(); } }, "×")))),
    el("button", { class: "link", onclick: () => { k.states.push({ name: "", title: "", phase: "open" }); redraw(); } }, "+ A STATE OF YOUR OWN"),
    el("p", { class: "dim small" }, "Or take one already in use:"),
    el("div", { class: "chips" }, phases.map((p) => el("div", { class: "chip-row" },
      el("small", { class: "dim" }, PHASE_TITLES[p]),
      states.filter((s) => s.phase === p && !taken.has(s.name)).slice(0, 14).map((s) => el("button", { class: "chip",
        "aria-label": `${s.title}, used by ${plural(s.count, "type")}`,
        onclick: () => { k.states.push({ name: s.name, title: s.title, phase: s.phase }); redraw(); } },
        s.title, s.count > 1 ? el("small", { class: "dim" }, ` ×${s.count}`) : null))))));
}

async function save(d) {
  const name = d.name.trim();
  if (!name) throw new Error("Give the type a name.");
  const kinds = {};
  for (const k of d.kinds) {
    if (!k.title.trim()) throw new Error("Every kind of item needs a name.");
    if (!k.states.length) throw new Error(`${k.title} needs at least one state.`);
    const key = k.key || slug(k.title).replace(/-/g, "_");
    const used = new Set();
    kinds[key] = {
      title: k.title.trim(),
      ...(k.prefix?.trim() ? { prefix: k.prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, "") } : {}),
      ...(k.points !== undefined ? { points: k.points } : {}), ...(k.fields ? { fields: k.fields } : {}),
      states: k.states.map((s) => {
        let n = s.name || slug(s.title);
        while (used.has(n)) n += "-2";
        used.add(n);
        return { name: n, phase: s.phase, title: s.title.trim() || n };
      }),
    };
  }
  const form = { name: slug(name), version: d.version, kinds,
    tenancy: { type: name, levels: d.levels.split(",").map((x) => x.trim()).filter(Boolean), mode: d.mode, components: [...d.components] } };
  if (form.tenancy.levels.length > levelsMost) throw new Error(`At most ${levelsMost} levels.`);
  await api("POST", "/api/types", { form });
  await done();
}

// ---- a tenancy, a level, and a level's own words ----------------------------------------------------------------------

function openTenancy(t) {
  const title = el("input", { id: "tenancy-title", placeholder: `Our ${t.form.tenancy.levels[0].toLowerCase()}` });
  const prefix = el("input", { id: "tenancy-prefix", maxlength: 10, placeholder: "KIT" });
  show(`A tenancy of ${t.name}`,
    el("p", { class: "dim" }, `Its top level is a ${t.form.tenancy.levels[0]}; under it, ${t.form.tenancy.levels.slice(1).join(" › ") || "nothing"}.`),
    el("label", {}, "What is it called?", title), el("label", {}, "Its handle (optional)", prefix),
    el("div", { class: "actions" }, el("button", { class: "primary", onclick: () =>
      api("POST", "/api/tenancies", { type: t.name, title: title.value, prefix: prefix.value || undefined }).then(done, fail) }, "MAKE IT")));
}

function openLevel(v) {
  const name = v.levels[v.level + 1];
  const title = el("input", { id: "level-title" }), prefix = el("input", { id: "level-prefix", maxlength: 10 });
  show(`A ${name} in ${v.title}`,
    el("p", { class: "dim" }, `It takes ${v.title}'s words and run mode, until you change them for it.`),
    el("label", {}, "What is it called?", title), el("label", {}, "Its handle (optional)", prefix),
    el("div", { class: "actions" }, el("button", { class: "primary", onclick: () =>
      api("POST", `/api/tenancy/${v.id}/levels`, { title: title.value, prefix: prefix.value || undefined }).then(done, fail) }, "MAKE IT")));
}

/** the level a level inherits from, or the type it stands on at the top */
function baseOf(v) {
  const find = (vs, parent) => { for (const x of vs) { if (x.children.some((c) => c.id === v.id)) return x; const f = find(x.children); if (f) return f; } return null; };
  const parent = find(tenancies);
  if (parent) return { mode: parent.mode, kinds: parent.kinds };
  const t = types.find((x) => x.name === v.type)?.form;
  return t ? { mode: t.tenancy.mode, kinds: Object.entries(t.kinds).map(([name, k]) => ({ name, title: k.title,
    states: k.states.map((s) => ({ name: s.name, title: s.title ?? s.name })) })) } : { mode: v.mode, kinds: v.kinds };
}

function openWords(v) {
  const base = baseOf(v);
  const baseKind = (n) => base.kinds.find((k) => k.name === n);
  const mode = el("select", { id: "words-mode" }, el("option", { value: "" }, `As above (${MODE_TITLES[base.mode]})`),
    modes.map((m) => el("option", { value: m, selected: v.own?.mode === m }, MODE_TITLES[m])));
  const fields = v.kinds.map((k) => ({ k, title: el("input", { value: k.title, "aria-label": `${k.name}'s word` }),
    states: k.states.map((s) => ({ s, input: el("input", { value: s.title, "aria-label": `${s.name}'s word` }) })) }));
  show(`${v.title}'s words`,
    el("p", { class: "dim" }, "What this level calls things, and how it runs. Every level under it takes the same, until it says otherwise."),
    el("label", {}, "Who runs it?", mode),
    ...fields.map((f) => el("fieldset", {}, el("legend", {}, f.k.name),
      el("label", {}, "An item is called", f.title),
      el("div", { class: "states-words" }, f.states.map((x) => el("label", {}, `${PHASE_TITLES[x.s.phase]}: ${x.s.name}`, x.input))))),
    el("div", { class: "actions" }, el("button", { class: "primary", onclick: () => {
      const kinds = {}, st = {};
      for (const f of fields) {
        const b = baseKind(f.k.name);
        if (f.title.value.trim() && f.title.value.trim() !== b?.title) kinds[f.k.name] = f.title.value.trim();
        for (const x of f.states) {
          const was = b?.states.find((s) => s.name === x.s.name)?.title;
          if (x.input.value.trim() && x.input.value.trim() !== was) (st[f.k.name] ??= {})[x.s.name] = x.input.value.trim();
        }
      }
      const words = Object.keys(kinds).length || Object.keys(st).length
        ? { ...(Object.keys(kinds).length ? { kinds } : {}), ...(Object.keys(st).length ? { states: st } : {}) } : undefined;
      api("POST", `/api/tenancy/${v.id}/words`, { words, mode: mode.value || undefined }).then(done, fail);
    } }, "KEEP THESE WORDS")));
}

// asked at once (the account may be known before this module loads) and again whenever who is signed in changes
document.addEventListener("me", load);
void load();
