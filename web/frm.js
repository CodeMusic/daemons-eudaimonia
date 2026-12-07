// E-27: a demo's feedback, for a signed-in admin: a checkbox on each feature that opens a box to write in, and SUBMIT at the
// bottom. Served beside a demo page by src/frm.ts; signed out, the page stays as it is. Every word DRAFT.
import { api, el } from "./ui.js";

const cycle = /\/(R\d+C\d+[FH])(?:%20| )/.exec(location.pathname)?.[1];
const me = cycle ? await api("GET", "/api/me").catch(() => null) : null;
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
      const { said: done } = await api("POST", "/api/frm/feedback", { cycle, items: full.map((r) => ({ feature: r.feature, wants: r.way.value, text: r.text.value })) });
      for (const d of done) {
        const r = full.find((x) => x.feature === d.feature);
        r.said.textContent = d.ok ? (d.ticket ? `${d.ticket} is open.` : "It is on its ticket.") : d.error;
        if (d.ok) { r.text.value = ""; r.tick.checked = false; r.box.hidden = true; }   // what failed stays, to send again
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
