// UNIFIED & ALIGNED WILL (E-83). A member watches; the CEO calls it, holds THE ROOM (will_room.js), says the will, takes each Field's
// promise, hears the doubts and plants the seed. Its rules are the site's (src/will.ts). Every word DRAFT.
import { litNow, manners, play, prime, row as accordRow, yearKey } from "./accord.js";
import { home, score, year } from "./accord_model.js";
import { sure } from "./ask.js";
import { grown, seed, STAGES } from "./seed.js";
import { Mic, noMic } from "./mic.js";
import { $, api, day, el as make } from "./ui.js";
import { guestPage } from "./will_guest.js";
import { hush, record as roomRecord, theRoom } from "./will_room.js";

/** the page nests its lists (a Field in the promises, in the meeting), and ui.js opens one level only */
const el = (tag, props = {}, ...kids) => make(tag, props, ...kids.flat(Infinity));

let v = null, busy = "", editing = "";
/** what is typed and not sent yet, by its box: a redraw keeps it */
const typed = new Map();
const say = (words, bad) => { $("w-said").textContent = bad ? "" : words; $("w-error").textContent = bad ? words : ""; };
const face = (x) => (x.sprite != null ? el("img", { class: "sprite small", src: `/sprite/${x.sprite}.png`, alt: "" }) : null);
const button = (name, on, props = {}) => el("button", { type: "button", onclick: on, disabled: !!busy, ...props }, name);
const box = (key, value, props, tag = "textarea") => {
  const e = el(tag, { id: `w-${key}`, ...props, oninput: (ev) => typed.set(key, ev.target.value) }); e.value = typed.get(key) ?? value; return e;
};

/** one thing done; the page is drawn from what the site then says */
async function act(body, words = "", path = "/api/will") {
  try { v = await api("POST", path, body); say(words); return true; } catch (e) { say(e.message, true); return false; }
}
async function doing(words, work) {
  if (busy) return;
  busy = words; say(words); draw();
  try { return await work(); } finally { busy = ""; draw(); }
}
/** the microphone beside a box: what it hears is written there to be corrected, and nothing is sent until its own button is pressed */
const mic = new Mic(() => draw());
manners.listening = () => mic.state !== "off"; manners.before = hush;   // THE ACCORD (E-168) is never heard by the microphone, nor over a daemon's voice
const micFor = (key) => {
  if (!v.hears) return null;
  const why = noMic(), here = mic.for === key, press = () => {
    if (mic.state === "on") return mic.stop();
    hush(); mic.start(key, (words, wrong) => { if (words) typed.set(key, [(typed.get(key) ?? $(`w-${key}`)?.value ?? "").trim(), words].filter(Boolean).join(" ")); say(wrong || "Read it over, and correct it if it needs it.", !!wrong); });
  };
  const b = button(here && mic.state === "on" ? "\u25CF LISTENING: PRESS TO STOP" : here && mic.state === "hearing" ? "WRITING IT DOWN\u2026" : "\uD83C\uDFA4 SPEAK", (ev) => { if (!ev.detail) press(); },
    { id: `w-mic-${key}`, class: here && mic.state === "on" ? "mic on" : "mic", title: why || "Hold it and speak, or press once to start and once to stop", disabled: !!busy || !!why || (mic.state !== "off" && !(here && mic.state === "on")) });
  b.addEventListener("pointerdown", (ev) => { if (ev.button === 0) press(); });
  return b;
};
for (const e of ["pointerup", "pointercancel"]) document.addEventListener(e, () => mic.letGo());
document.addEventListener("visibilitychange", () => { if (document.hidden) mic.drop(); }); addEventListener("pagehide", () => mic.drop());
/** a choice kept over a redraw */
const pick = (key, label, options, value) => { const e = el("select", { id: `w-${key}`, "aria-label": label, onchange: (ev) => typed.set(key, ev.target.value) }, options.map(([id, name]) => el("option", { value: id }, name))); e.value = typed.get(key) ?? value ?? options[0]?.[0] ?? ""; return e; };
const once = (words, body, after) => doing(words, async () => { if (await act(body, "Kept.")) after?.(); });
const asked = (what, field) => act({ id: v.held.id, what, field }, "", "/api/will/ask"), askRoom = (what, more) => act({ id: v.held.id, what, ...more }, " ", "/api/will/ask");
/** each Field in turn, stopping at the first that can't answer, with the reason on the page */
const each = (words, what, fields) => doing(words, async () => {
  for (const [i, f] of fields.entries()) { busy = `${words} ${i + 1} of ${fields.length}: ${f.name}`; say(busy); draw(); if (!(await asked(what, f.id))) return; }
  say("Every Field has answered.");
});

