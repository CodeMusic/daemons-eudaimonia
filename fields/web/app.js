import { $, api, el, eudaimonia, onDashboard } from "./ui.js";

// each lane's colour, its own everywhere
const COLOURS = ["#e9c46a", "#81b29a", "#e07a5f", "#b08be0", "#5bb8c9", "#d98cb3", "#a3c957", "#e8a05c", "#8fa6e8", "#c9b79c", "#6fcf97", "#f28b82"];
let roster = [], comms = [], open = null, last = 0, timer = null;
let account = null;
let looks = false;   // an observer (E-78)
const colour = (lane) => COLOURS[Math.max(0, roster.findIndex((e) => e.lane === lane)) % COLOURS.length];
const sprite = (id, cls = "") => el("img", { src: `/sprite/${id}.png`, alt: "", class: cls });
const tint = (e, c) => { e.style.setProperty("--c", c); return e; };   // set by script: the page's policy allows no inline style

function drawComms() {
  const talking = new Set(comms.filter((c) => c.kind === "direct").map((c) => c.members[0]));
  const rest = roster.filter((e) => !talking.has(e.lane));
  $("comms").replaceChildren(...comms.map((c) => {
    const e = c.kind === "direct" && roster.find((x) => x.lane === c.members[0]);
    return el("button", { "aria-current": String(c.id === open?.id), onclick: () => show(c) },
      ...(e ? [sprite(e.species, "tiny"), ` ${e.name} · ${e.lane}`] : [`${c.room ? "✉" : c.kind === "unified" ? "●" : c.kind === "direct" ? "@" : "#"} ${c.name}${c.room?.status === "closed" ? " (closed)" : ""}`]));
  }), ...(rest.length ? [el("h3", {}, "DAEMONS"), ...rest.map((e) => el("button", { title: looks ? `${e.name}: an observer looks, and does not write` : `Talk to ${e.name}`, disabled: looks, onclick: () => talk(e) },
    sprite(e.species, "tiny"), ` ${e.name} · ${e.lane}`))] : []));
}
/** pick a daemon, write to it: its 1:1, made the first time */
async function talk(e) {
  try {
    const { comm } = await api("POST", "/api/comms", { members: [e.lane] });
    await loadComms(); show(comm); $("text").focus();
  } catch (err) { $("app").classList.add("open"); $("error").textContent = err.message; }
}
// E-167: whether a guest of the site reads a comm: the site's to say, so only where it serves this page
async function site(method, q = "", body) {
  const r = await fetch(`/api/fields/guests${q}`, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body && JSON.stringify(body), credentials: "same-origin" }), v = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(v.error || `The server said ${r.status}.`);
  return v;
}
const choice = (words, id, read, upto) => el("button", { type: "button", onclick: async () => {
  try { await site("POST", "", { id, read, ...(upto ? { upto } : {}) }); $("error").textContent = ""; } catch (e) { $("error").textContent = e.message; }
  drawGuests(); drawOthers();
} }, words);
async function drawGuests() {
  const c = open, upto = last;
  if (!onDashboard || looks || !c || !upto) { $("guests").hidden = true; return; }
  const g = await site("GET", `?id=${c.id}`).then((r) => r.guests, () => null);   // none where only a notice was said
  if (open?.id !== c.id) return;
  $("guests").hidden = !g;
  if (g) $("guests").replaceChildren(g.line, ...(g.next ? [" ", choice(g.back ? "Let guests read the rest" : "Let guests read all of it", c.id, true, upto)] : []), ...(g.back ? [" ", choice(g.read === "none" ? "Take it back" : "Make it members only", c.id, false)] : []));
}
/** for an admin: what guests read of other people's comms */
async function drawOthers() {
  const others = onDashboard && account?.admin ? await site("GET").then((r) => r.others, () => []) : [];
  $("others").replaceChildren(...(others.length ? [el("h3", {}, "OTHERS' COMMS, AND GUESTS"), ...others.map((o) => el("p", {}, `${o.name} `, choice(o.held ? "Stop keeping it" : "Make it members only", o.id, o.held)))] : []));
}
async function loadComms() { comms = (await api("GET", "/api/comms")).comms; drawComms(); }

