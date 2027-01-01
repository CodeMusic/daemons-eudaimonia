// E-27: a demo's feedback, for a signed-in admin: a checkbox on each feature that opens a box to write in, and SUBMIT at the
// bottom. E-28, for anyone: ASK ABOUT THIS FEATURE, a talk with a daemon who worked on it. Served beside a demo page by src/frm.ts; signed out, the page stays as it is. Every word DRAFT.
import { api, el } from "./ui.js";
import "./spot.js";

const cycle = /\/(R\d+(?:C\d+[FH]|L))(?:%20| )/.exec(location.pathname)?.[1];
const me = cycle ? await api("GET", "/api/me").catch(() => null) : null;

// ---- ASK ABOUT THIS FEATURE (E-28) ----------------------------------------------------------------------------------
// The talk is kept in the page only. One voice at a time: a bubble played, a new reply or the demo's own sound hushes
// whatever was speaking.
const CSS = `.ask{font:inherit;margin-top:1rem;padding:.5rem 1.1rem;color:var(--mark);background:none;border:1px solid var(--mark);border-radius:6px;cursor:pointer}
dialog.asking{width:min(34rem,94vw);height:min(44rem,88vh);padding:0;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:12px}
dialog.asking[open]{display:flex;flex-direction:column}dialog.asking::backdrop{background:#0008}
.asking header{display:flex;gap:.9rem;align-items:center;padding:1rem;border-bottom:1px solid var(--line)}.asking header>div{flex:1}
.asking h2{font-size:1.1rem}.asking header p{margin:.2rem 0 0;font-size:.85rem;color:var(--dim);max-height:4.2em;overflow:auto}
.asking button{font:inherit;color:inherit;background:none;border:1px solid var(--line);border-radius:6px;padding:.4rem .8rem;cursor:pointer}
.asking ol{flex:1;overflow-y:auto;list-style:none;margin:0;padding:1rem;display:flex;flex-direction:column;gap:.8rem}
.asking li{display:flex;gap:.5rem;align-items:end;max-width:88%}.asking li img{width:36px;height:36px;image-rendering:pixelated;object-fit:contain;flex:none}
.asking li.you{align-self:end;flex-direction:row-reverse}.asking .bubble{padding:.55rem .9rem;border-radius:18px;background:var(--line);overflow-wrap:anywhere;white-space:pre-line}
.asking li.you .bubble{background:var(--mark);color:var(--card)}.asking li button{font-size:.75rem;padding:.2rem .6rem;flex:none}
.asking form{padding:.8rem 1rem 1rem;border-top:1px solid var(--line)}.asking .row{display:flex;gap:.6rem}
.asking textarea{flex:1;font:inherit;font-size:16px;padding:.5rem;color:inherit;background:var(--paper);border:1px solid var(--line);border-radius:8px;resize:none}
.asking .mute{display:flex;gap:.6rem;align-items:center;margin-top:.6rem;font-size:.85rem;color:var(--dim)}`;

const player = new Audio();
let speaking = null;   // the bubble's button whose voice plays
function hush() {
  const b = speaking;
  speaking = null;
  player.onended = player.onerror = null;
  player.pause();
  if (b) b.textContent = "PLAY";
  for (const i of document.querySelectorAll(".asking .speaking")) i.classList.remove("speaking");
}
for (const a of document.querySelectorAll("audio")) a.addEventListener("play", hush);
function play(id, button, face) {
  hush();
  for (const a of document.querySelectorAll("audio")) a.pause();
  speaking = button;
  button.textContent = "HUSH";
  face.classList.add("speaking");
  player.onended = hush;
  player.onerror = () => { hush(); button.remove(); };   // a voice is kept for half an hour
  player.muted = false;
  player.src = `/api/speak/${id}/voice`;
  player.play().catch(() => { if (speaking === button) hush(); });
}

