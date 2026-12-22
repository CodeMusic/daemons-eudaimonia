// THE DAEMON PICKER (E-148): one for every place a daemon is assigned. Found by name, by edition or by type; TEMP is a
// daemon standing in until someone is promoted, so it is no hire and has no nickname. DRAFT
import { api, el } from "./ui.js";
import { sheet } from "./ask.js";
import { said } from "./company_held.js";

let groups = null;
/** the daemons, each with its type and its colour, in the INDEX's order */
export async function daemons() {
  groups ??= (await api("GET", "/api/avatars")).groups;
  return groups.flatMap((g) => g.daemons.map((d) => ({ ...d, colour: g.colour }))).sort((a, b) => a.number.localeCompare(b.number));
}
/** which are shown: `edition` "CONTENT" or "CONTEXT" keeps the ones native to it and the ones in both */
export const shown = (all, { find = "", edition = "", type = "" }) => all.filter((d) => (!find || d.name.toLowerCase().includes(find.trim().toLowerCase()))
  && (!edition || !d.editions || d.editions.includes(edition)) && (!type || d.types.includes(type)));

/** opens over whatever is there: null when nothing was chosen, or { daemon, temp, nickname, channel }. `nicknames`: every
 *  daemon's, by its id, since a nickname goes with the daemon; with none, the picker asks for none. E-155: `blocked`, each daemon
 *  held elsewhere and where, greyed and said on hover (company_held.js); `channel`, for a Conductor's or a Navigator's place:
 *  { fields: [{ id, name }], needs(id) }, and a daemon that needs one is given a channel named here, { lane, field }; `first`, the
 *  daemons shown before the rest */
export async function pickDaemon({ title = "CHOOSE A DAEMON", chosen = null, temp = null, nicknames = null, none = "", blocked = new Map(), channel = null, first = [] }) {
  sheet("/company.css");
  const all = await daemons();
  let one = chosen, answer = null;
  const find = el("input", { type: "search", placeholder: "Its name" });
  const edition = el("select", {}, [["", "Both editions"], ["CONTENT", "CONTENT"], ["CONTEXT", "CONTEXT"]].map(([v, t]) => el("option", { value: v }, t)));
  const type = el("select", {}, el("option", { value: "" }, "Every type"), groups.map((g) => el("option", { value: g.type }, g.type)));
  const count = el("p", { class: "cs-dim", role: "status" }), grid = el("div", { class: "cs-pick" });
  const nick = nicknames === null ? null : el("input", { maxlength: 24, value: nicknames[chosen] ?? "", placeholder: "None" });
  const tick = temp === null ? null : el("input", { type: "checkbox", checked: temp, onchange: () => grey() });
  const grey = () => { if (nick) nick.disabled = !!tick?.checked; };
  // E-155: a Conductor or a Navigator works from a channel of its own; one chosen with none is given one, named here
  const lane = el("input", { maxlength: 20, placeholder: "small letters", oninput: () => mark() });
  const home = channel && el("select", {}, channel.fields.map((f) => el("option", { value: f.id }, f.name)));
  const names = el("div", { class: "cs-two" }, el("label", {}, "Its name", lane), channel?.fields.length > 1 && el("label", {}, "In the Field", home));
  const plans = el("div", { class: "cs-box", hidden: true }, el("b", {}, "ITS CHANNEL"), el("p", { class: "cs-dim", "aria-live": "polite" }), names);
  const needs = () => !!channel && one != null && channel.needs(one);
  const choose = el("button", { type: "button", class: "main", onclick: () => {
    answer = { daemon: one, temp: !!tick?.checked, nickname: nick && !tick?.checked ? nick.value.trim() : null, ...(needs() ? { channel: { lane: lane.value.trim().toLowerCase(), field: home.value } } : {}) };
    d.close();
  } }, "CHOOSE");
  const mark = () => {
    for (const b of grid.children) b.setAttribute("aria-pressed", String(Number(b.dataset.id) === one));
    plans.hidden = !needs();
    const its = all.find((x) => x.id === one)?.name ?? "It", room = channel?.fields.length > 0;
    names.hidden = !room;
    if (needs()) plans.querySelector("p").textContent = !room ? `${its} has no channel yet, and there is no Field here to plan one in. Add a Field first.`
      : `${its} has no channel yet. Name the one it will work in${channel.fields.length > 1 ? ", and its Field" : ` (${channel.fields[0].name})`}: it is planned there with it.`;
    choose.disabled = one == null || (needs() && (!room || !/^[a-z][a-z0-9-]{0,19}$/.test(lane.value.trim().toLowerCase())));
  };
  // the whole list stands in the page once and is only hidden: a search keeps the pick, and its pictures load as they are scrolled to
  const ahead = new Set(first);   // E-155: a place's own channels' daemons come first
  grid.append(...[...all.filter((x) => ahead.has(x.id)), ...all.filter((x) => !ahead.has(x.id))].map((x) => {
    const held = x.id === chosen ? null : blocked.get(x.id);   // E-155: held elsewhere, so greyed, and where is said on hover
    const b = el("button", { type: "button", "data-id": x.id, ...(held ? { "aria-disabled": "true", class: "cs-held" } : {}), title: held ? `${x.name}: ${said(held)}` : `${x.name} \u00B7 ${x.types.join(" / ")} \u00B7 ${x.category}`,
      onclick: () => { if (held) return; if (nick && one !== x.id) nick.value = nicknames[x.id] ?? ""; one = x.id; mark(); } },
      el("img", { src: `/sprite/${x.id}.png`, width: 64, height: 64, alt: "", loading: "lazy" }), el("span", {}, x.name));
    b.style.setProperty("--type", x.colour);
    return b;
  }));
  const list = () => {
    const hits = new Set(shown(all, { find: find.value, edition: edition.value, type: type.value }).map((x) => x.id));
    for (const b of grid.children) b.hidden = !hits.has(Number(b.dataset.id));
    const out = [...hits].filter((id) => id !== chosen && blocked.has(id)).length;
    count.textContent = hits.size ? `${hits.size} of ${all.length}${out ? `, ${out} already placed` : ""}` : "No daemon is like that.";
  };
  for (const x of [find, edition, type]) x.addEventListener("input", list);
  const d = el("dialog", { id: "cs-pop", "aria-label": title }, el("header", { class: "cs-head" }, el("h2", {}, title), el("button", { type: "button", class: "cs-sign", "aria-label": "Close", onclick: () => d.close() }, "\u2715")),
    el("div", { class: "cs-three" }, el("label", {}, "Find it", find), el("label", {}, "From", edition), el("label", {}, "Type", type)), count, grid,
    channel && plans, tick && el("label", { class: "cs-tick" }, tick, el("span", {}, el("b", {}, "TEMP"), ": it is only standing in, and someone will be promoted. It is not a hire.")),
    nick && el("label", {}, "Its nickname, or empty for none", nick),
    el("div", { class: "cs-act" }, none && chosen != null && el("button", { type: "button", class: "bad", onclick: () => { answer = { daemon: null, temp: false, nickname: null }; d.close(); } }, none),
      el("button", { type: "button", onclick: () => d.close() }, "NOT NOW"), choose));
  list(); mark(); grey();
  return new Promise((done) => {
    d.addEventListener("close", () => { d.remove(); done(answer); }, { once: true });
    document.body.append(d); d.showModal();
    const on = grid.querySelector("[aria-pressed=true]");   // only the list moves: the search stays in view
    if (on) grid.scrollTop = on.offsetTop - grid.offsetTop - (grid.clientHeight - on.offsetHeight) / 2;
    find.focus();
  });
}
