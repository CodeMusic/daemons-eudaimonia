// THE ROOM (E-83, part 2): the slide in the middle, the raised hands at its corners, and what is said. will.js draws the rest of
// the page and lends this its tools. Every word DRAFT.
import { stop } from "./accord.js";
import { api, el as make } from "./ui.js";

const el = (tag, props = {}, ...kids) => make(tag, props, ...kids.flat(Infinity));
const face = (x, big) => (x.sprite != null ? el("img", { class: `sprite${big ? "" : " small"}`, src: `/sprite/${x.sprite}.png`, alt: "" }) : null);
let at = 0, sound = null, turn = 0;
export const hush = () => { turn++; sound?.pause(); sound = null; stop(); };   // THE ACCORD too (E-168): the microphone never hears it

/** words said aloud in their daemon's voice, made once and kept a while. Its words are on the page already */
async function aloud(t, body) {
  hush(); const mine = turn;
  try {
    let r = await api("POST", "/api/will/voice", { id: t.meeting.id, ...body });
    for (const until = Date.now() + 180_000; r.voice === "making" && mine === turn && Date.now() < until;) { await new Promise((ok) => setTimeout(ok, 1200)); r = { ...r, ...(await api("GET", `/api/speak/${r.id}`)) }; }
    if (mine !== turn) return;
    if (r.voice !== "ready") return t.say("Its voice can't be made just now. The words are here.");
    sound = new Audio(`/api/speak/${r.id}/voice`);
    await sound.play().catch(() => { if (mine === turn) t.say("Its voice is ready. Press again to hear it."); });
  } catch (e) { if (mine === turn) t.say(e.message, true); }
}

function slide(t, m) {
  const show = m.room.show; if (!show) return null;
  at = Math.min(at, show.slides.length - 1);
  const s = show.slides[at], move = (n) => { hush(); at += n; t.draw(); };
  const play = async () => {
    if (!s.said && !(await t.doing(`${show.by} is getting ready\u2026`, () => t.asked("slide", { slide: at })))) return;
    await aloud(t, { slide: at });
  };
  return el("div", { class: "will-slide" }, el("div", { class: "will-head" }, face(show), el("span", { class: "dim small" }, `${show.by} presents`), el("span", { class: "dim small" }, `${at + 1} of ${show.slides.length}`)),
    el("h4", {}, s.title), el("ul", {}, s.points.map((p) => el("li", {}, p))), s.said && el("p", { class: "will-caption" }, `\u201C${s.said}\u201D`),
    el("div", { class: "will-act" }, t.button("\u25C0", () => move(-1), { disabled: !at, "aria-label": "The slide before" }), (t.mine || s.said) && t.button("\u25B6 PLAY", play, { class: "go" }), t.button("\u25B6", () => move(1), { disabled: at === show.slides.length - 1, "aria-label": "The next slide" })));
}

const hear = (t, h) => async () => { if (await t.doing(`${h.by} is speaking\u2026`, () => t.act({ do: "hear", id: t.meeting.id, hand: h.id }, " "))) await aloud(t, { hand: h.id }); };
/** a raised hand at its corner: the daemon itself. Pressed, it is heard */
const corner = (t, h, k) => el("div", { class: `will-corner c${k}` }, h && el(t.mine && h.state === "up" ? "button" : "div", { ...(t.mine && h.state === "up" ? { type: "button", disabled: t.busy(), onclick: hear(t, h), "aria-label": `Hear ${h.by}'s hand` } : {}), class: `will-hand${h.state === "open" ? " open" : ""}` },
  face(h, true) ?? "\u270B", el("span", { class: "small" }, h.state === "up" ? "\u270B " : "", h.by)));

/** a hand that has been heard, and what was said back */
export const talk = (h) => el("div", {}, el("p", {}, `\u201C${h.said}\u201D`), h.rounds.map((r) => [el("p", { class: "dim" }, `The CEO: ${r.said}`), el("p", {}, `${h.by}: \u201C${r.answer}\u201D`)]));