const tickets = (p) => !!p.tickets.length && el("ul", { class: "small" }, p.tickets.map((t) => el("li", {}, el("a", { href: `/dashboard#ticket=${t.id}` }, t.id), ` ${t.title}`, t.status && el("span", { class: "dim" }, ` \u00B7 ${t.status}`))));
/** THE ACCORD (E-168) of the meeting a doubt belongs to, as it stands now */
const meetingOf = (d) => [v.held, v.growing, ...v.past].find((m) => m?.doubts.some((x) => x.id === d.id));
const fieldName = (m, id) => m.fields.find((f) => f.id === id)?.name ?? "A Field";

function doubt(m, d, asks = true) {   // asks: its answer is given here
  const key = `settle-${d.id}`;
  return el("div", { class: "will-row" },
    el("div", { class: "will-head" }, face(d), el("b", {}, `${d.by}, for ${fieldName(m, d.field)}`), el("span", { class: `state ${d.settled ? "ok" : "bad"}` }, d.settled ? "SETTLED" : "OPEN")),
    el("p", {}, `\u201C${d.said}\u201D`), d.settled && el("p", { class: "dim" }, `${d.settled.by}, ${day(d.settled.at)}: ${d.settled.said}`),
    v.mine && asks && !d.settled && el("div", {}, box(key, "", { type: "text", maxlength: 300, placeholder: "What you say to it", "aria-label": `Your answer to ${d.by}` }, "input"),
      el("div", { class: "will-act" }, button("SETTLE IT", () => {
        prime(); const was = meetingOf(d)?.accord.notes;
        once("Keeping your answer\u2026", { do: "settle", doubt: d.id, said: typed.get(key) ?? "" }, () => { typed.delete(key); const now = meetingOf(d); if (now) play(home(was, now.accord.notes, now.accord.flowers), now.id); });   // it comes home
      }))));
}

