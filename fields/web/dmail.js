import { $, ago, api, el, eudaimonia, onDashboard } from "./ui.js";

const BOXES = { inbox: "Inbox", company: "In the company", sent: "Sent", email: "Email", settings: "Settings" };
const ROLES = { engineer: "Engineer", "resolution-conductor": "Resolution Conductor" };
let roster = [], mail = null, box = "inbox";
const daemon = (lane) => roster.find((e) => e.lane === lane);
const nameOf = (lane) => (lane === null ? "You" : daemon(lane)?.name ?? lane);
const face = (lane) => { const d = daemon(lane); return d ? el("img", { src: `/sprite/${d.species}.png`, alt: "" }) : el("img", { src: "/art/player.png", alt: "" }); };
// as it was when it was sent, which may not be now
const roleOf = (l) => (l.from === null ? (l.to ? `to ${nameOf(l.to)}, ${l.to}` : "by email") : l.from.includes("@") ? "a person" : `${ROLES[l.role] ?? l.role}, ${l.from}`);
const kindOf = (l) => l.kind.replace("-", " ");
const where = (l) => ({ held: l.from === null ? "waiting for an answer" : l.up ? (l.navigator ? "with its Navigator" : "with its Conductor") : `with ${nameOf(l.to)}`, answered: "answered", folded: "folded into another", queued: "", inbox: "", mailed: "" })[l.status];
const SENT = { queued: "to be emailed", sending: "being emailed", sent: "emailed", failed: "NOT emailed", unknown: "may not have been emailed" };

function nav() {
  $("comms").replaceChildren(...Object.entries(BOXES).map(([k, name]) => el("button", { "aria-current": String(k === box), onclick: () => list(k) },
    name + (k === "inbox" && mail.unread ? ` (${mail.unread})` : ""))));
}
async function load() { mail = await api("GET", "/api/dmail"); nav(); }
// E-166: whether a guest of the site reads a letter: the site's to say, so only where it serves this page
let guests = {}, lines = [];
async function site(method, body) {
  const r = await fetch("/api/dmail/guests", { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body && JSON.stringify(body), credentials: "same-origin" }), v = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(v.error || `The server said ${r.status}.`);
  return v;
}
async function seen() { if (onDashboard) try { guests = (await site("GET")).letters; } catch { guests = {}; } }
function guestLine(l) {
  const p = el("p", { class: "dim" }), draw = () => { const g = guests[l.id]; p.hidden = !g; if (g) p.replaceChildren(g.line, " ", ...(g.may ? [el("button", { class: "guests", onclick: async () => {
    $("error").textContent = "";
    try { await site("POST", { id: l.id, read: g.next }); await seen(); lines.forEach((f) => f()); } catch (e) { fail(e); }
  } }, g.next ? "Let guests read it" : "Members only")] : [])); };
  lines.push(draw); draw();
  return p;
}
const fail = (e) => { $("error").textContent = e.message; };
async function act(b) { $("error").textContent = ""; mail = await api("POST", "/api/dmail", b); nav(); }

function list(k) {
  box = k; nav(); $("app").classList.add("open"); $("error").textContent = ""; $("title").textContent = BOXES[k];
  $("waiting").hidden = k !== "inbox" || !mail.waiting;
  $("waiting").textContent = `${mail.waiting} more waiting: ${mail.cap} may reach you in a week.`;
  if (k === "settings") return settings();
  const ls = mail[k];
  $("log").replaceChildren(...(ls.length ? ls.map((l) => el("button", { class: "mail" + (k === "inbox" && !l.read ? " unread" : ""), onclick: () => open(l) }, face(l.from ?? l.to),
    el("span", {}, el("b", {}, l.subject), el("small", {}, `${nameOf(l.from)} · ${roleOf(l)} · ${kindOf(l)}${k === "inbox" ? "" : " · " + where(l)}`)), el("time", { datetime: l.at }, ago(l.reached ?? l.at))))
    : [el("p", { class: "notice" }, "Nothing here.")]));
}

function letter(l) {
  return el("article", { class: "letter" }, el("div", { class: "head" }, face(l.from), el("div", {}, el("p", {}, nameOf(l.from)), el("p", { class: "dim" }, `${roleOf(l)} · ${kindOf(l)} · ${ago(l.at)}`))),
    el("p", { class: "text" }, l.body), l.tickets.length > 0 && el("p", { class: "dim" }, "About " + l.tickets.join(", ")),
    l.email && el("p", { class: "dim" }, `${SENT[l.email.status]} to ${l.email.to.join(", ")}${l.email.why ? `: ${l.email.why}` : ""}`),
    l.steps.map((s) => el("p", { class: "dim" }, `${nameOf(s.by)} ${s.what} it${s.note ? `: ${s.note}` : ""}`)), guestLine(l));
}

