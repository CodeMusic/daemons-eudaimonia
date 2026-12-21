// BANDS (E-120, E-119; a tab of SETTINGS since E-143): the company one level inside the next, band > Field > channel, each
// added, changed and, with a warning, removed; and what waits at each level, sent on from it. DRAFT
import { api, el, plural } from "./ui.js";
import { sure, tell } from "./ask.js";
import { send } from "./route.js";
import { pickDaemon } from "./company_pick.js";
import { numberBox } from "./company_hours.js";

// bands many companies have (E-147), offered while the company has none of that name. DRAFT
const COMMON = [["\u{1F6E0}", "Engineering", "Builds it, and keeps it running."], ["\u{1F3A8}", "Design", "How it looks, sounds and feels."], ["\u{1F9ED}", "Product", "What to build next, and why."],
  ["\u{1F4E3}", "Marketing", "Tells people it is there."], ["\u{1F91D}", "Sales", "Finds the people it is for."], ["\u{1F4D6}", "Story", "The words, the world and who lives in it."]];
/** the common bands this company does not have yet */
export const common = (bands) => COMMON.filter(([, name]) => !bands.some((b) => b.name.trim().toLowerCase() === name.toLowerCase()));
/** how many places a role may have, as the site keeps it (src/company.ts PLACES_MOST) */
const PLACES_MOST = 8;

let route = null, routeRead = 0, editing = null;
/** what waits where: read once as the window opens, then again after each change */
async function readRoute(c) { routeRead = 1; try { route = (await api("GET", "/api/routing")).route; } catch { route = null; } c.draw(); }

const find = (c) => {
  const org = c.v.org, band = org.bands.find((b) => b.id === c.at.band), field = band?.fields.find((f) => f.id === c.at.field), lane = field?.lanes.find((l) => l.lane === c.at.lane);
  return { org, band, field, lane };
};
const who = (l) => l.nickname || l.title || l.daemonName || l.lane;
export function path(c) {
  const { band, field, lane } = c.v.org ? find(c) : {}, tab = "bands";
  return [...(band ? [[`Band: ${band.name}`, { tab, band: band.id }]] : []), ...(field ? [[`Field: ${field.name}`, { tab, band: band.id, field: field.id }]] : []), ...(lane ? [[`Channel: ${who(lane)}`, null]] : [])];
}

/** the tickets waiting at this place, each with where it may be sent next */
function waiting(c, w, what, key, choices, back) {
  if (!route || !w) return [];
  const go = async (b) => { c.say(""); try { route = await send(b); c.draw(); } catch (x) { c.draw(); c.say(x.message, true); } };
  const one = (t) => {
    const to = el("select", { "aria-label": `Send ${t.id} to`, onchange: () => { if (to.value) void go({ ticket: t.id, [key]: to.value }); } }, el("option", { value: "" }, `Send to a ${what}\u2026`), choices.map((x) => el("option", { value: x.id }, x.name)));
    return el("div", { class: "cs-row" }, el("div", { class: "cs-grow" }, el("span", {}, el("a", { href: `/dashboard#ticket=${t.id}`, target: "_blank", rel: "noopener" }, t.id), ` ${t.title}`), el("small", {}, t.status)),
      choices.length > 0 && to, back && el("button", { "aria-label": `Send ${t.id} back up`, onclick: () => go({ ticket: t.id, back: true }) }, "BACK UP"));
  };
  return [el("h3", {}, `WAITING HERE \u00B7 ${w.count}`), w.count ? w.tickets.map(one) : el("p", { class: "cs-dim" }, "Nothing waits here."),
    w.count > w.tickets.length && el("p", { class: "cs-dim" }, `The first ${w.tickets.length} are shown.`)];
}