function promise(m, f) {
  const p = m.pledges.find((x) => x.field === f.id), now = v.fields.find((x) => x.id === f.id), key = `promise-${f.id}`;
  const state = !p ? ["", "NOT ASKED YET"] : p.state === "none" ? ["", "NO PROMISE"] : p.state === "accepted" ? ["ok", "ACCEPTED"] : ["", "OFFERED"];
  const send = (said, ids) => once("Keeping the promise\u2026", { do: "pledge", id: m.id, on: m.will, field: f.id, said, tickets: ids }, () => { editing = ""; typed.delete(key); });
  const row = el("div", { class: "will-row" }, el("div", { class: "will-head" }, p && face(p), el("b", {}, f.name), p?.by && el("span", { class: "dim small" }, p.by), el("span", { class: `state ${state[0]}` }, state[1])));
  if (editing === f.id && now) {
    const has = new Set((p?.tickets ?? []).map((t) => t.id)), words = box(key, p?.said ?? "", { rows: 2, maxlength: 300, "aria-label": `${f.name}'s promise`, placeholder: "We will\u2026" });
    const list = el("div", { class: "will-could", role: "group", "aria-label": "The tickets that would carry it out, five at most" },
      now.could.length ? now.could.map((t) => el("label", {}, el("input", { type: "checkbox", value: t.id, checked: has.has(t.id) }), `${t.id} ${t.title}`)) : el("p", { class: "dim small" }, "It has no open tickets."));
    row.append(words, el("p", { class: "dim small" }, "The tickets that would carry it out, five at most:"), list,
      el("div", { class: "will-act" }, button("KEEP THIS PROMISE", () => send(words.value, [...list.querySelectorAll("input:checked")].map((i) => i.value)), { class: "go" }), button("BACK", () => { editing = ""; typed.delete(key); draw(); })));
    return row;
  }
  if (p?.said) row.append(el("p", {}, p.said), tickets(p) || el("p", { class: "dim small" }, "It names no tickets, so it won't move the seed."));
  if (v.mine) row.append(el("div", { class: "will-act" },
    p?.state === "offered" && button("ACCEPT", () => send(p.said, p.tickets.map((t) => t.id)), { class: "go" }),
    now?.speaks && button(p?.said ? "ASK FOR ANOTHER" : `ASK ${now.speaks}`, () => doing(`Asking ${now.speaks}\u2026`, () => asked("promise", f.id))),
    now && button(p?.said ? "CHANGE IT" : "WRITE IT", () => { editing = f.id; draw(); $(`w-${key}`)?.focus(); }),
    p?.state !== "none" && button("NO PROMISE", () => once("Keeping that\u2026", { do: "none", id: m.id, field: f.id }))));
  return row;
}

