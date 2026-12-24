// E-96 to E-98 (CEREMONIES, docs/superpowers/specs/2026-12-13-ceremonies-design.md section 7): the 1:1s. The list is grouped
// like the org chart (REQUESTED, CEO, NAVIGATORS, CONDUCTORS), one group open at a time; the call is a video call drawn from
// one timeline: the other daemon fills the frame, the one whose seat you are in sits small at the bottom right, and a
// click on the small box swaps them. The speaker bobs with a mouth over its sprite and faces in bubbles; subtitles run
// beneath. With you as the manager, only its opener was made ahead: the rest is live. An admin's alone, but for one opened to guests (E-166). Every word DRAFT.
import { api, el } from "./ui.js";
import { dayColours, dayTile } from "./syncup.js";

const GROUPS = ["REQUESTED", "CEO", "NAVIGATORS", "CONDUCTORS"];
const FACES = { glad: "😊", proud: "😌", worried: "😟", thinking: "🤔", neutral: "" };
const name = (w) => (w.lane === "navigator" ? "YOU" : (w.name ?? w.lane).toUpperCase());
const sprite = (w, size) => (w.picture || w.sprite != null ? el("img", { class: "sprite", src: w.picture ?? `/sprite/${w.sprite}.png`, width: size, height: size, alt: "" })
  : el("span", { class: "sprite nobody", "aria-hidden": "true" }, w.lane === "navigator" ? "YOU" : "?"));

let openGroup = null;
/** the list, drawn into `box`; `open(row)` opens one; `request` asks for one */
export async function list(box, v, open, seen) {
  const cs = await dayColours();
  const by = Object.fromEntries(GROUPS.map((g) => [g, v.rows.filter((r) => r.group === g)]));
  if (!openGroup || (v.locked !== undefined && !by[openGroup].length)) openGroup = GROUPS.find((g) => by[g].length) ?? "CONDUCTORS";
  const who = (lane) => (lane === "navigator" ? "you (the Navigator)" : `the ${lane} channel`);
  const req = el("form", { class: "ask-hand" },
    el("label", {}, "REQUEST a 1:1 for ", el("input", { name: "report", placeholder: "a channel, e.g. game", size: "10", required: true })),
    el("label", {}, " with ", el("input", { name: "manager", placeholder: "its manager (blank: as the lines say)", size: "18" })),
    el("button", { class: "chip" }, "REQUEST"), el("small", { class: "dim", role: "status" }));
  req.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = new FormData(req), note = req.querySelector("small");
    try {
      await api("POST", "/api/oneone/request", { report: String(f.get("report")).trim(), ...(String(f.get("manager")).trim() ? { manager: String(f.get("manager")).trim() } : {}) });
      note.textContent = "Asked for: it is being made, and appears under REQUESTED in a few minutes.";
    } catch (e) { note.textContent = e.message; }
  });
  const guest = v.locked !== undefined;   // E-166: a guest asks for none, and isn't told which groups have some
  box.replaceChildren(guest ? "" : req, ...GROUPS.filter((g) => !guest || by[g].length).map((g) => {
    const rows = by[g], shown = g === openGroup;
    return el("section", { class: "fold" },
      el("button", { class: "fold-head", "aria-expanded": String(shown), onclick: () => { openGroup = shown ? null : g; list(box, v, open, seen); } },
        `${shown ? "▾" : "▸"} ${g} (${rows.length})`),
      shown && (rows.length ? el("table", { class: "ceremony-list" },
        el("thead", {}, el("tr", {}, el("th", { "aria-label": "New" }, ""), el("th", {}, "WHO"), el("th", {}, "ABOUT"), el("th", {}, "CYCLE"), el("th", {}, "WEEK"), el("th", {}, "DAY"))),
        el("tbody", {}, rows.map((r) => el("tr", {},
          el("td", {}, r.fresh ? el("span", { class: "new-bubble" }, "NEW") : ""),
          el("td", {}, el("a", { href: r.href, title: `${who(r.manager)} <- ${who(r.report)}`, onclick: (ev) => { ev.preventDefault(); open(r); } },
            el("b", {}, r.manager === "navigator" ? "YOU" : r.manager.toUpperCase()), " ← ", r.report.toUpperCase())),
          el("td", {}, el("small", {}, r.covers || "")),
          el("td", {}, r.long, el("small", { class: "dim" }, r.heading)), el("td", {}, `WEEK ${r.week}`), el("td", {}, dayTile(r.day, cs))))))
        : el("p", { class: "dim small" }, g === "CEO" ? "None while you are both the Navigator and the CEO." : "None yet.")));
  }));
}