/** one form for a band and a Field: a symbol, a name, what it is for (and a Field's band) */
function form(c, what, x, act) {
  const { org, band } = find(c);
  const icon = el("input", { class: "cs-icon", maxlength: 16, "aria-label": "Its symbol", placeholder: "\u{1F331}", value: x?.icon ?? "" }), name = el("input", { maxlength: 40, value: x?.name ?? "" }), about = el("textarea", { rows: 2, maxlength: 400 }, x?.about ?? "");
  const known = !x && what === "band" ? common(org.bands) : [], pick = known.length > 0 && el("select", { onchange: () => {
    const k = known[pick.value]; if (!k) return;
    [icon.value, name.value, about.value] = k; name.focus();
  } }, el("option", { value: "" }, "Type a name, or choose one\u2026"), known.map((k, i) => el("option", { value: i }, `${k[0]} ${k[1]}`)));
  const home = x && what === "Field" && el("select", {}, org.bands.map((b) => el("option", { value: b.id, selected: b.id === band.id }, b.name)));
  return el("form", { class: "cs-box", onsubmit: async (ev) => {
    ev.preventDefault();
    if (await c.run(() => c.post({ ...act, icon: icon.value, name: name.value, about: about.value, ...(home ? { band: home.value } : {}) }), x ? "Saved." : `${name.value.trim()} is added.`)) { editing = null; c.draw(); }
  } }, el("b", {}, x ? `Change ${x.name}` : `Add a ${what}`), pick && el("label", {}, "One many companies have", pick),
    el("div", { class: "cs-named" }, el("label", {}, "Symbol", icon), el("label", { class: "cs-grow" }, "Its name", name)), el("label", {}, "What it is for", about), home && el("label", {}, "Its band", home),
    el("div", { class: "cs-act" }, x && el("button", { type: "button", onclick: () => { editing = null; c.draw(); } }, "NOT NOW"), el("button", { class: "main" }, x ? "SAVE" : "ADD IT")));
}
/** `holds`: what is at work in it, a line each; empty, it may go. `held`: who has a place in it */
function row(c, what, x, sign, small, to, holds, held, remove) {
  return el("div", { class: "cs-row" }, el("span", { class: "cs-mark", "aria-hidden": "true" }, x.icon || sign),
    el("div", { class: "cs-grow" }, el("button", { class: "cs-link", onclick: () => c.go(to) }, x.name), el("small", {}, x.about || "Nothing said about it yet"), el("small", {}, small)),
    el("button", { "aria-label": `Change ${x.name}`, onclick: () => { editing = x.id; c.draw(); } }, "CHANGE"),
    el("button", { class: "bad", "aria-label": `Remove ${x.name}`, onclick: async () => {
      if (holds.length) return tell(`${x.name.toUpperCase()} IS AT WORK`, el("div", {}, el("p", {}, `This ${what} can't go while it holds:`), el("ul", {}, holds.map((h) => el("li", {}, h))), el("p", {}, `Move ${holds.length === 1 ? "it" : "them"} to another ${what} first, and then it can go.`)));
      const leaves = held.length ? ` ${held.map(who).join(" and ")} will no longer ${what === "band" ? "navigate" : "conduct"} it.` : "";
      if (await sure(`REMOVE ${x.name.toUpperCase()}?`, `This ${what} is empty. Any ticket waiting there goes back up one step.${leaves}`, "REMOVE IT")) await c.run(async () => { await c.post(remove); await readRoute(c); }, `${x.name} is gone.`);
    } }, "REMOVE"));
}

const count = (n, one) => plural(n, one);
const ticketsOf = (band, field, lane) => route?.bands.find((b) => b.id === band)?.fields.find((f) => f.id === field)?.lanes.find((x) => x.lane === lane)?.has ?? 0;
/** what a Field has in hand, in a line */
function work(band, f) {
  const at = f.lanes.filter((l) => l.presence?.state === "working").length;
  return [count(f.lanes.length, "channel"), count(f.lanes.reduce((n, l) => n + ticketsOf(band, f.id, l.lane), 0), "open ticket"), at && `${at} working now`].filter(Boolean).join(", ");
}

