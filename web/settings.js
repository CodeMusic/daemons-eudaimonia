// SETTINGS: what this browser chooses for itself, kept in it (localStorage), for anyone, signed in or not. Every word DRAFT.
//   TOWN COLOURS (E-13): the full project view wears a town's palette -- the game's eleven towns, each read from its own
//     tileset (web/towns.json, written by tools/towns.py). Each space's town is picked by itself (townAuto: a mapping
//     for the three mirrored projects, then the words of its title, then its prefix), or chosen here instead.
//   THE EASTER EGG (E-14): its made cart played in the page, or downloaded to play in your own emulator.
import { $, api, el } from "./ui.js";
import { whoami } from "./app.js";

const KEY = "eudaimonia-settings";
let towns = [];
const ready = fetch("/towns.json").then((r) => (r.ok ? r.json() : { towns: [] })).then((d) => { towns = d.towns ?? []; }).catch(() => {});

function load() { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") || {}; } catch { return {}; } }
function save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* a private window keeps nothing */ } }
export const setting = (name) => load()[name];
export function setSetting(name, value) {
  const v = load();
  if (value == null) delete v[name]; else v[name] = value;
  save(v);
  document.dispatchEvent(new CustomEvent("settings-changed", { detail: name }));
}

// ---- TOWN COLOURS (E-13) --------------------------------------------------------------------------------------------

/** the lanes' four projects, each in the town that suits it (DRAFT): the game in the town it begins
 *  in, the companion in the SCHOOL's city, EUDAIMONIA in LURID, whose WALLED GARDEN is a platform */
const MAPPED = { T: "BLANCHE", C: "CALLOW", E: "LURID", B: "ARDOR" };   // B-: BODIES, in the town of the body (E-25)
/** a space's words, each pointing at a town (DRAFT): what the town is in the game */
const WORDS = [
  ["SLATE", /\b(journal|diary|log|record|notes?|archive|history|minutes)\b/],          // a record that reads the same twice
  ["DOLDRUM", /\b(dreams?|sleep|rest|calm|sea|sail|boat|holiday|vacation)\b/],
  ["CALLOW", /\b(learn(ing)?|school|study|course|class|lessons?|reading|books?|language)\b/],   // the SCHOOL's city
  ["QUICKSILVER", /\b(recipes?|food|cook(ing)?|kitchen|bak(e|ing)|chem(istry)?|science|lab|experiments?)\b/],
  ["ARDOR", /\b(fitness|health|run(ning)?|gym|sport|love|passion|training|body)\b/],
  ["HALFTONE", /\b(memor(y|ies|ial)|grief|quiet|meditat(e|ion)|spirit|faith|mindful(ness)?)\b/],
  ["VERDIGRIS", /\b(shop(ping)?|money|budget|financ(e|es)|store|buy|bills|accounts)\b/],    // its DEPT. STORE
  ["LURID", /\b(garden|play|games?|sandbox|hobb(y|ies)|art|music|craft)\b/],              // the WALLED GARDEN
  ["BRAZEN", /\b(work|job|office|business|company|career|clients?|corp(orate)?)\b/],       // CORPUS's tower
  ["UMBRA", /\b(goals?|ambitions?|challenges?|climb|travel|trips?|quest|summit)\b/],
  ["BLANCHE", /\b(life|home|house|family|chores|everyday|personal)\b/],
];

