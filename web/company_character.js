// YOUR CHARACTER (E-145), on THE FARM: describe one and the Tiiny draws it; a view of any of them may be your face. What
// is here happens at once, so it is no part of the page's SAVE. Or upload a picture (E-36): this browser makes it small and
// square, and the site makes it a sprite at the daemons' size, keeping only that. DRAFT
import { sure } from "./ask.js";
import { api, el } from "./ui.js";

const EVERY = 1500, pic = (p) => `/face/${p}.png`;
let v = null, open = null, view = 0, words = "", drawing = false, said = "";

export function character() {
  const box = el("section", { class: "cs-character" });
  for (const e of ["input", "change"]) box.addEventListener(e, (ev) => ev.stopPropagation());   // not the form's to save
  const show = (r) => { v = r; if (!here()) { open = (v.now && [...v.mine, ...v.stock].find((c) => has(c, v.now))) || v.mine[0] || v.stock[0] || null; view = Math.max(0, open?.pictures?.indexOf(v.now) ?? 0); } draw(); };
  const act = async (b) => { try { said = ""; const r = await api("POST", "/api/characters", b); show(r); if (r.account) document.dispatchEvent(new CustomEvent("me")); return r; } catch (e) { said = e.message; draw(); } };
  const has = (c, p) => (c.pictures ? c.pictures.includes(p) : c.picture === p), key = (c) => c.id ?? c.picture;
  const here = () => open && [...v.mine, ...v.stock].some((c) => key(c) === key(open));
  const now = () => (open?.pictures ? open.pictures[view] ?? open.pictures[0] : open?.picture);
  const pick = (c, n = 0) => { open = c; view = n; if (c.words) words = c.words; draw(); };

  async function ask() {
    if (drawing) return;
    drawing = true; said = ""; draw();
    try {
      const { job } = await api("POST", "/api/characters", { do: "draw", words });
      for (;;) {
        await new Promise((r) => setTimeout(r, EVERY));
        const j = await api("GET", `/api/characters/job/${job}`);
        if (j.state === "failed") throw new Error(j.error);
        if (j.state === "done") { open = j.result; view = j.result.pictures.length > 1 ? 1 : 0; break; }
      }
      v = await api("GET", "/api/characters");
    } catch (e) { said = e.message; }
    drawing = false; draw();
  }
  /** E-36: any picture the browser can show, its middle square sent as a small PNG */
  async function upload(file) {
    if (!file) return;
    said = ""; drawing = true; draw();
    try {
      const img = await createImageBitmap(file), s = Math.min(img.width, img.height), c = document.createElement("canvas");
      c.width = c.height = Math.min(128, s);
      c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, c.width, c.height);
      img.close?.();
      const r = await act({ do: "upload", png: c.toDataURL("image/png") });
      if (r?.made) { open = r.made; view = 0; }
    } catch (e) { said = e.message || "That picture could not be read."; }
    drawing = false; draw();
  }
  function draw() {
    if (!v) return;
    const text = el("textarea", { rows: 3, maxlength: 400, placeholder: "A grey monkey farmer in a wide straw hat and a long coat", oninput: (e) => { words = e.target.value; } });
    text.value = words;
    const tile = (c) => el("button", { type: "button", class: "cs-tile", "aria-pressed": String(!!open && key(c) === key(open)), title: c.name ?? c.words, "aria-label": c.name ?? c.words, onclick: () => pick(c) },
      el("img", { src: pic(c.pictures ? c.pictures[1] ?? c.pictures[0] : c.picture), alt: "", loading: "lazy" }));
    const worn = now() === v.now;
    box.replaceChildren(el("h3", {}, "YOUR CHARACTER"),
      v.draws ? el("label", {}, "Describe it", text) : el("p", { class: "cs-dim" }, "The Tiiny cannot be reached from here, so there are only the stock ones."),
      v.draws && el("div", { class: "cs-line" }, el("button", { type: "button", class: "main", disabled: drawing, onclick: ask }, drawing ? "DRAWING…" : "DRAW IT"),
        el("span", { class: "cs-dim", role: "status" }, drawing ? "The Tiiny is drawing. It takes about twenty seconds." : "Change the words and draw again for another. Every one is kept below.")),
      el("div", { class: "cs-line" }, el("label", { class: "cs-upload" }, "OR UPLOAD A PICTURE",
          el("input", { type: "file", accept: "image/*", disabled: drawing, onchange: (e) => upload(e.target.files?.[0]) })),
        el("span", { class: "cs-dim" }, "It is made into a sprite the size of a daemon's. The picture itself is not kept.")),
      el("p", { class: "cs-error", role: "alert" }, said),
      open && el("div", { class: "cs-portrait" }, el("img", { src: pic(now()), alt: open.name ?? open.words }),
        el("div", {}, el("p", {}, el("b", {}, open.name ?? "Drawn from your words")), open.words && el("p", { class: "cs-dim" }, open.words),
          open.pictures?.length > 1 && el("div", { class: "cs-views", role: "group", "aria-label": "Its views" }, open.pictures.map((p, n) => el("button", { type: "button", "aria-pressed": String(n === view), "aria-label": `View ${n + 1}`, onclick: () => { view = n; draw(); } }, el("img", { src: pic(p), alt: "" })))),
          el("div", { class: "cs-line" }, el("button", { type: "button", class: worn ? "" : "main", disabled: worn, onclick: () => act({ do: "wear", picture: now() }) }, worn ? "THIS IS YOUR FACE" : "MAKE IT MY FACE"),
            el("button", { type: "button", class: "bad", disabled: !open.id, title: open.id ? "" : "The stock ones stay", onclick: async () => { if (await sure("DISCARD THIS CHARACTER?", "Its pictures are deleted for good. The words stay in the box above, so you can draw another.", "DISCARD")) await act({ do: "discard", id: open.id }); } }, "DISCARD")))),
      el("div", { class: "cs-gallery", role: "group", "aria-label": "Your characters, then the stock ones" }, v.mine.map(tile), v.stock.map(tile)));
  }
  if (v) draw();
  void api("GET", "/api/characters").then(show, (e) => { box.replaceChildren(el("h3", {}, "YOUR CHARACTER"), el("p", { class: "cs-dim" }, e.message)); });
  return box;
}