/** the places for a role, a card each (E-147): how many there are, who holds each, and an empty one to fill */
function places(c, { name, does, seats, set, at, note }) {
  const held = seats.holders, box = numberBox(`How many ${name}s`, seats.places, PLACES_MOST, "One at least, and never fewer than hold a place now");
  box.box.addEventListener("change", () => c.run(async () => {
    if (box.num < 1) throw new Error("There is always one place at least.");
    await c.post(set(box.num));
  }, "Saved."));
  const fill = async (h) => {
    const p = await pickDaemon({ title: `A ${name.toUpperCase()} FOR ${at.toUpperCase()}`, chosen: h?.daemon ?? null, temp: h?.temp ?? false, nicknames: c.v.org.nicknames, none: h ? "LEAVE IT EMPTY" : "" });
    if (p) await c.run(async () => { await c.post({ do: "place", ...does, was: h?.daemon ?? null, daemon: p.daemon, temp: p.temp, ...(p.nickname === null ? {} : { nickname: p.nickname }) }); await readRoute(c); }, "Saved.");
  };
  return [el("div", { class: "cs-places" }, held.map((h) => el("div", { class: "cs-place" }, face(h, 56), el("b", {}, who(h)),
      el("small", {}, [h.nickname && h.daemonName, h.temp && "TEMP", h.lane ? `the ${h.lane} channel` : "no channel of its own"].filter(Boolean).join(" \u00B7 ")),
      el("button", { "aria-label": `Change ${who(h)}`, onclick: () => fill(h) }, "CHANGE"), h.lane && channel(h.lane))),
    Array.from({ length: Math.max(0, seats.places - held.length) }, () => el("button", { class: "cs-place cs-open", onclick: () => fill(null) }, el("span", { "aria-hidden": "true" }, "+"), `CHOOSE A ${name.toUpperCase()}`))),
    el("div", { class: "cs-line" }, box.node), el("p", { class: "cs-dim" }, note)];
}
const channel = (lane) => el("a", { class: "cs-button", href: `/dashboard#lane=${lane}`, target: "_blank", rel: "noopener" }, "ITS CHANNEL \u2197");
function company(c) {
  const { org } = find(c);
  return [el("p", { class: "cs-dim" }, "The company's sectors, each with its Fields inside. Press a name to go in."),
    org.bands.map((b) => {
      const n = b.fields.reduce((k, f) => k + f.lanes.length, 0);
      return editing === b.id ? form(c, "band", b, { do: "band-edit", band: b.id })
        : row(c, "band", b, "\u25A6", `${count(b.fields.length, "Field")} \u00B7 ${count(n, "channel")}`, { tab: "bands", band: b.id }, b.fields.map((f) => `${f.name}: ${work(b.id, f)}`), b.navigators.holders, { do: "band-remove", band: b.id });
    }), editing ? null : form(c, "band", null, { do: "band-add" }), waiting(c, route?.company, "band", "band", org.bands, false)];
}
function bandPage(c) {
  const { band } = find(c), r = route?.bands.find((b) => b.id === band.id);
  return [el("p", {}, band.about), el("h3", {}, "WHO NAVIGATES IT"),
    places(c, { name: "Navigator", at: band.name, does: { role: "navigator", band: band.id }, seats: band.navigators, set: (n) => ({ do: "band-edit", band: band.id, name: band.name, about: band.about, navigators: n }),
      note: band.navigators.holders.some((h) => h.lane) ? "It meets the band's Conductors for their 1:1s and reads their letters. Merging stays yours."
        : band.navigators.holders.length ? "It has no channel to write from, so the 1:1s and letters stay yours for now." : "Nobody yet, so you navigate this band yourself." }), el("h3", {}, "FIELDS"),
    band.fields.length ? band.fields.map((f) => (editing === f.id ? form(c, "Field", f, { do: "field-edit", field: f.id })
      : row(c, "Field", f, "\u2687", count(f.lanes.length, "channel"), { tab: "bands", band: band.id, field: f.id }, f.lanes.map((l) => `${who(l)}, the ${l.lane} channel${l.harness ? `: ${count(ticketsOf(band.id, f.id, l.lane), "open ticket")}${l.presence?.state === "working" ? ", working now" : ""}` : ", planned"}`), f.conductors.holders, { do: "field-remove", field: f.id })))
      : el("p", { class: "cs-dim" }, "No Fields yet."),
    editing ? null : form(c, "Field", null, { do: "field-add", band: band.id }), waiting(c, r?.waiting, "Field", "field", band.fields, true)];
}

