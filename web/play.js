// E-66, T-785: /play's page. JOIN or CREATE, then one room, drawn from the view the server sends (src/play.ts). What a
// person types in is built once and kept; only the parts around it are drawn again. All words go in as text, never HTML.
const $ = (id) => document.getElementById(id);
const main = $("main"), still = matchMedia("(prefers-reduced-motion: reduce)");
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat(3).filter((k) => k !== false && k != null));
  return e;
}
async function api(method, path, body) {
  const r = await fetch(path, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  const v = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(v.error ?? v.message ?? "That did not work."), { status: r.status });
  return v;
}
let toastTimer;
function toast(words) {
  $("toast").textContent = words;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").textContent = ""; }, 4000);
}
/** Draw a part again only if what it shows changed, keeping the focus on the same button. */
const drawn = new WeakMap();
function fill(at, data, make) {
  const now = JSON.stringify(data);
  if (drawn.get(at) === now) return;
  drawn.set(at, now);
  const key = at.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  at.replaceChildren(...[make()].flat(2).filter(Boolean));
  if (key) [...at.querySelectorAll("[data-key]")].find((x) => x.dataset.key === key)?.focus();
}
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* a browser that keeps nothing */ } },
};
const head = (words, sub) => el("header", { class: "p-head" }, el("h1", {}, words), sub && el("p", { class: "sub" }, sub));
const KINDS = [["gameplan", "⛳️ GamePlan", "How big is it? Vote with cards."], ["levelup", "🕹️ LevelUp++", "A look back: start, keep, stop."],
               ["finetuning", "🪉 Fine-Tuning", "The same, and the dials to turn."], ["both", "🕹️🪉 Both", "LevelUp++ and Fine-Tuning at once."]];
const DECKS = ["Extended Fibonacci", "Fibonacci", "Powers of two", "1 to 10", "Shirt sizes"];

/** who is here changed, or a session was entered or left: the bar looks again (bar.js, E-139) */
const tellBar = () => document.dispatchEvent(new CustomEvent("me"));

// ---- the door -----------------------------------------------------------------------------------------------------------
async function door(note = "") {
  history.replaceState(null, "", "/play"); tellBar();
  document.title = "PLAY";
  const code = el("input", { id: "code", maxlength: 6, autocomplete: "off", autocapitalize: "characters", spellcheck: "false", placeholder: "K7MQX2", "aria-label": "Code", required: true });
  const error = el("p", { class: "error", role: "alert" }, note);
  const create = el("section", { class: "panel" });
  main.replaceChildren(head("PLAY", "LevelUp++, Fine-Tuning and GamePlan"), el("section", { class: "panel" }, el("h2", {}, "JOIN"),
    el("form", { class: "line", onsubmit: (e) => { e.preventDefault(); enter(code.value.trim().toUpperCase()); } }, code, el("button", { class: "primary" }, "JOIN")), error, copyLeft()), create);
  try { await drawCreate(create); } catch (e) { error.textContent = e.message; }
}
/** A host whose session was lost: their browser's own copy. */
function copyLeft() {
  const kept = JSON.parse(store.get("play-copy") ?? "null");
  return kept && el("p", {}, "Your last session's copy is still in this browser. ",
    el("button", { onclick: (e) => { save(kept.text, kept.name); store.set("play-copy", null); e.target.closest("p").remove(); } }, "DOWNLOAD"),
    el("button", { onclick: (e) => { store.set("play-copy", null); e.target.closest("p").remove(); } }, "FORGET IT"));
}
async function drawCreate(at) {
  const { account, limited } = await api("GET", "/api/me");
  if (!account) {
    const name = el("input", { autocomplete: "username", required: true }), pass = el("input", { type: "password", autocomplete: "current-password", required: true });
    const error = el("p", { class: "error", role: "alert" });
    at.replaceChildren(el("h2", {}, "CREATE"), el("p", { class: "dim" }, "Only someone with an account starts one."), el("details", {}, el("summary", {}, "SIGN IN"),
      el("form", { onsubmit: async (e) => {
        e.preventDefault();
        try { await api("POST", "/api/signin", { name: name.value, password: pass.value }); tellBar(); drawCreate(at); } catch (x) { error.textContent = x.message; }
      } }, el("label", {}, "Name", name), el("label", {}, "Password", pass), error, el("div", { class: "actions" }, el("button", { class: "primary" }, "SIGN IN")))));
    return;
  }
  const out = el("button", { class: "quiet", onclick: async () => { await api("POST", "/api/signout", {}); tellBar(); drawCreate(at); } }, "SIGN OUT");
  if (limited) {
    const old = el("input", { type: "password", autocomplete: "current-password", required: true }), next = el("input", { type: "password", autocomplete: "new-password", required: true });
    const error = el("p", { class: "error", role: "alert" });
    at.replaceChildren(el("h2", {}, "CHOOSE A PASSWORD"), el("form", { onsubmit: async (e) => {
      e.preventDefault();
      try { await api("POST", "/api/password", { old: old.value, new: next.value }); tellBar(); drawCreate(at); } catch (x) { error.textContent = x.message; }
    } }, el("label", {}, "The one you were given", old), el("label", {}, "Your new one", next), error, el("div", { class: "actions" }, out, el("button", { class: "primary" }, "SAVE"))));
    return;
  }
  const { mayHost } = await api("GET", "/api/play");
  if (!mayHost) { at.replaceChildren(el("h2", {}, "CREATE"), el("p", {}, "Ask an admin to let you start a session."), out); return; }
  let kind = "gameplan";
  const name = el("input", { maxlength: 40, value: account.name }), title = el("input", { maxlength: 80, placeholder: "Its own, if left empty" });
  const deck = el("select", {}, DECKS.map((d) => el("option", {}, d)), el("option", { value: "own" }, "My own…"));
  const own = el("input", { placeholder: "1, 2, 4, 8" }), ownLabel = el("label", { hidden: true }, "Your cards, with commas", own);
  deck.addEventListener("change", () => { ownLabel.hidden = deck.value !== "own"; });
  const auto = el("input", { type: "checkbox", checked: true }), names = el("input", { type: "checkbox" }), error = el("p", { class: "error", role: "alert" });
  const planOnly = el("div", {}, el("label", {}, "Cards", deck), ownLabel, el("label", { class: "check" }, auto, "Show the cards once everyone has voted"));
  const retroOnly = el("div", { hidden: true }, el("label", { class: "check" }, names, "Show who wrote what"));
  const kinds = el("div", { class: "kinds4" }, KINDS.map(([id, label, what]) => el("button", { type: "button", "data-kind": id, "aria-pressed": id === kind ? "true" : "false", onclick: () => {
    kind = id;
    for (const b of kinds.children) b.setAttribute("aria-pressed", b.dataset.kind === id ? "true" : "false");
    planOnly.hidden = id !== "gameplan"; retroOnly.hidden = id === "gameplan";
  } }, el("b", {}, label), el("small", {}, what))));
  at.replaceChildren(el("h2", {}, "CREATE"), el("form", { onsubmit: async (e) => {
    e.preventDefault();
    try {
      const r = await api("POST", "/api/play", { kind, name: name.value, title: title.value, auto: auto.checked, names: names.checked,
                                                 deck: deck.value === "own" ? own.value.split(",") : deck.value });
      enter(r.code);
    } catch (x) { error.textContent = x.message; }
  } }, linearRow(await linear()), kinds, el("label", {}, "Your name there", name), el("label", {}, "Title", title), planOnly, retroOnly, error,
    el("div", { class: "actions" }, out, el("button", { class: "primary" }, "START"))));
}