async function open(l) {
  await seen(); lines = [];
  $("title").textContent = l.subject; $("waiting").hidden = true;
  const all = [...mail.inbox, ...mail.company, ...mail.sent, ...mail.email].filter((x, i, a) => x.thread === l.thread && a.findIndex((y) => y.id === x.id) === i).sort((a, b) => a.id - b.id);
  const text = el("textarea", { rows: 5, maxlength: 8000, "aria-label": "Your answer" });
  const sender = (label, more) => { const send = el("button", { class: "primary", onclick: async () => {
    send.disabled = true;
    try { await act({ do: "send", re: l.id, body: text.value, ...more }); list(more.people ? "email" : "sent"); } catch (e) { send.disabled = false; fail(e); }   // the words stay
  } }, label); return send; };
  const th = mail.threads.find((t) => t.thread === l.thread), fromDaemon = l.from && !l.from.includes("@");
  const ways = !th ? (l.status === "inbox" ? [sender("Reply", {})] : [])
    : [...(fromDaemon ? [sender(`Reply to ${nameOf(l.from)} only`, {})] : []), ...(mail.emailOn && !th.ended ? [sender(`Email ${th.people.join(", ")}`, { people: true })] : [])];
  const end = th && !th.ended && el("button", { onclick: async () => { try { await act({ do: "end", thread: l.thread }); list(box); } catch (e) { fail(e); } } }, "End this correspondence");
  const note = th && el("p", { class: "dim" }, th.ended ? "Ended." : `With ${th.people.join(", ")}, by email.${th.lane ? ` ${nameOf(th.lane)} may answer them.` : ""}`);
  $("log").replaceChildren(el("div", {}, el("button", { onclick: () => list(box) }, `‹ ${BOXES[box]}`)), ...all.map(letter), ...(note ? [note] : []), ...(ways.length ? [el("div", { class: "answer" }, text, ways)] : []), ...(end ? [end] : []));
  $("log").scrollTop = 0;
  if (l.status === "inbox" && !l.read) act({ do: "read", id: l.id }).catch(fail);
}

function settings() {
  const n = el("input", { id: "cap", type: "number", min: 0, max: 100, value: mail.cap }), said = el("p", { class: "dim", role: "status" });
  $("log").replaceChildren(el("label", {}, "Letters that may reach you in a week ", n), el("div", {}, el("button", { class: "primary", onclick: async () => {
    try { await act({ do: "cap", cap: n.value === "" ? null : Number(n.value) }); said.textContent = "Saved."; } catch (e) { said.textContent = ""; fail(e); }
  } }, "Save")), said);
}

// E-178: whom an email may be started to: the contacts, narrowed in SETTINGS: PEOPLE. A group ticks everyone in it.
let picked = 0;
async function picks() {
  const mine = ++picked, box = $("picks"), said = $("picks-said");
  box.replaceChildren(); said.textContent = "Reading your contacts…";
  let v;
  try { v = await api("GET", "/api/dmail/people"); } catch (e) { if (mine === picked) said.textContent = e.message; return; }
  if (mine !== picked) return;
  const tick = (p) => el("input", { type: "checkbox", value: p.id, disabled: !p.may, "data-card": true });
  const people = v.people.map((p) => { const i = tick(p); return [p.id, i, el("label", { class: p.may ? "" : "off" }, i, el("span", {}, p.name, " ", el("small", { class: "dim" }, p.may ? p.shown : "not allowed now")))]; });
  const groups = v.groups.map((g) => {
    const all = people.filter(([id]) => g.people.includes(id)).map(([, i]) => i), i = el("input", { type: "checkbox", disabled: !g.may, onchange: () => { all.forEach((x) => { x.checked = i.checked; }); } });
    const same = () => { i.checked = all.length > 0 && all.every((x) => x.checked); };
    people.forEach(([, x]) => x.addEventListener("change", same));
    return el("label", { class: g.may ? "" : "off" }, i, el("span", {}, el("b", {}, g.name), " ", el("small", { class: "dim" }, g.may ? `${g.people.length} people` : "not everyone in it can be emailed")));
  });
  box.replaceChildren(...groups, ...people.map(([, , l]) => l));
  said.textContent = !v.out ? "All messages out are switched off in SETTINGS: only you can be emailed." : people.length ? "" : "Nobody in your contacts has an email.";
}

$("back").addEventListener("click", () => $("app").classList.remove("open"));
$("new").addEventListener("click", () => {
  $("people-row").hidden = $("people-note").hidden = !mail.emailOn;
  $("to").replaceChildren(...(mail.emailOn ? [el("option", { value: "" }, "No daemon")] : []), ...roster.map((e) => el("option", { value: e.lane }, `${e.name} · ${e.lane}`)));
  $("people").value = $("subject").value = $("body").value = $("make-error").textContent = ""; $("make").showModal();
  if (mail.emailOn) picks();
});
$("cancel").addEventListener("click", () => $("make").close());
$("make").querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); $("create").click(); });
$("create").addEventListener("click", async () => {
  $("create").disabled = true;
  const emails = $("people").value.split(/[\s,;]+/).filter(Boolean), cards = [...document.querySelectorAll("[data-card]:checked")].map((i) => i.value), real = emails.length + cards.length > 0;
  try { await act({ do: real ? "email" : "send", emails, cards, to: $("to").value, subject: $("subject").value, body: $("body").value }); $("make").close(); list(real ? "email" : "sent"); }
  catch (e) { $("make-error").textContent = e.message; } finally { $("create").disabled = false; }
});

try {
  const { account, signIn } = await api("GET", "/api/me");
  if (!account) {
    $("gate").hidden = false;
    $("gate").replaceChildren("D-MAIL uses your EUDAIMONIA sign-in. ", el("a", { href: eudaimonia(signIn) }, "Sign in there"), ", then reload this page.");
  } else {
    [roster] = await Promise.all([api("GET", "/api/roster").then((r) => r.roster), load()]);
    for (const a of document.querySelectorAll(".site")) a.hidden = !onDashboard;
    $("app").hidden = false;
    if (matchMedia("(min-width: 641px)").matches) list("inbox");
    setInterval(() => load().catch(() => {}), 60_000);
  }
} catch (e) { $("gate").hidden = false; $("gate").textContent = e.message; }