const face = (l, size) => (l.daemon != null ? el("img", { class: "cs-face", src: `/sprite/${l.daemon}.png`, width: size, height: size, alt: "" }) : el("span", { class: "cs-mark", "aria-hidden": "true" }, "\u25CB"));
const worker = (c, l) => c.v.org.workers.find((w) => w.id === l.worker) ?? c.v.org.workers[0];
const has = (c, l) => ticketsOf(c.at.band, c.at.field, l.lane);
/** another daemon for a channel, TEMP or not, and its nickname */
async function assign(c, l) {
  const p = await pickDaemon({ title: `A DAEMON FOR THE ${l.lane.toUpperCase()} CHANNEL`, chosen: l.daemon, temp: l.temp, nicknames: c.v.org.nicknames, none: "NO DAEMON" });
  if (p) await c.run(() => c.post({ do: "assign", lane: l.lane, daemon: p.daemon, temp: p.temp, ...(p.nickname === null ? {} : { nickname: p.nickname }) }), "Saved.");
}
function fieldPage(c) {
  const { band, field } = find(c), leads = field.lanes.filter((l) => l.harness);
  const name = el("input", { maxlength: 20, placeholder: "small letters" }), about = el("input", { maxlength: 400 });
  return [el("p", {}, field.about), el("h3", {}, "WHO CONDUCTS IT"),
    places(c, { name: "Conductor", at: field.name, does: { role: "resolution-conductor", field: field.id }, seats: field.conductors, set: (n) => ({ do: "field-edit", field: field.id, name: field.name, about: field.about, conductors: n }),
      note: field.conductors.holders.length > 1 ? "Any of them gives out its tickets and signs its work." : field.conductors.holders.length ? "It gives out the Field's tickets and signs its work." : "Nobody yet, so the Field's tickets wait for you to give them out." }),
    el("h3", {}, "CHANNELS"),
    field.lanes.length ? field.lanes.map((l) => el("div", { class: "cs-row" }, l.account ? el("button", { class: "cs-swap", title: "Change its daemon", "aria-label": `Change the ${l.lane} channel's daemon`, onclick: () => assign(c, l) }, face(l, 40)) : face(l, 40), el("div", { class: "cs-grow" }, el("button", { class: "cs-link", onclick: () => c.go({ tab: "bands", band: band.id, field: field.id, lane: l.lane }) }, who(l)),
        el("small", {}, [l.duty, l.about].filter(Boolean).join(": ") || "Nothing said about it yet"),
        el("small", {}, [l.lane, l.temp && "TEMP", l.harness ? l.role?.replace(/-/g, " ") : "planned", l.presence?.state, l.harness && count(has(c, l), "open ticket"), worker(c, l).name].filter(Boolean).join(" \u00B7 "))),
      l.harness && channel(l.lane)))
      : el("p", { class: "cs-dim" }, "No channels yet. Plan one here, or move one in from its own page."),
    el("form", { class: "cs-box", onsubmit: (ev) => { ev.preventDefault(); void c.run(() => c.post({ do: "lane-add", field: field.id, lane: name.value, about: about.value }), "It is planned."); } },
      el("b", {}, "Plan a channel"), el("div", { class: "cs-two" }, el("label", {}, "Its name", name), el("label", {}, "What it will work on", about)),
      el("p", { class: "cs-dim" }, "A planned channel has a name and a place. It works once it has a PRAXIS user and key."), el("div", { class: "cs-act" }, el("button", { class: "main" }, "PLAN IT"))),
    waiting(c, route?.bands.find((b) => b.id === band.id)?.fields.find((f) => f.id === field.id)?.waiting, "channel", "lane", leads.map((l) => ({ id: l.lane, name: l.daemonName ? `${l.daemonName} (${l.lane})` : l.lane })), true)];
}