// ---- Linear, the host's own ----------------------------------------------------------------------------------------------
let lin = null;
const linear = async () => { try { lin = await api("GET", "/api/play/linear"); } catch { lin = null; } return lin; };
function linearRow(l) {
  if (!l?.set) return null;
  const row = el("p", { class: "line" });
  const doing = (f) => async () => { try { await f(); } catch (e) { toast(e.message); } };
  row.append(...(l.who ? [el("span", { class: "dim" }, `Linear: ${l.who}`), el("button", { type: "button", class: "tiny", onclick: doing(async () => { await api("POST", "/api/play/linear/forget", {}); row.replaceWith(linearRow(await linear())); }) }, "DISCONNECT")]
    : [el("button", { type: "button", class: "tiny", onclick: doing(async () => { location.href = (await api("POST", "/api/play/linear/connect", {})).url; }) }, "CONNECT LINEAR"), el("span", { class: "dim" }, "To vote on its tickets, and to send a retro there.")]));
  return row;
}
/** Back from Linear's permission screen. */
async function linearBack() {
  const q = new URLSearchParams(location.search);
  history.replaceState(null, "", "/play");
  let note = "";
  if (q.get("code")) {
    try { await api("POST", "/api/play/linear/back", { code: q.get("code"), state: q.get("state") }); } catch (e) { note = e.status === 401 ? "Sign in, then connect Linear again." : e.message; }
  } else if (q.get("error")) note = "Linear was not connected.";
  door(note);
}
const teamPick = (all) => el("select", { "aria-label": "Team" }, all && el("option", { value: "" }, "All teams"));
async function fillTeams(pick, chosen) {
  try { for (const t of (await api("POST", "/api/play/linear/teams", {})).teams) pick.append(el("option", { value: t.id, selected: t.id === chosen }, t.name)); } catch (e) { toast(e.message); }
}
/** GamePlan: find tickets and put them on the table. */
function linearAdd() {
  const team = teamPick(true), q = el("input", { placeholder: "Words, or a number: ABC-123", "aria-label": "Find in Linear" }), found = el("div", {});
  fillTeams(team);
  const put = (f) => el("form", { onsubmit: async (e) => {
    e.preventDefault();
    const keys = [...f.querySelectorAll("input:checked")].map((x) => x.value);
    if (!keys.length) return;
    try { await api("POST", `${at}/linear`, { do: "add", keys }); found.replaceChildren(); q.value = ""; } catch (x) { toast(x.message); }
  } }, f, el("button", { class: "primary" }, "ADD THESE"));
  return el("details", {}, el("summary", {}, "ADD FROM LINEAR"), el("form", { class: "line", onsubmit: async (e) => {
    e.preventDefault();
    try {
      const { tickets } = await api("POST", "/api/play/linear/find", { q: q.value, team: team.value });
      found.replaceChildren(tickets.length ? put(el("div", {}, tickets.map((t) => el("label", { class: "check wide" }, el("input", { type: "checkbox", value: t.id, checked: tickets.length === 1 }), `${t.key} ${t.title}`))))
        : el("p", { class: "dim" }, "Nothing found."));
    } catch (x) { toast(x.message); }
  } }, team, q, el("button", {}, "FIND")), found);
}
function linearSaved(x) {
  const s = x.saved;
  if (!s?.state) return null;
  const again = async (estimate) => { try { await api("POST", `${at}/linear`, { do: "save", id: x.id, estimate }); } catch (e) { toast(e.message); } };
  if (s.state === "saved" || s.state === "saving") return el("small", { title: s.why ?? "" }, s.state === "saved" ? "✓ Linear" : "saving…");
  return [el("small", { class: "bad" }, s.why ?? ""), room.owns && el("button", { class: "tiny", "data-key": "l" + x.id, onclick: () => {
    if (s.state === "failed") return again();
    const n = prompt(`${x.title}\n${s.why}`);
    if (n) again(n.trim());
  } }, s.state === "failed" ? "RETRY" : "CHOOSE")];
}
/** A retro, ended: what would be made in Linear, then SEND. */
function linearSend(v) {
  const r = lin.remembered, error = el("p", { class: "error", role: "alert" }), shown = el("div", {}), team = teamPick(false), project = el("select", { "aria-label": "Project" });
  const tracking = el("input", { value: r.tracking ?? "", placeholder: "ABC-123", required: true }), rev = el("input", { type: "number", min: 1, value: r.revolution ?? 1, required: true }),
        cyc = el("input", { type: "number", min: 1, value: r.cycle ? r.cycle + 1 : 1, required: true });
  const projects = async () => {
    project.replaceChildren(el("option", { value: "" }, "No project"));
    if (!team.value) return;
    try { for (const p of (await api("POST", "/api/play/linear/projects", { team: team.value })).projects) project.append(el("option", { value: p.id, selected: p.id === r.project }, p.name)); } catch (e) { error.textContent = e.message; }
  };
  fillTeams(team, r.team).then(projects);
  team.addEventListener("change", projects);
  const body = () => ({ team: team.value, project: project.value, tracking: tracking.value, revolution: rev.value, cycle: cyc.value });
  const form = el("form", { onsubmit: async (e) => {
    e.preventDefault();
    error.textContent = "";
    const asked = body();
    let p;
    try { p = await api("POST", `${at}/linear`, { do: "plan", ...asked }); } catch (x) { error.textContent = x.message; return; }
    const send = el("button", { class: "primary", onclick: async () => {
      send.disabled = true;
      error.textContent = "";
      try {
        const d = await api("POST", `${at}/linear`, { do: "send", ...asked });
        done.replaceChildren(el("p", {}, "Made: ", ...[d.ticket, ...d.actions].flatMap((t) => [ticketLink(t), " "])), ...d.failed.map((f) => el("p", { class: "error" }, f)));
        send.textContent = "SEND AGAIN";
        send.hidden = d.failed.length === 0;
        for (const x of form.elements) x.disabled = true;   // it is begun: what is missing goes to the same place
      } catch (x) { error.textContent = x.message; }
      send.disabled = false;
    } }, "SEND"), done = el("div", { role: "status" });
    shown.replaceChildren(el("h3", {}, "THIS WILL BE MADE"), el("p", {}, el("b", {}, p.title), ` under ${asked.tracking.toUpperCase()}, with the full file`), el("pre", { class: "summary" }, p.summary || "An empty summary."),
      el("ul", {}, p.actions.map((a) => el("li", {}, a.text, a.owner && `, ${a.owner}`))), send, done);
  } }, el("div", { class: "line" }, el("label", {}, "Team", team), el("label", {}, "Project", project)), el("div", { class: "line" }, el("label", {}, "Tracking ticket", tracking), el("label", {}, "Revolution", rev), el("label", {}, "Cycle", cyc)),
    el("div", { class: "actions" }, el("button", {}, "SHOW ME FIRST")));
  form.addEventListener("input", () => shown.replaceChildren());
  return el("section", { class: "panel" }, el("h2", {}, "LINEAR"), form, error, shown);
}
const ticketLink = (t) => t.url ? el("a", { href: t.url, target: "_blank", rel: "noopener noreferrer" }, t.key) : t.key;