function held(m) {
  const will = box("will", m.will, { rows: 2, maxlength: v.most, "aria-label": "The will, in one sentence", placeholder: "This season we\u2026" });
  const speakers = v.fields.filter((f) => f.speaks && m.fields.some((x) => x.id === f.id)), left = speakers.filter((f) => !m.pledges.some((p) => p.field === f.id)), unasked = speakers.filter((f) => !m.asked[f.id]);
  const keep = (words) => once("Keeping the will\u2026", { do: "say", id: m.id, will: words }, () => typed.delete("will"));
  const waiting = m.fields.filter((f) => m.pledges.find((p) => p.field === f.id)?.state === "offered");
  const tools = { mine: v.mine, later: v.later, meeting: m, speakers, now: () => v.held, wrote: () => v.wrote, field: (id) => fieldName(m, id), busy: () => !!busy, say, step: (w) => { busy = w; say(w); draw(); }, draw, doing, once, act, asked: askRoom, button, box, mic: micFor, pick,
                  picked: (k) => typed.get(k), typed: (k) => typed.get(k) ?? "", clear: (k) => { typed.delete(k); draw(); } };
  return el("section", {}, el("h2", {}, "THE MEETING"),
    el("p", { class: "dim small" }, `Called by ${m.by}, ${day(m.called)}. Nothing is planted until the end, and it waits here if you leave.`),
    theRoom(tools),
    el("h3", {}, "2. THE WILL"),
    v.mine ? [will, el("div", { class: "will-act" }, button(m.will ? "CHANGE THE WILL" : "THIS IS OUR WILL", () => keep(will.value), { class: m.will ? "" : "go" }), micFor("will"),
      m.will && m.offers.length < Math.min(3, speakers.length) && button("HEAR OTHER WORDINGS", () => doing("Asking the daemons for other wordings\u2026", async () => { for (let i = m.offers.length; i < Math.min(3, speakers.length); i++) { if (!(await asked("words"))) return; draw(); } })))]
      : el("p", { class: "will-words" }, m.will ? `\u201C${m.will}\u201D` : "The CEO has not said it yet."),
    v.mine && !!m.pledges.length && el("p", { class: "dim small" }, "Other words send every promise back to be accepted again, and every Field is asked for doubts again."),
    m.offers.map((x) => el("div", { class: "will-row" }, el("div", { class: "will-head" }, face(x), el("span", {}, el("b", {}, x.by), `: \u201C${x.said}\u201D`), v.mine ? button("USE THESE WORDS", () => keep(x.said)) : el("span")))),
    !!m.will && [el("h3", {}, "3. THE PROMISES"), el("p", { class: "dim small" }, "A promise moves no ticket. REFINEMENT still decides what goes in a cycle."),
      v.mine && !!left.length && el("div", { class: "will-act" }, button(`ASK ${left.length === speakers.length ? "EVERY FIELD" : "THE REST"}`, () => each("Asking for promises,", "promise", left))),
      m.fields.map((f) => promise(m, f)),
      el("h3", {}, "4. DOES ANYTHING HERE NOT FIT?"),
      v.mine && !!waiting.length && el("p", { class: "dim small" }, "Decide the promises first. A Field that says there are no doubts is asked again if a promise changes after it."),
      v.mine && !!unasked.length && el("div", { class: "will-act" }, button(unasked.length === speakers.length ? "ASK EVERY FIELD" : "ASK THE REST", () => each("Asking for doubts,", "doubt", unasked))),
      el("ul", { class: "small" }, m.fields.map((f) => { const a = m.asked[f.id]; return el("li", {}, `${f.name}: `, el("span", { class: a && !a.doubt ? "" : "dim" }, !a ? "not asked" : a.doubt ? (m.doubts.some((d) => d.field === f.id && !d.settled) ? `${a.by} has a doubt` : `${a.by} had a doubt, and you settled it`) : `${a.by} said there are no doubts`)); })),
      m.doubts.map((d) => doubt(m, d)),
      accordRow(m.accord, m.id, false, draw),
      v.mine && [el("h3", {}, "5. PLANT IT"), !!waiting.length && el("p", { class: "dim small" }, `First accept or change the promise from ${waiting.map((f) => f.name).join(", ")}.`),
        el("div", { class: "will-act" }, button("PLANT THE SEED", async () => {
          prime();
          const no = m.fields.filter((f) => !m.asked[f.id]).map((f) => f.name), old = v.growing, up = m.room.hands.filter((h) => h.state === "up").map((h) => h.by);
          if (!(await sure("Plant this will?", [`\u201C${m.will}\u201D`, no.length ? `Not asked for doubts: ${no.join(", ")}.` : "", up.length ? `Hands still up: ${up.join(", ")}.` : "", old ? `\u201C${old.will}\u201D is harvested as far as it grew.` : "", "A planted will can't be changed."].filter(Boolean).join("\n"), "PLANT IT", { no: "NOT YET" }))) return;
          mic.drop();   // its button goes with the meeting, so it never listens on unseen
          await once("Planting\u2026", { do: "plant", id: m.id }, () => { scrollTo({ top: 0 }); if (v.growing) play(score(v.growing.accord.notes, v.growing.accord.flowers), v.growing.id); });
        }, { class: "go", disabled: !!busy || !!waiting.length }))]]);
}

const record = (m) => [m.pledges.filter((p) => p.state === "accepted").map((p) => el("div", { class: "will-row" }, el("div", { class: "will-head" }, face(p), el("b", {}, fieldName(m, p.field)), p.by && el("span", { class: "dim small" }, p.by)), el("p", {}, p.said), tickets(p))),
  m.doubts.map((d) => doubt(m, d, !m.harvested)),   // one harvested is answered under DOUBTS STILL OPEN FROM BEFORE
  accordRow(m.accord, m.id, true, draw),
  el("p", { class: "dim small" }, m.fields.map((f) => `${f.name}: ${!m.asked[f.id] ? (m.doubts.some((d) => d.field === f.id) ? "not asked since the promises changed" : "not asked for doubts") : m.asked[f.id].doubt ? "had a doubt" : "no doubts"}`).join(" \u00B7 ")),
  !!m.room.said.length && el("details", { id: `room-${m.id}` }, el("summary", { class: "small" }, "What was said in the room"), roomRecord(m)),
  m.guests.can && el("div", { class: "will-act" }, button(m.guests.read ? "MEMBERS ONLY" : "LET GUESTS READ THIS", () => once("\u2026", { do: "guests", id: m.id, read: !m.guests.read })), el("span", { class: "dim small" }, m.guests.read ? "Guests can read the will and its promises." : "They would read the will and its promises. Never the doubts, or what was said in the room."))];