function lanePage(c) {
  const { org, band, field, lane: l } = find(c), text = (value, most, hint = "") => el("input", { maxlength: most, placeholder: hint, value: value ?? "" });
  const nickname = text(l.nickname, 24, "None"), duty = text(l.duty, 60, "e.g. Sprite artist"), about = el("textarea", { rows: 2, maxlength: 400 }, l.about ?? "");
  const link = el("input", { type: "url", maxlength: 200, placeholder: "https://claude.ai/code/...", value: l.link ?? "" });
  const home = el("select", {}, org.bands.flatMap((b) => b.fields.map((f) => el("option", { value: f.id, selected: f.id === field.id }, `${b.name} > ${f.name}`))));
  const works = el("select", { onchange: () => say() }, org.workers.map((w) => el("option", { value: w.id, selected: w.id === worker(c, l).id }, w.runs ? w.name : `${w.name} (not woken yet)`)));
  const note = el("p", { class: "cs-dim" }), say = () => { note.textContent = org.workers.find((w) => w.id === works.value)?.runs ? "" : "Nothing wakes this channel while that works it."; };
  say();
  const keep = async () => {
    const moves = home.value !== field.id, other = works.value !== worker(c, l).id;
    if ((moves || other) && l.presence?.state === "working" && !(await sure(`${who(l).toUpperCase()} IS WORKING NOW`, `Change its ${moves ? "Field" : "harness"} anyway?`, "CHANGE IT"))) throw new Error("Nothing was changed.");
    if (moves) { await c.post({ do: "lane-move", lane: l.lane, field: home.value }); c.at.field = home.value; c.at.band = org.bands.find((b) => b.fields.some((f) => f.id === home.value)).id; void readRoute(c); }
    await c.post({ do: "lane-edit", lane: l.lane, role: duty.value, about: about.value, session: link.value, worker: works.value });
    if (!nickname.disabled && nickname.value.trim() !== (l.nickname ?? "")) await c.post({ do: "nickname", daemon: l.daemon, name: nickname.value });
  };
  nickname.disabled = l.daemon == null || l.temp;
  return [el("div", { class: "cs-row" }, face(l, 64), el("div", { class: "cs-grow" }, el("b", {}, who(l)), el("small", {}, l.duty || "No role said yet"),
      el("small", {}, [l.nickname && l.daemonName, l.temp && "TEMP", l.lane, l.harness ? l.role?.replace(/-/g, " ") : "planned: it has no PRAXIS user and key yet", l.presence ? l.presence.state : l.harness && "no session seen", l.harness && count(has(c, l), "open ticket")].filter(Boolean).join(" \u00B7 "))),
      l.harness && channel(l.lane), l.session && el("a", { class: "cs-button", href: l.session, target: "_blank", rel: "noopener" }, "ITS SESSION \u2197"),
      l.account && el("button", { onclick: () => assign(c, l) }, l.daemon != null ? "CHANGE THE DAEMON" : "CHOOSE A DAEMON")),
    l.role === "resolution-conductor" && el("p", { class: "cs-dim" }, `${who(l)} conducts ${field.name}. The role is the daemon's: put another here and ${field.name} has no Conductor until one is chosen.`),
    c.form(keep, el("div", { class: "cs-two" }, el("div", {}, el("label", {}, "Its nickname", nickname), l.temp && el("p", { class: "cs-dim" }, "It is only standing in, so it has no nickname."), el("label", {}, "Its role", duty), el("label", {}, "Where it likes to focus", about), el("label", {}, "Its Field", home)),
      el("div", {}, el("label", {}, "Worked by", works), note, el("label", {}, "A Claude session it should use", link)))),
    !l.harness && el("button", { class: "bad", onclick: async () => {
      if (await sure(`REMOVE ${who(l).toUpperCase()}?`, "It is only planned, so nothing else is lost.", "REMOVE IT") && await c.run(() => c.post({ do: "lane-remove", lane: l.lane }))) void c.go({ tab: "bands", band: band.id, field: field.id });
    } }, "REMOVE THIS CHANNEL")];
}

export function draw(c) {
  if (!c.v.org) return [el("p", { class: "cs-dim" }, "This site keeps no company.")];
  if (!routeRead) void readRoute(c);
  const { band, field, lane } = find(c);
  if (!band) c.at.band = c.at.field = c.at.lane = null; else if (!field) c.at.field = c.at.lane = null; else if (!lane) c.at.lane = null;   // an old address, or one that has gone
  return lane ? lanePage(c) : field ? fieldPage(c) : band ? bandPage(c) : company(c);
}
/** the window opens again: what waits may have moved */
export function fresh() { routeRead = 0; editing = null; }