async function enter(code) {
  let room;
  try { room = await api("GET", `/api/play/${encodeURIComponent(code)}`); } catch (e) { return door(e.status === 429 || e.status === 404 ? e.message : "That could not be reached. Try again."); }
  history.replaceState(null, "", `/play/${code}`); tellBar();
  document.title = room.name;
  if (room.in) return open(room);
  if (room.owns) { await api("POST", `/api/play/${code}/join`, {}); return open(room); }
  if (room.ended) return door("That session has ended.");
  const name = el("input", { maxlength: 40, autocomplete: "given-name", required: true, value: store.get("play-name") ?? "" }), error = el("p", { class: "error", role: "alert" });
  main.replaceChildren(head(room.name, room.title), el("section", { class: "panel" }, el("form", { onsubmit: async (e) => {
    e.preventDefault();
    try { await api("POST", `/api/play/${code}/join`, { name: name.value }); store.set("play-name", name.value); open(room); } catch (x) { error.textContent = x.message; }
  } }, el("label", {}, "Your name", name), error, el("div", { class: "actions" }, el("button", { class: "primary" }, "JOIN")))));
  name.focus();
}

// ---- a room -------------------------------------------------------------------------------------------------------------
let at = "", room = null, view = null, parts = null, skew = 0, dragging = null, joining = null, seen = null, stop = () => {};
const act = async (what, more = {}) => { try { await api("POST", `${at}/do`, { do: what, ...more }); return true; } catch (e) { toast(e.message); return false; } };
const sure = (words) => confirm(words);