function hand(t, h) {
  const key = `reply-${h.id}`, last = h.rounds.length === 1;
  return el("div", { class: "will-row" }, el("div", { class: "will-head" }, face(h), el("b", {}, `${h.by}, for ${t.field(h.field)}`), el("span", { class: "state" }, h.state === "open" ? "BEING HEARD" : "\u270B HAND UP")),
    h.state === "open" && [talk(h), t.mine && [t.box(key, "", { rows: 2, maxlength: 600, placeholder: last ? "Your last answer to it" : "What you say to it", "aria-label": `Your answer to ${h.by}` }),
      el("div", { class: "will-act" }, t.button("ANSWER", async () => { if (await t.doing(`${h.by} is thinking\u2026`, () => t.asked("answer", { hand: h.id, said: t.typed(key) }))) { t.clear(key); await aloud(t, { hand: h.id }); } }, { class: "go" }), t.mic(key), t.button("THANK YOU", () => { hush(); t.once("\u2026", { do: "down", id: t.meeting.id, hand: h.id }); }, { title: "Puts this hand down" }))]],
    t.mine && h.state === "up" && el("div", { class: "will-act" }, t.button("HEAR IT", hear(t, h), { class: "go" }),
      t.later && t.button("LATER", () => t.doing(`Asking ${h.by} to write to you\u2026`, async () => { const ok = await t.act({ do: "later", id: t.meeting.id, hand: h.id }, " "); if (ok) t.say(t.wrote() ? `${h.by} has written to you. It is in D-MAIL.` : `${h.by} has your letter, and will answer it in D-MAIL.`); return ok; }), { title: "Puts the hand down. It writes to you in D-MAIL instead" })));
}

/** each Field in turn, until four hands are up; a different one first each time */
const ask = (t, words) => t.doing(words, async () => {
  for (;;) {
    const r = t.now().room, last = r.said.at(-1), up = r.hands.filter((h) => h.state === "up" || h.state === "open"), n = r.said.length % Math.max(1, t.speakers.length);
    const next = up.length < 4 && [...t.speakers.slice(n), ...t.speakers.slice(0, n)].find((f) => !last.heard.includes(f.id) && !up.some((h) => h.field === f.id));
    if (!next) { t.say(up.length ? `${up.length} ${up.length === 1 ? "hand is" : "hands are"} up.` : "No hands went up."); return true; }
    t.step(`${next.speaks} is thinking\u2026`);
    if (!(await t.asked("hand", { field: next.id }))) return false;
  }
});

export function theRoom(t) {
  const m = t.meeting, r = m.room, up = r.hands.filter((h) => h.state === "up" || h.state === "open"), last = r.said.at(-1);
  const left = last ? t.speakers.filter((f) => !last.heard.includes(f.id) && !up.some((h) => h.field === f.id)) : [], past = r.hands.filter((h) => h.state === "down" || h.state === "later");
  return [el("h3", {}, "1. THE SLIDES AND THE ROOM"),
    t.mine && el("div", { class: "will-act" }, t.pick("presenter", "Who presents", t.speakers.map((f) => [f.lane, `${f.speaks}, for ${f.name}`]), r.show?.lane), t.button(r.show ? "MAKE THE SLIDES AGAIN" : "MAKE THE SLIDES", () => { hush(); at = 0; t.once("Making the slides\u2026", { do: "slides", id: m.id, lane: t.picked("presenter") || r.show?.lane || t.speakers[0]?.lane }); }, { class: r.show ? "" : "go", ...(t.speakers.length ? {} : { disabled: true }) })),
    (r.show || !!up.length) && el("div", { class: "will-stage" }, [0, 1, 2, 3].map((k) => corner(t, up[k], k)), slide(t, m) ?? el("div", { class: "will-slide dim" }, "No slides yet.")),
    t.mine && [t.box("tell", "", { rows: 2, maxlength: 600, "aria-label": "Say something to the room", placeholder: "Say something to the room" }),
      el("div", { class: "will-act" }, t.button("SAY IT", async () => { if (await t.doing("Telling everyone\u2026", () => t.act({ do: "tell", id: m.id, said: t.typed("tell") }, " "))) { t.clear("tell"); await ask(t, "Listening for hands\u2026"); } }, { class: "go" }), t.mic("tell"),
        !!left.length && up.length < 4 && t.button("ASK WHO IS LEFT", () => ask(t, "Listening for hands\u2026"), { title: left.map((f) => f.name).join(", ") }))],
    last && el("p", { class: "dim" }, `The CEO said: \u201C${last.text}\u201D`), up.map((h) => hand(t, h)),
    !!past.length && el("details", { id: "w-heard" }, el("summary", { class: "small" }, `Hands heard, or put off: ${past.length}`), record(m))];
}
/** what was said in the room, as it is kept; members only */
export const record = (m) => m.room.said.map((s, k) => el("div", { class: "will-row" }, el("p", { class: "dim" }, `The CEO: \u201C${s.text}\u201D`), m.room.hands.filter((h) => h.to === k).map((h) => el("div", {}, el("b", { class: "small" }, h.by),
  h.state === "later" ? el("p", { class: "dim small" }, "It was asked to write instead.") : h.state === "up" ? el("p", { class: "dim small" }, "Its hand was not heard.") : talk(h)))));