function askAbout(f) {
  const name = f.querySelector("h2").textContent, lead = f.querySelector(".sprite");
  const face = lead ? el("img", { class: "sprite", src: lead.src, alt: lead.alt }) : el("span", {});
  const log = el("ol", { "aria-live": "polite" }), box = el("textarea", { rows: 2, maxlength: 600, required: true, "aria-label": `Ask about ${name}` });
  const send = el("button", {}, "ASK"), mute = el("button", { type: "button" }), note = el("span", {});
  let loud = true, talk = [], turn = 0, primed = false;
  const paint = () => {
    mute.textContent = loud ? "\u{1F50A}" : "\u{1F507}";
    mute.setAttribute("aria-label", loud ? "Mute the daemon" : "Let the daemon speak");
    note.textContent = loud ? "The daemon will speak its reply." : "Muted: its reply in words only.";
    for (const b of log.querySelectorAll("li button")) b.hidden = !loud;
  };
  mute.addEventListener("click", () => { loud = !loud; if (!loud) hush(); paint(); });
  const bubble = (who, src, text) => {
    const pic = el("img", { class: "sprite", src, alt: who === "you" ? "You" : who });
    const words = el("div", { class: "bubble" }, text), li = el("li", { class: who === "you" ? "you" : "" }, pic, words);
    log.append(li);
    log.scrollTop = log.scrollHeight;
    return { li, pic, words };
  };
  const form = el("form", {}, el("div", { class: "row" }, box, send), el("div", { class: "mute" }, mute, note));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const question = box.value.trim();
    if (!question || send.disabled) return;
    const mine = ++turn;
    if (loud && !speaking && !primed) { primed = true; player.muted = true; player.src = "/silence.wav"; player.play().catch(() => {}); }   // while the click counts
    bubble("you", "/art/player/instinct.png", question);
    box.value = "";
    send.disabled = true;
    const b = bubble(lead?.alt ?? "", face.src ?? "", "...");
    try {
      const r = await api("POST", "/api/frm/ask", { cycle, feature: f.id, question, history: talk.slice(-6), voice: loud });
      const src = `/sprite/${r.sprite}.png`;
      b.pic.src = src; b.pic.alt = r.daemon; b.words.textContent = r.text;
      if (face.tagName === "IMG") { face.src = src; face.alt = r.daemon; }
      talk.push({ said: question, answer: r.text });
      hush();
      void speak(r, b, () => mine === turn);
    } catch (x) { b.words.textContent = x.message; }
    send.disabled = false;
    log.scrollTop = log.scrollHeight;
    if (d.open) box.focus();
  });
  box.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  async function speak(r, b, latest) {
    let state = r.voice;
    for (const until = Date.now() + 180_000; state === "making" && Date.now() < until;) {
      await new Promise((ok) => setTimeout(ok, 1200));
      try { state = (await api("GET", `/api/speak/${r.id}`)).voice; } catch { return; }
    }
    if (state !== "ready") return;
    const button = el("button", { type: "button" }, "PLAY");
    button.addEventListener("click", () => (speaking === button ? hush() : start()));
    const start = () => { play(r.id, button, b.pic); face.classList.add("speaking"); };
    b.li.append(button);
    button.hidden = !loud;
    if (loud && latest() && d.open) start();
  }
  const d = el("dialog", { class: "asking", "aria-label": `Ask about ${name}` },
    el("header", {}, face, el("div", {}, el("h2", {}, name), el("p", {}, f.querySelector(".desc")?.textContent ?? "")),
      el("button", { type: "button", "aria-label": "Close", onclick: () => d.close() }, "\u2715")), log, form);
  d.addEventListener("close", hush);
  document.body.append(d);
  paint();
  return () => { for (const a of document.querySelectorAll("audio")) a.pause(); d.showModal(); box.focus(); };
}

if (cycle) {
  document.head.append(el("style", {}, CSS));
  for (const f of document.querySelectorAll(".feature")) {
    let open = null;
    f.append(el("button", { class: "ask", type: "button", onclick: () => (open ??= askAbout(f))() }, "Ask about this feature"));
  }
}

// ---- feedback (E-27) -------------------------------------------------------------------------------------------------
if (me?.account?.admin && !me.limited) {
  const rows = [...document.querySelectorAll(".feature")].map((f) => {
    const text = el("textarea", { rows: 4, maxlength: 2000, "aria-label": "Your feedback" });
    const way = el("select", { "aria-label": "What becomes of it" },
      el("option", { value: "change" }, "A change: open a ticket"), el("option", { value: "note" }, "Praise or a thought: a note on its ticket"));
    const box = el("div", { hidden: true }, text, way), tick = el("input", { type: "checkbox" }), said = el("p", { class: "meta", role: "status" });
    tick.addEventListener("change", () => { box.hidden = !tick.checked; if (tick.checked) text.focus(); });
    f.append(el("div", { class: "feedback" }, el("label", {}, tick, " Give feedback"), box, said));
    return { feature: f.id, tick, box, text, way, said };
  });
  const said = el("p", { class: "meta", role: "status" }), go = el("button", { type: "button" }, "SUBMIT");
  go.addEventListener("click", async () => {
    const full = rows.filter((r) => r.tick.checked && r.text.value.trim());
    if (!full.length) { said.textContent = "Nothing to submit yet: tick a feature and write something."; return; }
    go.disabled = true;
    said.textContent = "Writing it down...";
    try {
      const done = [];
      for (const r of full) {   // one at a time, each known by its words: sent again, it is not written twice
        const words = `${r.way.value} ${r.text.value}`;
        if (r.sent?.words !== words) r.sent = { words, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}` };
        const [d] = (await api("POST", "/api/frm/feedback", { cycle, items: [{ id: r.sent.id, feature: r.feature, wants: r.way.value, text: r.text.value }] })).said;
        done.push(d);
        r.said.textContent = d.ok ? (d.ticket ? `${d.ticket} is open.` : "It is on its ticket.") : d.error;
        if (d.ok) { r.sent = null; r.text.value = ""; r.tick.checked = false; r.box.hidden = true; }   // what failed stays, to send again
      }
      said.textContent = done.every((d) => d.ok) ? "Thank you. It is all written down." : "Some of it could not be written: it is still here.";
    } catch (e) { said.textContent = e.message; }
    go.disabled = false;
  });
  const css = el("style", {}, ".feedback{margin-top:1rem;padding-top:.8rem;border-top:1px solid var(--line)}.feedback label{cursor:pointer}"
    + ".feedback textarea,.feedback select{display:block;width:100%;margin-top:.6rem;padding:.5rem;font:inherit;color:inherit;background:var(--paper);border:1px solid var(--line);border-radius:6px}"
    + ".submit{margin-top:2rem}.submit button{font:inherit;padding:.6rem 1.4rem;color:var(--card);background:var(--mark);border:0;border-radius:6px;cursor:pointer}.submit button:disabled{opacity:.5}");
  document.head.append(css);
  document.querySelector("main").append(el("div", { class: "submit" }, go, said));
}