function open(r) {
  stop();
  room = r; at = `/api/play/${r.code}`; view = null; parts = null; seen = null; joining = null;
  main.replaceChildren(el("p", { class: "dim" }, "Opening…"));
  let es = null, over = false, poll = null, heard = false;
  const gone = (why) => { over = true; stop(); door(why ?? "That session is over."); };
  const ask = async () => {
    try { got(await api("GET", `${at}/view`)); heard = true; }
    catch (e) { if (!over && (e.status === 401 || e.status === 404)) gone(e.status === 401 ? "You are no longer in that session." : undefined); else if (!over) offline(true); }
  };
  const listen = () => {
    es?.close();
    es = new EventSource(`${at}/live`);
    es.onmessage = (m) => { heard = true; if (poll) { clearInterval(poll); poll = null; } got(JSON.parse(m.data)); };
    es.addEventListener("gone", () => ask());
    es.onerror = () => { offline(true); if (es.readyState === EventSource.CLOSED) { ask(); setTimeout(() => { if (!over) listen(); }, 3000); } };
  };
  listen();
  const slow = setTimeout(() => { if (!heard && !over) { ask(); poll = setInterval(ask, 1000); } }, 5000);   // a network that holds the stream back
  stop = () => { over = true; es?.close(); clearInterval(poll); clearTimeout(slow); };
}
function offline(on) { document.body.classList.toggle("offline", on); }
function got(v) {
  offline(false);
  skew = v.now - Date.now();
  view = v;
  if (v.host && v.file && !v.ended) store.set("play-copy", JSON.stringify({ text: v.file, name: fileName() }));
  if (dragging) return;   // drawn when it is let go
  draw();
}
const fileName = () => `${view.kind}-${new Date().toISOString().slice(0, 10)}.md`;
function save(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const a = el("a", { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
async function download() {
  try {
    const r = await fetch(`${at}/file`);
    if (!r.ok) throw new Error("It could not be downloaded. Try again.");
    save(await r.text(), fileName());
    return true;
  } catch (e) { toast(e.message); return false; }
}

function build() {
  const p = { title: el("h1", {}), bar: el("div", { class: "p-bar" }), people: el("ul", { class: "people" }), body: el("div", {}), tools: el("div", { class: "tools" }) };
  const link = room.link ?? `${location.origin}/play/${room.code}`;
  const invite = el("div", { class: "invite" }, el("span", { class: "dim" }, "Code"), el("b", { class: "big-code" }, room.code),
    el("button", { onclick: async (e) => {
      try { await navigator.clipboard.writeText(link); e.target.textContent = "COPIED"; } catch { prompt("The link:", link); return; }
      setTimeout(() => { e.target.textContent = "COPY LINK"; }, 2000);
    } }, "COPY LINK"));
  main.replaceChildren(el("header", { class: "p-head room" }, el("div", {}, p.title, p.bar), invite), el("p", { class: "lost" }, "Trying to reach it again…"), p.people, p.body, p.tools);
  (view.plan ? buildPlan : buildRetro)(p);
  return p;
}
function draw() {
  const v = view, first = !parts;
  if (v.ended) return drawEnd(v);
  parts ??= build();
  parts.title.textContent = v.plan && v.title ? `${v.name}: ${v.title}` : v.plan ? v.name : `${v.name.split(" ")[0]} ${v.title}`;
  fill(parts.people, [v.people, v.host, v.you], () => v.people.map((x) => person(v, x)));
  fill(parts.tools, [v.host, v.runs], () => [
    v.runs && el("button", { class: "quiet", onclick: () => { const t = prompt("The title:", view.title); if (t !== null) act("title", { text: t }); } }, "RENAME"),
    v.host && el("button", { onclick: () => sure("End it for everyone? It downloads to this computer.") && act("end") }, "END AND DOWNLOAD")]);
  (v.plan ? drawPlan : drawRetro)(v, parts, first);
  tick();
}
function person(v, x) {
  const menu = v.host && !x.host;
  return el("li", { class: `${x.here ? "" : "away"} ${x.voted ? "voted" : ""}` }, el("span", { class: "who" }, x.name, x.id === v.you && " (you)"),
    (x.host || x.runner) && el("small", {}, x.host ? "host" : "running it"),
    x.card !== undefined ? el("b", { class: "played" }, x.card ?? "–") : v.plan && el("b", { class: "played", "aria-label": x.voted ? "voted" : "not yet" }, x.voted ? "✓" : "…"),
    menu && el("button", { class: "tiny", "data-key": "run" + x.id, title: x.runner ? "Run it yourself again" : "Let them run it", onclick: () => act("run", { id: x.runner ? "" : x.id }) }, x.runner ? "TAKE BACK" : "LET RUN"),
    menu && el("button", { class: "tiny", "data-key": "rm" + x.id, "aria-label": `Remove ${x.name}`, onclick: () => sure(`Remove ${x.name}?`) && act("remove", { id: x.id }) }, "✕"));
}
async function drawEnd(v) {
  const numbers = () => v.plan && fill(parts.items, v.plan.items, () => v.plan.items.map((i) => el("li", {}, el("span", {}, i.title), linearSaved(i), el("b", {}, i.number ?? "–"))));
  if (parts?.ended) return void numbers();
  parts = { ended: true, items: el("ul", { class: "items" }) };
  numbers();
  $("show").hidden = true;
  $("edit").close();
  const p = v.plan, r = v.retro, hands = p ? p.items.filter((i) => i.hand) : [];
  main.replaceChildren(...[head(v.name, v.title), el("section", { class: "panel" }, el("h2", {}, "THAT'S IT"),
    el("p", {}, v.host ? "It is downloading to this computer." : "Thank you for playing."), el("button", { class: "primary", onclick: download }, "DOWNLOAD"),
    el("p", { class: "dim" }, "Everything is erased here in half an hour.")),
    p && el("section", { class: "panel" }, el("h2", {}, "THE NUMBERS"), parts.items,
      hands.length > 0 && [el("h3", {}, "THE HANDS OF THE DAY"), el("ul", {}, hands.map((i) => el("li", {}, `${HANDS[i.hand]}: ${i.title}`)))]),
    r && el("section", { class: "panel" }, el("h2", {}, "ACTION ITEMS"), r.actions.length ? el("ul", {}, r.actions.map((a) => el("li", {}, a.text, a.owner && `, ${a.owner}`))) : el("p", { class: "dim" }, "None.")),
    el("button", { class: "quiet", onclick: () => { stop(); door(); } }, "BACK TO PLAY")].filter(Boolean));
  const key = `play-done-${v.code}`;
  if (v.host && !store.get(key)) {
    store.set(key, "1");
    if (await download()) store.set("play-copy", null); else store.set(key, null);
  }
  if (r && v.host && room.owns && (await linear())?.who && parts?.ended) main.lastElementChild.before(linearSend(v));
}

// ---- GamePlan -----------------------------------------------------------------------------------------------------------
const HANDS = { turkey: "🦃 TURKEY!", everyone: "🎆 EVERYONE!", four: "FOUR OF A KIND", house: "FULL HOUSE", straight: "STRAIGHT", three: "THREE OF A KIND",
                twopairs: "TWO PAIRS", pair: "A PAIR", longshot: "THE LONG SHOT" };
function buildPlan(p) {
  Object.assign(p, { on: el("div", { class: "on" }), table: el("div", { class: "table" }), cards: el("div", { class: "hand", role: "group", "aria-label": "Your cards" }),
                     items: el("ul", { class: "items" }), text: el("textarea", { rows: 2, placeholder: "What to vote on, one a line", "aria-label": "What to vote on" }), auto: el("input", { type: "checkbox" }) });
  p.auto.addEventListener("change", () => act("auto", { on: p.auto.checked }));
  p.add = el("form", { onsubmit: async (e) => { e.preventDefault(); if (p.text.value.trim() && await act("add", { text: p.text.value })) p.text.value = ""; } }, p.text,
    el("div", { class: "line" }, el("button", { class: "primary" }, "ADD"), el("label", { class: "check" }, p.auto, "Show the cards once everyone has voted")));
  p.cycles = el("div", {});
  const from = el("div", {});
  if (room.owns) linear().then((l) => { if (l?.who) from.append(linearAdd()); });
  p.body.append(el("section", { class: "panel felt" }, p.on, p.table, p.cards), el("section", { class: "panel" }, el("h2", {}, "THE LIST"), p.items, p.add, from, p.cycles));
}
function drawPlan(v, p, first) {
  const g = v.plan, i = g.items.findIndex((x) => x.id === g.at), item = g.items[i], voters = v.people.filter((x) => x.here), done = voters.filter((x) => x.voted).length;
  p.bar.textContent = g.items.length ? `${g.items.filter((x) => x.number !== null).length} of ${g.items.length} done` : "";
  p.add.hidden = !v.runs;
  p.auto.checked = g.auto;
  fill(p.on, [item?.title, g.items.length, v.runs], () => item ? el("h2", { class: "item" }, item.title)
    : el("p", { class: "dim" }, g.items.length ? "Every item has its number." : v.runs ? "Add what to vote on, below." : "The host is choosing what to vote on."));
  fill(p.table, [g.at, g.shown, g.hand, g.offered, g.coffees, g.rest, g.edges, v.runs, done, voters.length, g.showings, v.people.map((x) => x.card)], () => item && [
    !g.shown && el("p", { class: "dim" }, `${done} of ${voters.length} have voted`),
    !g.shown && v.runs && el("button", { class: "primary", "data-key": "show", disabled: !v.people.some((x) => x.voted), onclick: () => act("show") }, "SHOW THE CARDS"),
    g.shown && el("div", { class: "cards" }, v.people.filter((x) => x.card).map((x) => el("figure", {}, card(x.card), el("figcaption", {}, x.name)))),
    g.shown && g.hand && el("p", { class: `hand-name ${g.hand}`, role: "status" }, HANDS[g.hand]),
    g.edges && el("p", {}, `The ${g.edges[0]} and the ${g.edges[1]}: say why?`),
    (g.coffees >= 2 || g.rest) && el("p", { class: "pot" }, el("span", { class: "steam", "aria-hidden": "true" }, "☕"),
      g.rest ? ["A break: ", el("b", { "data-until": g.rest }), v.runs && el("button", { class: "tiny", onclick: () => act("rest", { on: false }) }, "BACK")] 
             : [`${g.coffees} want a coffee. `, v.runs && el("button", { onclick: () => act("rest") }, "FIVE MINUTES")]),
    g.shown && v.runs && accepting(g)]);
  p.cards.hidden = g.shown;
  fill(p.cards, [g.at, g.mine, g.shown, g.deck], () => item && [...g.deck, ...g.extra].map((c) =>
    el("button", { class: "pcard", "data-key": "c" + c, "aria-pressed": g.mine === c ? "true" : "false", "aria-label": c === "☕" ? "I need a break" : c === "?" ? "I can't tell" : c,
                   disabled: g.shown, onclick: () => act("vote", { card: view.plan.mine === c ? null : c }) }, c)));
  fill(p.items, [g.items, g.at, v.runs], () => g.items.map((x) => el("li", { class: x.id === g.at ? "now" : "" }, el("span", {}, x.title, x.url && [" ", el("a", { href: x.url, target: "_blank", rel: "noopener noreferrer", "aria-label": `${x.key} in Linear` }, "↗")]), linearSaved(x), el("b", {}, x.number ?? ""),
    v.runs && x.id !== g.at && el("button", { class: "tiny", "data-key": "t" + x.id, onclick: () => act("turn", { id: x.id }) }, x.number === null ? "VOTE" : "AGAIN"),
    v.runs && el("button", { class: "tiny", "data-key": "d" + x.id, "aria-label": `Delete ${x.title}`, onclick: () => (x.number === null || sure("Delete it and its number?")) && act("drop", { id: x.id }) }, "✕"))));
  fill(p.cycles, [g.teams, room.owns], () => room.owns && g.teams.filter((t) => t.cycles.length).map((t) => el("label", {}, `${t.name}: accepted tickets go to`,
    el("select", { onchange: (e) => api("POST", `${at}/linear`, { do: "cycle", team: t.id, cycle: e.target.value }).catch((x) => toast(x.message)) },
      el("option", { value: "" }, "The cycle they are in"), t.cycles.map((c) => el("option", { value: c.id, selected: c.id === t.cycle }, c.name))))));
  if (!first && g.shown && g.hand && g.showings > seen) celebrate(g.hand, v.people.map((x) => x.card).filter((c) => g.deck.includes(c)), g);
  if (!g.shown) $("show").hidden = true;
  seen = g.showings;
}
function accepting(g) {
  const pick = el("select", { "aria-label": "The number" }, g.deck.map((c) => el("option", { selected: c === g.offered }, c)));
  return el("div", { class: "line middle" }, el("button", { "data-key": "again", onclick: () => act("again") }, "VOTE AGAIN"), pick,
    el("button", { class: "primary", "data-key": "accept", onclick: () => act("accept", { number: pick.value }) }, "ACCEPT"));
}
const card = (c) => el("span", { class: "pcard up" }, c);

/** About two seconds; a click or a key ends it. With less motion asked for, the hand's name on the table is all there is. */
let showTimer;
function celebrate(hand, cards, g) {
  if (still.matches) return;
  const show = $("show"), n = new Map();
  for (const c of cards) n.set(c, (n.get(c) ?? 0) + 1);
  const by = [...n].sort((a, b) => b[1] - a[1]), low = (l) => [...l].sort((a, b) => g.deck.indexOf(a) - g.deck.indexOf(b));
  const same = (k) => Array(by[k][1]).fill(by[k][0]);
  const used = { four: () => same(0).slice(0, 4), house: () => [...same(0), ...same(1).slice(0, 2)], straight: () => low(cards), three: () => same(0), twopairs: () => [...same(0), ...same(1)],
                 pair: () => same(0), longshot: () => g.edges ?? [] }[hand]?.() ?? [];
  const put = (e, vars) => { for (const [k, x] of Object.entries(vars)) e.style.setProperty(k, x); return e; };
  const mid = (used.length - 1) / 2;
  const sparks = hand === "everyone" || hand === "turkey" ? [20, 50, 78].flatMap((x, b) => Array.from({ length: 22 }, (_, i) => put(el("i", { class: "spark" }),
    { "--a": `${i / 22 * 360}deg`, "--l": `${x}%`, "--t": `${[38, 26, 44][b]}%`, "--w": `${b * .35}s`, "--h": `${(b * 110 + i * 9) % 360}` }))) : [];
  show.className = hand;
  show.replaceChildren(...sparks, ...(hand === "turkey" ? [el("span", { class: "bird" }, "🦃")] : []), ...(hand === "house" ? [el("span", { class: "roof" })] : []),
    el("div", { class: "dealt" }, used.map((c, i) => put(card(c), { "--i": i, "--o": i - mid }))), el("p", {}, HANDS[hand]));
  show.hidden = false;
  clearTimeout(showTimer);
  showTimer = setTimeout(hideShow, hand === "turkey" ? 3000 : 2200);
}
const hideShow = () => { $("show").hidden = true; };
$("show").addEventListener("click", hideShow);
addEventListener("keydown", hideShow);

// ---- the retros ---------------------------------------------------------------------------------------------------------
const PHASES = [["write", "WRITE"], ["sort", "SHOW AND SORT"], ["love", "VOTE"], ["talk", "TALK"]];
const SAY = { write: "Write what you think. Nobody sees the words yet.", sort: "Drag one onto another to join them, or use JOIN.", love: "Give your hearts to what matters most.", talk: "Talk it through, the most loved first. + makes an action item." };
function buildRetro(p) {
  const r = view.retro;
  p.steps = el("div", { class: "steps" });
  p.lists = {};
  p.forms = [];
  const columns = el("div", { class: `columns n${r.columns.length}` }, r.columns.map((c) => {
    const text = el("textarea", { rows: 2, maxlength: 500, placeholder: "Add one", "aria-label": `${r.theme[c]}: ${r.plain[c]}` });
    const send = async () => { const t = text.value.trim(); if (t && await act("write", { column: c, text: t })) { text.value = ""; text.focus(); } };
    text.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
    const form = el("form", { onsubmit: (e) => { e.preventDefault(); send(); } }, text, el("button", {}, "ADD"));
    p.forms.push(form);
    p.lists[c] = el("ul", { class: "entries" });
    return el("section", { class: `panel column ${c}` }, el("h2", {}, r.theme[c]), el("p", { class: "dim" }, r.plain[c]), form, p.lists[c]);
  }));
  p.actions = el("ul", { class: "items" });
  const todo = el("input", { maxlength: 500, placeholder: "Something to do", "aria-label": "Action item" }), owner = el("input", { maxlength: 40, placeholder: "Who", "aria-label": "Who will do it" });
  p.body.append(p.steps, columns, el("section", { class: "panel" }, el("h2", {}, "ACTION ITEMS"), p.actions,
    el("form", { class: "line", onsubmit: async (e) => { e.preventDefault(); if (todo.value.trim() && await act("action", { text: todo.value, owner: owner.value })) { todo.value = owner.value = ""; todo.focus(); } } },
      todo, owner, el("button", {}, "ADD"))));
}
function drawRetro(v, p) {
  const r = v.retro;
  if (r.phase === "write" || r.phase === "love") joining = null;
  p.bar.textContent = SAY[r.phase];
  for (const f of p.forms) f.hidden = r.phase === "love";
  fill(p.steps, [r.phase, r.until, v.runs, r.left], () => [
    ...PHASES.map(([id, label]) => v.runs ? el("button", { "data-key": id, "aria-pressed": r.phase === id ? "true" : "false", onclick: () => act("phase", { to: id }) }, label)
      : el("span", { class: r.phase === id ? "step now" : "step" }, label)),
    r.phase === "love" && el("b", { class: "left" }, `${r.left} ❤ left`),
    r.until && el("b", { class: "clock", "data-until": r.until }),
    v.runs && (r.until ? el("button", { class: "tiny", "data-key": "timer", onclick: () => act("timer", { minutes: 0 }) }, "STOP THE CLOCK")
      : el("button", { class: "tiny", "data-key": "timer", onclick: () => { const m = prompt("How many minutes?", "5"); if (m) act("timer", { minutes: Number(m) }); } }, "SET A CLOCK"))]);
  for (const c of r.columns) {
    const all = r.entries.filter((e) => e.column === c && !e.under);
    const under = Object.fromEntries(all.map((e) => [e.id, r.entries.filter((x) => x.under === e.id)]));
    fill(p.lists[c], [all, under, r.phase, joining, v.runs, r.left, r.actions.map((a) => a.from)], () => all.map((e) => entry(v, e, under[e.id])));
  }
  fill(p.actions, r.actions, () => r.actions.length ? r.actions.map((a) => el("li", {}, el("span", {}, a.text), a.owner && el("small", {}, a.owner),
    el("button", { class: "tiny", "data-key": a.id, onclick: () => edit(a.text, a.owner, (text, owner) => act("reaction", { id: a.id, text, owner }), () => act("unaction", { id: a.id })) }, "EDIT")))
    : el("li", { class: "dim" }, "None yet."));
}
function entry(v, e, under) {
  const r = v.retro, sorts = r.phase === "sort" || r.phase === "talk", taken = r.actions.some((a) => a.from === e.id);
  const mayDrop = e.mine || (r.phase !== "write" && v.runs);
  const body = (x, inner) => [el("span", { class: x.text === null ? "words hid" : "words", "aria-label": x.text === null ? "Not shown yet" : null }, x.text ?? "• • • • •"), x.by && el("small", {}, x.by),
    el("span", { class: "does" },
      inner && sorts && el("button", { class: "tiny", "data-key": "off" + x.id, onclick: () => act("stack", { id: x.id, onto: null }) }, "TAKE OFF"),
      !inner && r.phase === "love" && el("button", { class: "heart", "data-key": "h" + x.id, "aria-pressed": x.loved ? "true" : "false", "aria-label": "Heart", disabled: !x.loved && r.left === 0, onclick: () => act("love", { id: x.id }) }, x.loved ? "❤️" : "🤍"),
      x.hearts > 0 && el("b", { class: "hearts" }, `${x.hearts} ❤`),
      !inner && sorts && (joining && joining !== x.id ? el("button", { class: "tiny primary", "data-key": "j" + x.id, onclick: () => { const id = joining; joining = null; act("stack", { id, onto: x.id }); draw(); } }, "JOIN HERE")
        : el("button", { class: "tiny", "data-key": "j" + x.id, "aria-pressed": joining === x.id ? "true" : "false", onclick: () => { joining = joining === x.id ? null : x.id; draw(); } }, joining === x.id ? "CANCEL" : "JOIN")),
      !inner && x.text !== null && r.phase !== "love" && !taken && el("button", { class: "tiny", "data-key": "+" + x.id, "aria-label": "Make it an action item", title: "Make it an action item", onclick: () => act("action", { id: x.id }) }, "+"),
      x.mine ? el("button", { class: "tiny", "data-key": "e" + x.id, onclick: () => edit(x.text, null, (text) => act("edit", { id: x.id, text }), () => act("unwrite", { id: x.id })) }, "EDIT")
        : mayDrop && !inner && el("button", { class: "tiny", "data-key": "x" + x.id, "aria-label": "Delete it", onclick: () => sure("Delete what someone else wrote?") && act("unwrite", { id: x.id }) }, "✕"))];
  const li = el("li", { draggable: sorts ? "true" : null, class: taken ? "entry taken" : "entry" }, body(e, false), under.length > 0 && el("ul", {}, under.map((x) => el("li", {}, body(x, true)))));
  if (sorts) {
    li.addEventListener("dragstart", (d) => { dragging = e.id; d.dataTransfer.setData("text/plain", ""); d.dataTransfer.effectAllowed = "move"; });
    li.addEventListener("dragend", () => { dragging = null; draw(); });
    li.addEventListener("dragover", (d) => { if (dragging && dragging !== e.id) { d.preventDefault(); li.classList.add("over"); } });
    li.addEventListener("dragleave", () => li.classList.remove("over"));
    li.addEventListener("drop", (d) => { d.preventDefault(); li.classList.remove("over"); if (dragging && dragging !== e.id) act("stack", { id: dragging, onto: e.id }); });
  }
  return li;
}
let saving = null, dropping = null;
function edit(text, owner, onsave, ondrop) {
  $("edit-text").value = text; $("edit-owner").value = owner ?? ""; $("edit-owner-label").hidden = owner === null;
  saving = onsave; dropping = ondrop;
  $("edit").showModal();
}
$("edit-form").addEventListener("submit", (e) => { e.preventDefault(); $("edit").close(); saving?.($("edit-text").value, $("edit-owner").value); });
$("edit-cancel").addEventListener("click", () => $("edit").close());
$("edit-drop").addEventListener("click", () => { $("edit").close(); dropping?.(); });

function tick() {
  for (const x of document.querySelectorAll("[data-until]")) {
    const s = Math.max(0, Math.round((Number(x.dataset.until) - Date.now() - skew) / 1000));
    x.textContent = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "Time!";
  }
}
setInterval(tick, 500);

const asked = /^\/play\/([A-Za-z0-9]+)$/.exec(location.pathname)?.[1]?.toUpperCase();
if (asked === "LINEAR") linearBack(); else if (asked) enter(asked); else door();
