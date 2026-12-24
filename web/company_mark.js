// ITS LOGO (E-162), on THE FARM: ours, or one the Tiiny draws from words. What is here happens at once, so it is no part
// of the page's SAVE. The one in use stands beside the farm's name, and quietly on the company's pages. DRAFT
import { sure } from "./ask.js";
import { sprout } from "./farm_mark.js";
import { api, el } from "./ui.js";

const EVERY = 1500, OURS = "sprout";
let v = null, open = "", words = "", drawing = false, said = "";

/** ours is drawn here, so that it changes as a colour is tried; a drawn one is a picture on its pale tile */
function picture(id) {
  if (id !== OURS) return el("img", { src: `/farm-mark?id=${id}`, alt: "", loading: "lazy" });
  const s = el("span", { "aria-hidden": "true" }); s.innerHTML = sprout({ accent: "var(--accent)", ok: "var(--ok)" }); return s;
}
const tile = (id) => (id === OURS ? "" : " cs-drawn"), named = (m) => (m.id === OURS ? "A seed that is also a note" : m.words);

export function logo(c) {
  const box = el("section", { class: "cs-character cs-logo" });
  for (const e of ["input", "change"]) box.addEventListener(e, (ev) => ev.stopPropagation());   // not the form's to save
  const read = async () => { v = await api("GET", "/api/farm-marks"); if (!v.marks.some((m) => m.id === open)) open = v.now || OURS; };
  const act = async (does) => { said = ""; try { await does(); } catch (e) { said = e.message; } draw(); };
  const use = (mark) => act(async () => { await api("POST", "/api/company", { farm: { mark } }); await read(); c.v.farm.mark = mark; c.head(); });

  async function ask() {
    if (drawing) return;
    drawing = true; said = ""; draw();
    try {
      const { job } = await api("POST", "/api/farm-marks", { do: "draw", words });
      for (;;) {
        await new Promise((r) => setTimeout(r, EVERY));
        const j = await api("GET", `/api/farm-marks/job/${job}`);
        if (j.state === "failed") throw new Error(j.error);
        if (j.state === "done") { await read(); open = j.result.id; break; }
      }
    } catch (e) { said = e.message; }
    drawing = false; draw();
  }
  function draw() {
    if (!v) return;
    const one = v.marks.find((m) => m.id === open) ?? v.marks[0], inUse = one.id === v.now;
    const text = el("textarea", { rows: 2, maxlength: 400, placeholder: "An apple tree with a round crown", oninput: (e) => { words = e.target.value; } });
    text.value = words;
    box.replaceChildren(...[el("h3", {}, "ITS LOGO"),
      el("p", { class: "cs-dim" }, v.now ? "It stands beside the farm's name, and faintly on the company's pages. Anyone can see it, signed in or not." : "The farm has none in use, so its pages are as they were."),
      el("div", { class: "cs-portrait" }, el("div", { class: `cs-full${tile(one.id)}` }, picture(one.id)),
        el("div", {}, el("p", {}, el("b", {}, one.id === OURS ? named(one) : "Drawn from your words")), one.words && el("p", { class: "cs-dim" }, one.words),
          el("div", { class: "cs-line" }, el("button", { type: "button", class: inUse ? "" : "main", disabled: inUse, onclick: () => use(one.id) }, inUse ? "IN USE" : "USE THIS ONE"),
            v.now && el("button", { type: "button", onclick: () => use("") }, "NO LOGO"),
            one.id !== OURS && el("button", { type: "button", class: "bad", disabled: inUse || one.stays, title: one.stays ? "A ShowCase was made with it, so it stays" : inUse ? "Choose another first" : "", onclick: async () => {
              if (await sure("DISCARD THIS LOGO?", "Its pictures are deleted for good.", "DISCARD IT")) await act(async () => { v = await api("POST", "/api/farm-marks", { do: "discard", id: one.id }); });
            } }, "DISCARD")))),
      el("div", { class: "cs-page", "aria-hidden": "true" }, "On a page", el("i"), el("i"), el("i"), el("img", { src: `/farm-mark-quiet?id=${one.id}`, alt: "" })),
      el("div", { class: "cs-gallery", role: "group", "aria-label": "The farm's logos" }, v.marks.map((m) => el("button", { type: "button", class: `cs-tile${tile(m.id)}`, "aria-pressed": String(m.id === one.id), "aria-label": named(m), title: named(m), onclick: () => { open = m.id; if (m.words) words = m.words; draw(); } }, picture(m.id)))),
      v.draws ? el("label", {}, "Describe another", text) : el("p", { class: "cs-dim" }, "The Tiiny cannot be reached from here, so there is only the first one."),
      v.draws && el("div", { class: "cs-line" }, el("button", { type: "button", disabled: drawing, onclick: ask }, drawing ? "DRAWING…" : "DRAW ONE"),
        el("span", { class: "cs-dim", role: "status" }, drawing ? "The Tiiny is drawing. It takes about twenty seconds." : "Every one is kept above. None is used until you say so.")),
      el("p", { class: "cs-error", role: "alert" }, said)].filter(Boolean));
  }
  if (v) draw();
  void read().then(draw, (e) => { box.replaceChildren(el("h3", {}, "ITS LOGO"), el("p", { class: "cs-dim" }, e.message)); });
  return box;
}
