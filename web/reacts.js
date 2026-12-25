// E-170: the faces on a ceremony or a ShowCase: a guest gives one, a member reads how many came. The site says who may
// (GET and POST /api/react); a thing it says nothing of draws nothing. Every word DRAFT.
import { api, el } from "./ui.js";
import { counts, faces } from "./faces.js";

/** a row for one thing, by its id ("syncups:R1C3H-Worlds-W1D2"); empty until the site has answered */
export function reacts(id, guest) {
  const box = el("div", { class: "reacts" }), said = el("p", { class: "error small", role: "alert" });
  const draw = (r) => box.replaceChildren(...[
    guest ? el("p", { class: "dim small" }, r.mine ? "Your face is on it. Press it again to take it back." : "How was it?") : null,
    guest ? faces(r.mine, give) : null,
    el("p", { class: "dim small" }, counts(r), guest || !Object.keys(r.counts).length ? "" : " from outside the house"), said].filter(Boolean));
  async function give(face) {
    said.textContent = "";
    const at = [...box.querySelectorAll("button")].indexOf(document.activeElement);   // drawn again, the focus stays where it was
    try { draw((await api("POST", "/api/react", { on: id, face })).reactions); box.querySelectorAll("button")[at]?.focus(); }
    catch (e) { said.textContent = e.message; }
  }
  api("GET", `/api/react?on=${encodeURIComponent(id)}`).then((v) => draw(v.reactions)).catch(() => {});
  return box;
}