function show(c) {
  open = c; last = 0; $("guests").hidden = true;
  $("app").classList.add("open");
  $("log").replaceChildren(); $("error").textContent = ""; $("title").textContent = c.name; $("thinking").hidden = true;
  const members = c.kind === "unified" ? roster : roster.filter((e) => c.members.includes(e.lane));
  $("faces").replaceChildren(...members.map((e) => {
    const at = e.presence?.state === "working" ? "at work" : e.presence?.state ?? "not known";
    const i = sprite(e.species, "face" + (at === "at work" ? "" : " away"));
    i.title = i.alt = `${e.name}, ${e.lane}: ${at}`;
    return i;
  }));
  drawRoom(c.room); drawComms(); poll();
}
const HINT = $("text").placeholder;
/** E-179: a chat with somebody from the contacts, by text; `room` is undefined in any other */
function drawRoom(room) {
  if (open && room && open.room?.status !== room.status) { open.room = room; loadComms().catch(() => {}); }
  const closed = room?.status === "closed";
  $("shut").hidden = !room || closed; $("shut").disabled = false; $("say").hidden = looks || closed;
  $("text").placeholder = room ? `Text ${room.name}…${open.members.length ? " (name a daemon and it answers too)" : ""}` : HINT;
}
$("shut").addEventListener("click", async () => {
  const c = open;
  $("shut").disabled = true;
  try { const { comm } = await api("POST", `/api/comms/${c.id}/close`, {}); if (open?.id === c.id) { drawRoom(comm.room); await poll(); } }
  catch (e) { if (open?.id === c.id) { $("shut").disabled = false; $("error").textContent = e.message; } }
});

function row(m) {
  if (m.from.kind === "notice") return el("p", { class: "notice" }, m.text);
  if (m.from.kind === "person" && m.from.id === "text") return el("div", { class: "row" }, el("span", { class: "theirs", "aria-hidden": "true" }, [...m.from.name][0]), el("div", {}, el("p", { class: "by" }, `${m.from.name} · by text`), el("div", { class: "bubble" }, m.text)));
  if (m.from.kind === "person") return el("div", { class: "row mine" }, el("img", { src: "/art/player.png", alt: "" }), el("div", { class: "bubble" }, m.text));
  return tint(el("div", { class: "row" }, sprite(m.from.species), el("div", {}, el("p", { class: "by" }, `${m.from.name} · ${m.from.id}`),
    el("div", { class: "bubble" }, m.text), m.cites.length > 0 && el("p", { class: "cites" }, "from " + m.cites.join(", ")), m.draft && draft(m))), colour(m.from.id));
}

/** an email a daemon drafted: yours to change, and sent by nothing but its button */
function draft(m, d = m.draft) {
  if (d.status !== "open") return el("p", { class: "cites" }, d.status === "dropped" ? "Draft thrown away." : `Handed to D-Mail to send: “${d.subject}”. D-MAIL says when it has gone.`);
  const subject = el("input", { maxlength: 140, value: d.subject, "aria-label": "Subject" }), body = el("textarea", { rows: 8, maxlength: 8000, "aria-label": "Email" }, d.body);
  const to = d.emails.map((e) => el("input", { type: "checkbox", value: e, checked: true })), include = el("input", { type: "checkbox" });
  const error = el("p", { class: "error", role: "alert" });
  const act = async (b) => {
    buttons.forEach((x) => { x.disabled = true; });
    try { card.replaceWith(draft(m, (await api("POST", `/api/comms/${m.comm}/drafts/${m.id}`, b)).draft)); }
    catch (e) { error.textContent = e.message; buttons.forEach((x) => { x.disabled = false; }); }   // the words stay
  };
  const buttons = [el("button", { type: "button", onclick: () => act({ do: "drop" }) }, "Throw away"),
    el("button", { type: "button", class: "primary", onclick: () => act({ do: "send", emails: to.filter((i) => i.checked).map((i) => i.value), subject: subject.value, body: body.value, include: include.checked }) }, "Send email")];
  const card = el("div", { class: "draft" }, el("p", { class: "dim" }, "Email, from Rover's address, to:"), to.map((i) => el("label", {}, i, i.value)), subject, body,
    el("label", {}, include, `Let ${m.from.name} read their answers and write back without asking`), error, el("div", { class: "actions" }, buttons));
  return card;
}

async function poll() {
  clearTimeout(timer);
  const c = open;
  if (!c) return;
  let wait = 4000;
  try {
    const { messages, thinking, room } = await api("GET", `/api/comms/${c.id}/messages?after=${last}`);
    if (open?.id !== c.id) return;                     // another comm was opened meanwhile
    const fresh = messages.filter((m) => m.id > last);   // two polls may overlap: each message drawn once
    for (const m of fresh) { $("log").append(row(m)); last = m.id; }
    if (fresh.length) { $("log").scrollTop = $("log").scrollHeight; drawGuests(); }
    if (room) drawRoom(room);
    $("thinking").hidden = thinking === null;
    $("thinking").textContent = thinking ? `${thinking} is thinking…` : "…";
    $("say").querySelector("button").disabled = thinking !== null;
    if (thinking !== null) wait = 1000;
    $("error").textContent = "";
  } catch (e) { if (open?.id === c.id) $("error").textContent = e.message; }
  if (open?.id === c.id) { clearTimeout(timer); timer = setTimeout(poll, wait); }
}