/** the call, drawn into `box`; `kind` "oneone", or "parallax" (E-100), which this draws the same way. Returns a function
 *  that stops it. */
export function call(box, one, ids, back, kind = "oneone") {
  const px = kind === "parallax";
  const me = px ? one.who.b : one.who.manager, them = px ? one.who.a : one.who.report;   // your seat is the manager's, or b's
  const lines = one.lines.map((l) => ({ ...l })), live = one.live;
  for (const t of one.now?.talk ?? []) lines.push({ speaker: "navigator", text: t.said }, { speaker: them.lane, text: t.answer, face: "neutral" });
  let big = them, small = me, at = -1, timer = null, sound = null, playing = false;
  const frame = el("div", { class: "call-frame" }), corner = el("button", { class: "call-corner", title: "Swap" });
  const sub = el("p", { class: "subtitle", "aria-live": "polite" }, "Press PLAY.");
  const words = el("ol", { class: "call-words small" });
  const play = el("button", { class: "chip" }, "PLAY");
  const whoOf = (lane) => (lane === me.lane ? me : them);
  function draw(speaking = null, face = "") {
    const seat = (w, cls, size) => el("div", { class: `call-seat ${cls}${speaking === w.lane ? " speaking" : ""}` }, sprite(w, size),
      speaking === w.lane ? el("span", { class: "mouth", "aria-hidden": "true" }) : "", speaking === w.lane && FACES[face] ? el("span", { class: "face-bubble" }, FACES[face]) : "",
      el("b", {}, name(w)));
    frame.replaceChildren(seat(big, "big", 160));
    corner.replaceChildren(seat(small, "small", 56));
  }
  corner.addEventListener("click", () => { [big, small] = [small, big]; draw(lines[at]?.speaker, lines[at]?.face); });
  function show(k) {
    const l = lines[k];
    sub.replaceChildren(el("b", {}, `${name(whoOf(l.speaker))}: `), l.text);
    draw(l.speaker, l.face);
    [...words.children].forEach((li, i) => li.classList.toggle("now", i === k));
  }
  function stop() { clearTimeout(timer); timer = null; if (sound) sound.pause(); }
  function step() {
    at++;
    if (at >= lines.length) { playing = false; play.textContent = "PLAY AGAIN"; draw(); at = -1; if (live && !one.now?.ended) say.hidden = false; return; }
    show(at);
    timer = setTimeout(step, Math.max(1800, lines[at].text.split(/\s+/).length * 330));
  }
  play.addEventListener("click", () => {
    if (playing) { playing = false; stop(); play.textContent = "PLAY"; return; }
    playing = true; play.textContent = "PAUSE";
    if (one.audio && at < 0 && lines.every((l) => l.start != null)) {   // the recording, the words following its timeline
      sound = new Audio(`/api/${kind}/${encodeURIComponent(ids.cycle)}/${encodeURIComponent(one.audio)}`);
      sound.addEventListener("timeupdate", () => { const k = lines.findIndex((l) => sound.currentTime >= l.start && sound.currentTime < l.end); if (k >= 0 && k !== at) show((at = k)); });
      sound.addEventListener("ended", () => { playing = false; play.textContent = "PLAY AGAIN"; draw(); at = -1; });
      sound.play().catch(() => { sound = null; step(); });
    } else step();
  });
  // E-97: your turn, live
  const say = el("form", { class: "ask-hand", hidden: !(live && !one.now?.ended && !lines.length) });
  const box_ = el("input", { type: "text", maxlength: "600", placeholder: `Say something to ${name(them)}`, "aria-label": "What you say" });
  const notes = el("input", { type: "text", maxlength: "900", "aria-label": "Notes",
                              placeholder: px ? "What you carry home" : "Notes and commitments, for the company log" });
  const spark = el("input", { type: "checkbox", "aria-label": "It sparked an idea" });
  const said = el("small", { class: "dim", role: "status" });
  say.append(box_, el("button", { class: "chip" }, "SAY"), el("span", { class: "grow" }), notes, px ? el("label", { class: "small" }, spark, " IT SPARKED") : "",
    el("button", { class: "chip", type: "button", onclick: async () => {
      try {
        const r = await api("POST", `/api/${kind}/end`, { ...ids, notes: notes.value, ...(px ? { sparked: spark.checked } : {}) });
        said.textContent = r.noted ? "Ended. Its notes are in the company log." : r.offered ? "Ended. Your idea waits in WAITING ON YOU." : "Ended.";
        say.hidden = true;
      } catch (e) { said.textContent = e.message; } } }, "END CALL"), said);
  say.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const t = box_.value.trim();
    if (!t) return;
    box_.value = ""; box_.disabled = true;
    lines.push({ speaker: me.lane, text: t }); words.append(el("li", {}, el("b", {}, "YOU: "), t)); show(lines.length - 1);
    try {
      const r = await api("POST", `/api/${kind}/say`, { ...ids, said: t, voice: true });
      lines.push({ speaker: them.lane, text: r.text, face: "neutral" });
      words.append(el("li", {}, el("b", {}, `${name(them)}: `), r.text)); show(lines.length - 1);
      voice(r);
    } catch (e) { said.textContent = e.message; }
    box_.disabled = false; box_.focus();
  });
  async function voice(r) {
    let state = r.voice;
    for (const until = Date.now() + 180_000; state === "making" && Date.now() < until;) {
      await new Promise((ok) => setTimeout(ok, 1200));
      try { state = (await api("GET", `/api/speak/${r.id}`)).voice; } catch { return; }
    }
    if (state === "ready") new Audio(`/api/speak/${r.id}/voice`).play().catch(() => {});
  }
  dayColours().then((cs) => {
    words.replaceChildren(...lines.map((l) => el("li", {}, el("b", {}, `${name(whoOf(l.speaker))}: `), l.text)));
    box.replaceChildren(
      el("div", { class: "syncup-head" }, el("button", { class: "link", onclick: () => { stop(); back(); } }, px ? "← ALL PARALLAXES" : "← ALL 1:1s"),
        el("span", {}, `${one.long} · WEEK ${one.week} · `), dayTile(one.day, cs), el("small", { class: "dim" }, ` ${one.date}`)),
      el("div", { class: "call" }, frame, corner), sub, el("div", { class: "actions" }, play), say,
      one.about ? el("p", { class: "small" }, el("b", {}, "ABOUT "), one.about) : "",
      one.commitments?.length ? el("p", { class: "small" }, el("b", {}, "COMMITMENTS "), one.commitments.join("; ")) : "",
      px && one.questions?.length ? el("details", { class: "small" }, el("summary", {}, "THE THREE QUESTIONS"), el("ol", {}, one.questions.map((q) => el("li", {}, q)))) : "",
      px && one.carry?.length ? el("div", { class: "small" }, el("b", {}, "CARRIED HOME"), one.sparked ? el("span", { class: "new-bubble" }, "SPARKED") : "",
        el("ul", {}, one.carry.map((c) => el("li", {}, el("b", {}, `${name(whoOf(c.who))}: `), c.text)))) : "",
      el("h4", {}, "THE WORDS"), words);
    draw();
  });
  return stop;
}
