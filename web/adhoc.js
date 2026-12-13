// E-101 (CEREMONIES, docs/superpowers/specs/2026-12-13-ceremonies-design.md section 6): AD-HOC MEETINGS. Someone signed in
// calls one: a topic, who is invited (a Field brings its four lanes), the ticket it is about and their question, which is
// the first hand. DAEMONS' tools/adhoc.py makes it in the background, and it plays in the SyncUp's player. Every word DRAFT.
import { api, el } from "./ui.js";
import { dayColours, dayTile } from "./syncup.js";

const FIELDS = ["Worlds", "Companions", "Platform"];   // DAEMONS' FRM/COMPANY.md section 1

/** the list, drawn into `box`; `open(row)` plays one */
export async function list(box, v, open) {
  const cs = await dayColours();
  const call = el("form", { class: "call-meeting" },
    el("label", {}, "TOPIC ", el("input", { name: "topic", maxlength: "120", required: true, placeholder: "what it is about" })),
    el("label", {}, "TICKET ", el("input", { name: "ticket", size: "8", placeholder: "T-812" })),
    el("fieldset", {}, el("legend", {}, "INVITE"), ...FIELDS.map((f) => el("label", {}, el("input", { type: "checkbox", name: "field", value: f }), ` ${f.toUpperCase()} `)),
      el("label", {}, " and lanes ", el("input", { name: "lanes", placeholder: "hub, art", size: "14" }))),
    el("label", { class: "wide" }, "YOUR QUESTION, THE FIRST HAND ", el("input", { name: "question", maxlength: "600", required: true })),
    el("button", { class: "chip" }, "CALL THE MEETING"), el("small", { class: "dim", role: "status" }));
  call.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = new FormData(call), note = call.querySelector("small");
    const invite = [...f.getAll("field").map(String), ...String(f.get("lanes")).split(/[\s,]+/).filter(Boolean)];
    try {
      await api("POST", "/api/adhoc/call", { topic: String(f.get("topic")).trim(), question: String(f.get("question")).trim(), invite,
                                             ...(String(f.get("ticket")).trim() ? { ticket: String(f.get("ticket")).trim() } : {}) });
      note.textContent = "Called: the daemons are getting ready, and it appears here in a few minutes.";
      call.reset();
    } catch (e) { note.textContent = e.message; }
  });
  box.replaceChildren(call, v.rows.length ? el("table", { class: "ceremony-list" },
    el("thead", {}, el("tr", {}, el("th", { "aria-label": "New" }, ""), el("th", {}, "TOPIC"), el("th", {}, "CALLED BY"), el("th", {}, "WHO"), el("th", {}, "CYCLE"), el("th", {}, "WEEK"), el("th", {}, "DAY"))),
    el("tbody", {}, v.rows.map((r) => el("tr", {},
      el("td", {}, r.fresh ? el("span", { class: "new-bubble" }, "NEW") : ""),
      el("td", {}, el("a", { href: r.href, onclick: (ev) => { ev.preventDefault(); open(r); } }, r.covers), r.ticket ? el("small", { class: "dim" }, r.ticket) : ""),
      el("td", {}, r.by), el("td", {}, el("small", {}, r.invited.join(", "))),
      el("td", {}, r.long, el("small", { class: "dim" }, r.heading)), el("td", {}, `WEEK ${r.week}`), el("td", {}, dayTile(r.day, cs))))))
    : el("p", { class: "dim" }, "No meetings called yet."));
}