$("say").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const text = $("text").value.trim(), button = $("say").querySelector("button");
  if (!text || !open || button.disabled) return;
  button.disabled = true;
  try { await api("POST", `/api/comms/${open.id}/messages`, { text }); $("text").value = ""; await poll(); loadComms().catch(() => {}); }
  catch (e) { button.disabled = false; $("error").textContent = e.message; }   // the words stay in the box
});
$("text").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("say").requestSubmit(); } });
$("back").addEventListener("click", () => { $("app").classList.remove("open"); open = null; clearTimeout(timer); drawComms(); });

function people() {
  const all = $("entangled").checked, fields = [...new Set(roster.map((e) => e.field))].filter((f) => all || f === $("field").value);
  $("field-label").hidden = all;
  $("people").replaceChildren(...fields.flatMap((f) => [el("h3", {}, f), ...roster.filter((e) => e.field === f).map((e) =>
    el("label", {}, el("input", { type: "checkbox", value: e.lane }), sprite(e.species, "face"), `${e.name} · ${e.lane}`))]));
}
$("new").addEventListener("click", () => {
  $("field").replaceChildren(...[...new Set(roster.map((e) => e.field))].map((f) => el("option", { value: f }, f)));
  $("entangled").checked = false; $("name").value = ""; $("make-error").textContent = "";
  people(); $("make").showModal();
  $("by-text").hidden = !account.admin; if (account.admin) reachable();
});
// E-179: whom a chat by text may be with: the contacts, narrowed in SETTINGS: PEOPLE
let reading = 0;
async function reachable() {
  const mine = ++reading, box = $("person"), said = $("person-said");
  box.replaceChildren(el("option", { value: "" }, "Nobody")); box.disabled = true; $("person-note").hidden = true; said.textContent = "Reading your contacts…";
  let v;
  try { v = await api("GET", "/api/comms/people"); } catch (e) { if (mine === reading) said.textContent = e.message; return; }
  if (mine !== reading) return;
  box.append(...v.people.map((p) => el("option", { value: p.id, disabled: !p.may }, `${p.name} · ${p.may ? p.shown : "not allowed now"}`)));
  // E-181: a new group text can't be begun from here, so these are the ones RoverByte is already in
  box.append(el("optgroup", { label: "Group texts with RoverByte in them" }, ...(v.groups.length ? v.groups.map((g) => el("option", { value: `group:${g.id}`, disabled: !g.may }, `${g.name} · ${!g.may ? "not everyone is allowed" : g.last ? `last used ${new Date(g.last).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : "not used yet"}`))
    : [el("option", { disabled: true }, v.groupsWhy ?? "None yet")])));
  box.disabled = !v.people.length && !v.groups.length;
  said.textContent = !v.out ? "All messages out are switched off in SETTINGS, so nobody can be texted." : v.people.length ? "For a new group, start a group text on your phone with RoverByte in it." : "Nobody in your contacts has a number.";
}
$("person").addEventListener("change", () => {
  const v = $("person").value;
  $("person-note").hidden = !v;
  $("whom-note").textContent = v.startsWith("group:") ? "Everyone in the group text gets what's written here, and what any of them texts there shows here." : "They get it as texts from RoverByte, and what they text back shows here.";
});
$("entangled").addEventListener("change", people); $("field").addEventListener("change", people);
$("cancel").addEventListener("click", () => $("make").close());
$("make").querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); $("create").click(); });
$("create").addEventListener("click", async () => {
  try {
    const { comm } = await api("POST", "/api/comms", { members: [...$("people").querySelectorAll(":checked")].map((i) => i.value), name: $("name").value, ...($("person").value.startsWith("group:") ? { group: $("person").value.slice(6) } : { person: $("person").value || undefined }), entangled: $("entangled").checked });
    $("make").close(); await loadComms(); show(comm);
  } catch (e) { $("make-error").textContent = e.message; }
});

try {
  const me = await api("GET", "/api/me"), signIn = me.signIn;
  account = me.account;
  if (!account) {
    $("gate").hidden = false;
    $("gate").replaceChildren("FIELDS uses your EUDAIMONIA sign-in. ", el("a", { href: eudaimonia(signIn) }, "Sign in there"), ", then reload this page.");
  } else {
    looks = account.level === "observer";
    for (const a of document.querySelectorAll(".site")) a.hidden = !onDashboard; $("dmail").hidden = !account.admin; $("new").hidden = $("say").hidden = looks;
    roster = (await api("GET", "/api/roster")).roster;
    await loadComms(); drawOthers();
    $("app").hidden = false;
    if (looks && !comms.length) { $("title").textContent = "FIELDS"; $("log").replaceChildren(el("p", { class: "notice" }, "You're an observer here: you can see the daemons, but not write to them. Ask an admin if you'd like to.")); }
    if (matchMedia("(min-width: 641px)").matches && comms.length) show(comms[0]);
    setInterval(async () => { try { roster = (await api("GET", "/api/roster")).roster; drawComms(); } catch { /* the next time */ } }, 60_000);
  }
} catch (e) { $("gate").hidden = false; $("gate").textContent = e.message; }
