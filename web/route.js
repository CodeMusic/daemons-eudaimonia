// THE ROUTE on a ticket's page (E-119): its band, Field and lane, read from the ticket, and changed there by an admin.
// Work in hand is moved only after a yes. Every word DRAFT.
import { api, el } from "./ui.js";
import { sure } from "./ask.js";

/** send a ticket somewhere; when the site answers that it is being worked, ask, and send it again only on a yes */
export async function send(body) {
  try { return (await api("POST", "/api/routing", body)).route; } catch (e) {
    if (e.status !== 409 || !/work in hand/.test(e.message) || !(await sure("IT IS BEING WORKED ON", e.message, "MOVE IT ANYWAY", { no: "LEAVE IT" }))) throw e;
    return (await api("POST", "/api/routing", { ...body, sure: true })).route;
  }
}

/** a ticket's place, as a box that fills itself; `moved` is called after a change */
export function placeBox(id, moved) {
  const box = el("div", {});
  const draw = (v) => {
    if (!v.at) return;
    const { at } = v, band = v.bands.find((b) => b.id === at.band), field = band?.fields.find((f) => f.id === at.field);
    const signed = (x) => [x.icon, x.name].filter(Boolean).join(" "), laneName = (l) => (l.daemon ? `${l.daemon} (${l.lane})` : l.lane);
    const seat = field?.lanes.find((l) => l.lane === at.lane);
    if (!v.canSend) return box.replaceChildren(el("p", { class: "small" }, el("span", { class: "dim" }, "WHERE IT IS "),
      [band && signed(band), field && signed(field), seat && laneName(seat)].filter(Boolean).join(" > ") || "In no band yet"));
    const err = el("p", { class: "error", role: "alert" });
    const pick = (label, key, now, none, options) => {
      const s = el("select", { onchange: async () => {
        err.textContent = ""; s.disabled = true;
        try { await send({ ticket: id, [key]: s.value }); moved(); } catch (e) { err.textContent = e.message; s.value = now ?? ""; }
        s.disabled = false;
      } }, el("option", { value: "", selected: !now }, none), options);
      return el("label", {}, `${label} `, s);
    };
    const option = (value, text, now) => el("option", { value, selected: value === now }, text);
    // a lane may be chosen from anywhere: its Field and band follow it
    const lanes = (field ? [field] : band ? band.fields : v.bands.flatMap((b) => b.fields)).filter((f) => f.lanes.length);
    const fields = band ? [band] : v.bands.filter((b) => b.fields.length);
    box.replaceChildren(el("div", { class: "controls" },
      pick("Band", "band", at.band, "none yet", v.bands.map((b) => option(b.id, signed(b), at.band))),
      pick("Field", "field", at.field, "none yet", fields.map((b) => el("optgroup", { label: b.name }, b.fields.map((f) => option(f.id, signed(f), at.field))))),
      pick("Lane", "lane", at.lane, "none yet", lanes.map((f) => el("optgroup", { label: f.name }, f.lanes.map((l) => option(l.lane, laneName(l), at.lane)))))), err);
  };
  api("GET", `/api/ticket/${encodeURIComponent(id)}/route`).then(draw).catch(() => {});   // not signed in: nothing to show
  return box;
}
