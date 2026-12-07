import { $, ago, api, el } from "./ui.js";

const BOXES = { inbox: "Inbox", company: "In the company", sent: "Sent", settings: "Settings" };
const ROLES = { engineer: "Engineer", "resolution-conductor": "Resolution Conductor" };
let roster = [], mail = null, box = "inbox";
const daemon = (lane) => roster.find((e) => e.lane === lane);
const nameOf = (lane) => (lane === null ? "You" : daemon(lane)?.name ?? lane);
const face = (lane) => { const d = daemon(lane); return d ? el("img", { src: `/sprite/${d.species}.png`, alt: "" }) : el("img", { src: "/art/player.png", alt: "" }); };
// as it was when it was sent, which may not be now
const roleOf = (l) => (l.from === null ? `to ${nameOf(l.to)}, ${l.to}` : `${ROLES[l.role] ?? l.role}, ${l.from}`);
const kindOf = (l) => l.kind.replace("-", " ");
const where = (l) => ({ held: l.from === null ? "waiting for an answer" : l.up ? "with its Conductor" : `with ${nameOf(l.to)}`, answered: "answered", folded: "folded into another", queued: "", inbox: "" })[l.status];

function nav() {
  $("comms").replaceChildren(...Object.entries(BOXES).map(([k, name]) => el("button", { "aria-current": String(k === box), onclick: () => list(k) },
    name + (k === "inbox" && mail.unread ? ` (${mail.unread})` : ""))));
}
async function load() { mail = await api("GET", "/api/dmail"); nav(); }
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
    l.steps.map((s) => el("p", { class: "dim" }, `${nameOf(s.by)} ${s.what} it${s.note ? `: ${s.note}` : ""}`)));
}

async function open(l) {
  $("title").textContent = l.subject; $("waiting").hidden = true;
  const all = [...mail.inbox, ...mail.company, ...mail.sent].filter((x) => x.thread === l.thread).sort((a, b) => a.id - b.id);
  const text = el("textarea", { rows: 5, maxlength: 8000, "aria-label": "Your answer" });
  const send = el("button", { class: "primary", onclick: async () => {
    send.disabled = true;
    try { await act({ do: "send", re: l.id, body: text.value }); list("sent"); } catch (e) { send.disabled = false; fail(e); }   // the words stay
  } }, "Reply");
  $("log").replaceChildren(el("div", {}, el("button", { onclick: () => list(box) }, `‹ ${BOXES[box]}`)), ...all.map(letter), ...(l.status === "inbox" ? [el("div", { class: "answer" }, text, send)] : []));
  $("log").scrollTop = 0;
  if (l.status === "inbox" && !l.read) act({ do: "read", id: l.id }).catch(fail);
}

function settings() {
  const n = el("input", { id: "cap", type: "number", min: 0, max: 100, value: mail.cap }), said = el("p", { class: "dim", role: "status" });
  $("log").replaceChildren(el("label", {}, "Letters that may reach you in a week ", n), el("div", {}, el("button", { class: "primary", onclick: async () => {
    try { await act({ do: "cap", cap: n.value === "" ? null : Number(n.value) }); said.textContent = "Saved."; } catch (e) { said.textContent = ""; fail(e); }
  } }, "Save")), said);
}

$("back").addEventListener("click", () => $("app").classList.remove("open"));
$("new").addEventListener("click", () => {
  $("to").replaceChildren(...roster.map((e) => el("option", { value: e.lane }, `${e.name} · ${e.lane}`)));
  $("subject").value = $("body").value = $("make-error").textContent = ""; $("make").showModal();
});
$("cancel").addEventListener("click", () => $("make").close());
$("make").querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); $("create").click(); });
$("create").addEventListener("click", async () => {
  $("create").disabled = true;
  try { await act({ do: "send", to: $("to").value, subject: $("subject").value, body: $("body").value }); $("make").close(); list("sent"); }
  catch (e) { $("make-error").textContent = e.message; } finally { $("create").disabled = false; }
});

try {
  const { account, signIn } = await api("GET", "/api/me");
  if (!account) {
    $("gate").hidden = false;
    $("gate").replaceChildren("D-MAIL uses your EUDAIMONIA sign-in. ", el("a", { href: `http://${location.hostname}:${signIn}/` }, "Sign in there"), ", then reload this page.");
  } else {
    [roster] = await Promise.all([api("GET", "/api/roster").then((r) => r.roster), load()]);
    $("app").hidden = false;
    if (matchMedia("(min-width: 641px)").matches) list("inbox");
    setInterval(() => load().catch(() => {}), 60_000);
  }
} catch (e) { $("gate").hidden = false; $("gate").textContent = e.message; }