function draw() {
  const at = document.activeElement, id = at?.id;
  if (v.guest) { $("w-page").replaceChildren(...guestPage(v, draw)); if (id) $(id)?.focus(); return; }   // first: a guest is sent no doubts to count
  const sel = [at?.selectionStart, at?.selectionEnd], open = new Set([...document.querySelectorAll("#w-page details[open]")].map((d) => d.id));
  const g = v.growing, older = v.past.flatMap((m) => m.doubts.filter((d) => !d.settled).map((d) => [m, d]));
  $("w-page").replaceChildren(...[
    v.broken && el("p", { class: "error" }, "The record of these meetings can't be read, so nothing can be added until it is mended."),
    g && el("section", { "data-accord": g.id, class: litNow(g.id) ? "lit" : "" }, el("h2", {}, v.held ? "THE LAST SEED" : "OUR WILL"), el("div", { class: "will-seed" }, seed(g.growth?.stage),
      el("div", {}, el("p", { class: "will-words" }, `\u201C${g.will}\u201D`), el("p", { class: "dim" }, grown(g)), el("p", { class: "dim small" }, `Planted ${day(g.planted)} by ${g.by}${g.growth?.stage ? `, ${STAGES[g.growth.stage]}` : ""}`))), record(g)),
    !!older.length && el("section", {}, el("h2", {}, "DOUBTS STILL OPEN FROM BEFORE"), older.map(([m, d]) => doubt(m, d))),
    v.held && held(v.held),
    !v.held && !v.broken && el("section", {}, el("h2", {}, g ? "THE NEXT ONE" : "NOTHING IS PLANTED YET"),
      el("p", { class: "dim" }, "Held once a Quarterly-Harvest, near its start, or whenever the CEO calls one."),
      v.mine && button("CALL THE MEETING", () => once("Calling it\u2026", { do: "call" }), { class: "go" })),
    !!v.past.length && el("section", { class: "will-year" }, el("div", { class: "will-head" }, el("h2", {}, "KEPT"), yearKey(() => year([v.growing, ...v.past].filter(Boolean)))), v.past.map((m) => el("details", { class: `will-row${litNow(m.id) ? " lit" : ""}`, "data-accord": m.id, id: `past-${m.id}` }, el("summary", { class: "will-seed" }, seed(m.growth.stage),
      el("div", {}, el("b", { class: "small" }, new Date(m.planted).toLocaleDateString(undefined, { month: "long", year: "numeric" })), el("p", { class: "will-words" }, `\u201C${m.will}\u201D`), el("p", { class: "dim small" }, grown(m)))), record(m)))),
  ].flat().filter(Boolean));
  for (const d of open) if ($(d)) $(d).open = true;
  const back = id && $(id); if (back) { back.focus(); if (sel[0] != null) back.setSelectionRange?.(...sel); }
}

const me = await api("GET", "/api/me").catch(() => null);
if (!me) say("The site didn't answer. Try again.", true);
else if (!me.account || me.limited) location.replace(me.account ? "/dashboard" : "/");
else if (me.account.level === "guest" && !me.guest?.includes("ceremonies")) location.replace("/home");
else {
  try { v = await api("GET", "/api/will"); draw(); } catch (e) { say(e.message, true); }
  // someone watching sees it move; nobody's typing is lost, and nothing is read over a question still being answered
  setInterval(async () => {
    if (!v || busy || editing || mic.state !== "off" || document.visibilityState !== "visible") return;
    const was = JSON.stringify(v), next = await api("GET", "/api/will").catch(() => null);
    if (next && !busy && !editing && mic.state === "off" && JSON.stringify(next) !== was) { v = next; draw(); }
  }, 10_000);
}