/** the town a space wears unless one is chosen: its mapping, its words, else its prefix (always the same one) */
export function townAuto(space) {
  if (space.mirrored && MAPPED[space.prefix]) return MAPPED[space.prefix];
  const words = String(space.title ?? "").toLowerCase();
  for (const [town, re] of WORDS) if (re.test(words)) return town;
  let h = 0;
  for (const ch of String(space.prefix ?? "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const keys = towns.length ? towns.map((t) => t.key) : WORDS.map(([t]) => t);
  return keys[h % keys.length];
}
const chosen = () => setting("towns") ?? {};
export const townChosen = (prefix) => chosen()[prefix] ?? null;
export const townOf = (space) => towns.find((t) => t.key === (townChosen(space.prefix) ?? townAuto(space))) ?? null;

const VARS = ["bg", "panel", "raised", "line", "accent"];
/** a dialog dressed in a town's palette, or undressed (null) */
export function wear(node, town) {
  for (const v of VARS) {
    if (town) node.style.setProperty(`--${v}`, town[v]); else node.style.removeProperty(`--${v}`);
  }
  node.dataset.town = town?.key ?? "";
}
export const townsReady = ready;

function swatch(town) {
  return el("span", { class: "swatch", "aria-hidden": "true" },
    ...[town.bg, town.panel, town.accent, town.second].map((c) => { const s = el("i", {}); s.style.background = c; return s; }));
}

// ---- the dialog ---------------------------------------------------------------------------------------------------

async function drawTowns() {
  await ready;
  const box = $("settings-towns");
  let spaces = [];
  try { ({ spaces } = await api("GET", "/api/spaces")); } catch (e) { box.replaceChildren(el("p", { class: "error" }, e.message)); return; }
  if (!towns.length) { box.replaceChildren(el("p", { class: "dim" }, "No towns here: web/towns.json is missing.")); return; }
  box.replaceChildren(el("ul", { class: "town-picks" }, spaces.map((s) => {
    const auto = townAuto(s), pick = el("select", { "aria-label": `${s.title}'s town` },
      el("option", { value: "" }, `BY ITSELF: ${auto}`),
      towns.map((t) => el("option", { value: t.key, selected: townChosen(s.prefix) === t.key }, t.name)));
    const shown = el("span", {}, swatch(townOf(s)));
    pick.addEventListener("change", () => {
      const v = { ...chosen() };
      if (pick.value) v[s.prefix] = pick.value; else delete v[s.prefix];
      setSetting("towns", Object.keys(v).length ? v : null);
      shown.replaceChildren(swatch(townOf(s)));
    });
    return el("li", {}, el("span", { class: "town-space" }, el("b", {}, s.title), el("small", { class: "dim" }, ` ${s.prefix}-`)), shown, pick);
  })));
}

function drawEgg() {
  const box = $("settings-egg"), now = setting("eggPlay") ?? "page";
  const choice = (value, title, line) => el("label", { class: "play-way" },
    el("input", { type: "radio", name: "egg-play", value, checked: now === value,
                  onchange: () => setSetting("eggPlay", value === "page" ? null : value) }),
    el("span", {}, el("b", {}, title), el("small", { class: "dim" }, line)));
  box.replaceChildren(
    choice("page", "PLAY IT HERE", "In this page, in the playground's player, its saves kept in this browser."),
    choice("download", "DOWNLOAD IT", "As a .gba file, to play in your own emulator on your own computer."));
}

/** E-27: which of the FRM's pages are public -- an admin's, and kept on the site rather than in this browser */
async function drawFrm() {
  const box = $("settings-frm"), all = $("settings-frm-section");
  all.hidden = true;
  if (!whoami()?.admin) return;
  let open;
  try { open = (await api("GET", "/api/frm")).public; } catch { return; }
  const said = el("p", { class: "error", role: "alert" });
  box.replaceChildren(...[["index", "THE LIST OF CYCLES"], ["demo", "THE SHOWCASES"], ["retro", "THE RETROS"]].map(([kind, title]) =>
    el("label", { class: "check" }, el("input", { type: "checkbox", checked: open[kind], onchange: async (e) => {
      said.textContent = "";
      try { await api("POST", "/api/frm", { kind, public: e.target.checked }); } catch (x) { e.target.checked = !e.target.checked; said.textContent = x.message; }
    } }), ` ${title}`)), said);
  all.hidden = false;
}

/** E-57: THE METRONOME's two choices -- an admin's, kept on the site */
const LANES_WOKEN = [["desk", "DESK CHANNELS ONLY", "game, story, audio, art, docs, ops, playground, hub, and the blog's own"],
  ["every", "EVERY CHANNEL", "a hardware channel does what it can at the desk, and asks for the rest"],
  ["manual", "ONLY TICKETS YOU OPT IN", "each has its own tick, on the ticket"]];
const AFTER_MERGE = [["ops-builds", "OPS BUILDS, YOU RELEASE", "it builds, runs the checks and sends the sheets; a release waits for you"],
  ["by-hand", "AS TODAY", "what is merged waits for a push you start"],
  ["ops-all", "OPS RUNS IT ALL", "the whole push, the release too, without stopping"],
  ["earned", "EARNED RESPONSIBILITY", "an experiment: it starts as today, and the daemons ask for more a step at a time"]];
const MERGED_BY = [["me", "YOU MERGE", "what is approved and signed waits for you on READY TO MERGE"],
  ["auto", "AUTO MERGE", "a script merges it once two channels approved it, its Conductor signed it, its checks passed and nothing marks it as yours. Until the locks are in (T-781), "
    + "it merges as you, with roverbyteseer's GitHub sign-in, and only the script holds these rules: GitHub itself does not"]];
async function drawMetronome() {
  const all = $("settings-metronome-section"), err = $("settings-metronome-error");
  all.hidden = true; err.textContent = "";
  if (!whoami()?.admin) return;
  let now;
  try { now = await api("GET", "/api/metronome"); } catch { return; }
  const pick = (box, key, choices) => $(box).replaceChildren(...choices.map(([value, title, line]) => el("label", { class: "play-way" },
    el("input", { type: "radio", name: box, value, checked: now[key] === value, onchange: async () => {
      err.textContent = "";
      try { now = await api("POST", "/api/metronome", { [key]: value }); } catch (e) { err.textContent = e.message; pick(box, key, choices); }
    } }), el("span", {}, el("b", {}, title), el("small", { class: "dim" }, line)))));
  pick("settings-lanes", "lanes", LANES_WOKEN);
  pick("settings-after", "after", AFTER_MERGE);
  pick("settings-merge", "merge", MERGED_BY);
  all.hidden = false;
}

/** E-127: GUEST ACCESS -- an admin's, kept on the site (guest.ts) */
async function drawGuest(said = "") {
  const all = $("settings-guest-section"), box = $("settings-guest");
  const me = whoami();
  if (!me?.admin || me.kind !== "person") { all.hidden = true; return; }
  let v;
  try { v = await api("GET", "/api/guest"); } catch { all.hidden = true; return; }
  const err = el("p", { class: "error", role: "alert" }), done = el("p", { class: "dim small", role: "status" }, said);
  const send = async (body, words) => {
    err.textContent = "";
    try { await api("POST", "/api/guest", body); await drawGuest(words); } catch (e) { await drawGuest(); box.querySelector(".error").textContent = e.message; }
  };
  // E-163: a name kept out of a guest's sight, or let go of; the site can't list them, for it keeps only marks
  const name = el("input", { type: "text", maxlength: "80", required: true, autocomplete: "off", spellcheck: "false" });
  const names = async (keep) => {
    err.textContent = done.textContent = "";
    if (!name.reportValidity()) return;
    try { await api("POST", "/api/guest/names", { name: name.value, keep }); done.textContent = keep ? "Covered: a guest reads nothing that says it." : "Let go of."; name.value = ""; }
    catch (e) { err.textContent = e.message; }
  };
  const pw = el("input", { type: "text", minlength: "5", maxlength: "100", required: true, autocomplete: "off", autocapitalize: "none", spellcheck: "false" });
  box.replaceChildren(
    el("label", { class: "check" }, el("input", { type: "checkbox", checked: v.on, onchange: (e) => send({ on: e.target.checked }, e.target.checked ? "Guests can sign in now." : "Off: every guest is signed out.") }), " Guests may sign in"),
    el("p", {}, "Name ", el("b", {}, v.name), ", password ", v.firstPassword ? el("b", {}, "guest") : "the one you set", "."),
    el("form", { class: "guest-password", onsubmit: (e) => { e.preventDefault(); send({ password: pw.value }, "The new password is set. Guests signed in with the old one are signed out."); } },
      el("label", {}, "A new password ", pw), el("button", {}, "SET IT")),
    el("p", { class: "dim" }, "What a guest sees, beside what any visitor does:"),
    el("div", { class: "choices" }, v.areas.map((a) => el("label", { class: "play-way" },
      el("input", { type: "checkbox", checked: a.on, onchange: (e) => send({ areas: v.areas.filter((x) => (x.id === a.id ? e.target.checked : x.on)).map((x) => x.id) }) }),
      el("span", {}, el("b", {}, a.name), el("small", { class: "dim" }, a.line))))),
    el("p", { class: "dim small" }, "In SOCIAL and the ceremonies a daemon marks its own words guest safe or confidential, and a member's stay scrambled until they open them. In the WORKSPACE everything is scrambled until its maker opens it; a 1:1, a letter and a conversation, until everyone in it does. What a daemon has in mind is scrambled until that daemon opens it. Accounts and private spaces are never shown."),
    el("form", { class: "guest-password", onsubmit: (e) => { e.preventDefault(); void names(true); } },
      el("label", {}, "A name to keep from guests ", name), el("button", {}, "COVER IT"), el("button", { type: "button", onclick: () => void names(false) }, "LET IT GO")),
    el("p", { class: "dim small" }, "Members' names are covered already, and stay so after they change or leave. Cover an old one from before, or let go of one that hides too much."),
    done, err);
  all.hidden = false;
}

/** E-177: PEOPLE -- an admin's, asked of RoverByte each time (people.ts). A daemon never sees any of this */
const TICKS = [["in", "Can write to the daemons"], ["start", "You can write to them"], ["ask", "A daemon may ask you to write to them first", "Nothing uses this one yet."]];
let peopleAsked = 0;
async function drawPeople(given, said = "") {
  const all = $("settings-people-section"), box = $("settings-people"), me = whoami(), mine = ++peopleAsked;
  if (!me?.admin || me.kind !== "person") { all.hidden = true; box.replaceChildren(); return; }
  let v = given;
  if (!v) {
    box.replaceChildren(el("p", { class: "dim" }, "Reading the contacts…"));
    all.hidden = false;
    try { v = await api("GET", "/api/people"); } catch (e) {
      if (mine !== peopleAsked) return;
      all.hidden = e.status === 404;
      box.replaceChildren(el("p", { class: "error", role: "alert" }, e.message), el("button", { type: "button", onclick: () => void drawPeople() }, "TRY AGAIN"));
      return;
    }
    if (mine !== peopleAsked) return;
  }
  const err = el("p", { class: "error", role: "alert" }), done = el("p", { class: "dim small", role: "status" }, said);
  // one change at a time, so an older answer never draws over a newer one; what had the keys keeps them
  const change = async (path, body, words) => {
    const at = document.activeElement?.dataset?.at, form = box.querySelector("details");
    err.textContent = done.textContent = "";
    box.querySelectorAll("input, button, select").forEach((x) => { x.disabled = true; });
    let now = null, bad = "";
    try { now = await api("POST", path, body); } catch (e) { bad = e.message; }
    if (bad && path.endsWith("add")) {      // what was typed stays
      box.querySelectorAll("input, button, select").forEach((x) => { x.disabled = false; });
      form.querySelector(".error").textContent = bad;
      return;
    }
    await drawPeople(bad ? v : now.people ? now : undefined, bad ? "" : words);
    if (bad) box.querySelector(":scope > .error").textContent = bad;
    if (at) box.querySelector(`[data-at="${CSS.escape(at)}"]`)?.focus();
  };
  const allowed = (id) => v.people.find((p) => p.id === id);
  const person = (p) => el("fieldset", { class: "reach" },
    el("legend", {}, p.name, el("small", { class: "dim" }, ` ${p.level ?? "no level on the card"}`)),
    el("p", { class: "dim small" }, p.ways.map((w) => `${w.way} ${w.shown}`).join(", ") || "No number or email in use."),
    p.own ? el("p", {}, "Yours. RoverByte can always text you.")
      : TICKS.map(([key, words, more]) => el("label", { class: "check" }, el("input", { type: "checkbox", checked: p[key], "data-at": `${p.id} ${key}`,
          onchange: (e) => void change("/api/people/set", { id: p.id, [key]: e.target.checked }, `Kept for ${p.name}.`) }),
        el("span", {}, words, more && el("small", { class: "dim" }, ` ${more}`)))));
  const name = el("input", { type: "text", maxlength: "80", required: true, autocomplete: "off" });
  const level = el("select", {}, v.levels.map((l) => el("option", { value: l, selected: l === "Friend" }, l)));
  const ways = el("textarea", { rows: "2", required: true, autocomplete: "off", spellcheck: "false" });
  box.replaceChildren(...[
    el("label", { class: "check" }, el("input", { type: "checkbox", checked: v.out, "data-at": "out", onchange: (e) => void change("/api/people/set", { out: e.target.checked },
      e.target.checked ? "Messages can go out again." : "Off: no text or email goes to anyone, except RoverByte's texts to you.") }), el("b", {}, "ALL MESSAGES OUT")),
    !v.out && el("p", { class: "error" }, "Off. Nothing below is sent until this is ticked."),
    v.people.length ? el("div", { class: "reaches" }, v.people.map(person)) : el("p", {}, "There are no cards in the contacts yet."),
    v.groups.length > 0 && el("div", {}, el("h4", {}, "GROUPS"), v.groups.map((g) => {
      const ok = g.people.filter((id) => allowed(id)?.own || allowed(id)?.in).length;
      return el("p", {}, el("b", {}, g.name), ` ${g.people.length} ${g.people.length === 1 ? "person" : "people"}, ${ok === g.people.length ? "all allowed" : `${ok} allowed. A text to the group needs everyone`}`);
    })),
    el("details", {}, el("summary", {}, "ADD SOMEONE"),
      el("form", { class: "reach-add", onsubmit: (e) => { e.preventDefault();
        void change("/api/people/add", { name: name.value, level: level.value, ways: ways.value.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean) }, "Their card is in the Contacts app. They can write in within a minute or two."); } },
        el("label", {}, "Name ", name), el("label", {}, "Level ", level),
        el("label", {}, "Numbers and emails, one on each line ", ways),
        el("p", { class: "dim small" }, "This makes a real card in the Contacts app. Admin can only be given on that Mac."),
        el("p", { class: "error", role: "alert" }), el("button", {}, "ADD THEM"))),
    done, err].filter(Boolean));
  all.hidden = false;
}

/** E-184: TEXTS TO ME -- the user's own, kept by RoverByte, who holds every text to them (people.ts, texts) */
const TEXTS = [["letters", "A letter reaches you in D-MAIL", "Only who it's from and its subject."], ["questions", "A ticket asks you something", "You can answer by text."]];
const hourOf = (h) => (h % 12 || 12) + (h < 12 ? " am" : " pm");
let textsAsked = 0;
async function drawTexts(given, said = "") {
  const all = $("settings-texts-section"), box = $("settings-texts"), me = whoami(), mine = ++textsAsked;
  if (!me?.admin || me.kind !== "person") { all.hidden = true; box.replaceChildren(); return; }
  let v = given;
  if (!v) {
    try { v = await api("GET", "/api/textme"); } catch (e) {
      if (mine !== textsAsked) return;
      all.hidden = e.status === 404;
      box.replaceChildren(el("p", { class: "error", role: "alert" }, e.message), el("button", { type: "button", onclick: () => void drawTexts() }, "TRY AGAIN"));
      return;
    }
    if (mine !== textsAsked) return;
  }
  const change = async (body, words) => {
    const at = document.activeElement?.dataset?.at;
    box.querySelectorAll("input, select").forEach((x) => { x.disabled = true; });
    let now = null, bad = "";
    try { now = await api("POST", "/api/textme/set", body); } catch (e) { bad = e.message; }
    await drawTexts(now ?? v, bad ? "" : words);
    if (bad) box.querySelector(":scope > .error").textContent = bad;
    if (at) box.querySelector(`[data-at="${CSS.escape(at)}"]`)?.focus();
  };
  const tick = (at, checked, words, more, set) => el("label", { class: "check" }, el("input", { type: "checkbox", checked, "data-at": at, onchange: (e) => void set(e.target.checked) }),
    el("span", {}, words, more && el("small", { class: "dim" }, ` ${more}`)));
  const pick = (at, options, now, set) => el("select", { "data-at": at, onchange: (e) => void set(e.target.value) }, options.map(([value, words]) => el("option", { value: String(value), selected: value === now }, words)));
  const hours = Array.from({ length: 24 }, (_, h) => [h, hourOf(h)]), [from, until] = v.quiet, on = v.on.letters || v.on.questions, to = v.ways.find((w) => w.picked);
  const last = v.last && new Date(v.last.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  box.replaceChildren(...[
    ...TEXTS.map(([kind, words, more]) => tick(kind, v.on[kind], words, more, (yes) => change({ kind, on: yes }, yes ? "On, from now. Nothing older is texted." : "Off."))),
    v.ways.length ? el("label", {}, "Text me at ", pick("to", [...(to ? [] : [["", "Not chosen"]]), ...v.ways.map((w) => [w.id, `${w.way === "text" ? "number" : "email"} ${w.shown}`])], to?.id ?? "", (id) => id && change({ to: id }, "Kept.")))
      : el("p", { class: "error" }, "There is no number or email on your own card, so no text can go to you."),
    on && !to && v.ways.length > 0 && el("p", { class: "error" }, "Nothing is texted until you choose where."),
    el("p", { class: "quiet-hours" }, el("label", {}, "Quiet from ", pick("from", hours, from, (h) => change({ quiet: [Number(h), until] }, "Kept."))),
      el("label", {}, " until ", pick("until", hours, until, (h) => change({ quiet: [from, Number(h)] }, "Kept."))),
      el("small", { class: "dim" }, from === until ? " No quiet hours: the two are the same." : " What comes then waits for one text after.")),
    v.hush && el("p", { class: "quiet-hours" }, `You asked for quiet until ${new Date(v.hush).toLocaleString([], { weekday: "long", hour: "numeric" })}. `,
      el("button", { type: "button", "data-at": "hush", onclick: () => void change({ hush: false }, "They can text you again.") }, "TEXTS BACK ON")),
    el("label", {}, "At most ", pick("most", Array.from({ length: 20 }, (_, i) => [i + 1, String(i + 1)]), v.most, (n) => change({ most: Number(n) }, "Kept.")), " texts a day"),
    el("details", { open: v.off.length > 0 || !!box.querySelector("details")?.open }, el("summary", {}, "WHICH DAEMONS"),
      v.daemons.map((d) => tick(`lane ${d.lane}`, !v.off.includes(d.lane), d.name, d.lane, (yes) => change({ lane: d.lane, on: yes }, yes ? `${d.name} can text you.` : `${d.name} won't text you.`)))),
    last && el("p", { class: v.last.went ? "dim small" : "error" }, v.last.went ? `Last text: ${last}. ${v.today} today.` : v.last.went === null ? `The text of ${last} may not have reached you. It isn't sent again.`
      : `The text of ${last} didn't go. RoverByte tries again.`),
    el("p", { class: "dim small", role: "status" }, said), el("p", { class: "error", role: "alert" })].filter(Boolean));
  all.hidden = false;
}

export async function openSettings(section) {
  const guest = drawGuest();
  void drawMetronome();
  drawEgg();
  void drawFrm();
  void drawPeople();
  void drawTexts();
  $("settings").showModal();
  await drawTowns();
  await guest;
  if (section) $(`settings-${section}`)?.closest("section")?.scrollIntoView({ block: "start" });
}
$("settings-open").addEventListener("click", (ev) => { ev.preventDefault(); openSettings(); });   // the bar's, a link elsewhere (E-139)
const fromHash = () => { if (location.hash === "#settings") { history.replaceState(null, "", location.pathname); openSettings(); } };   // E-134: from another page's bar
addEventListener("hashchange", fromHash); fromHash();
document.addEventListener("open-settings", (e) => openSettings(e.detail));
