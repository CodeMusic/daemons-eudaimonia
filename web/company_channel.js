// A CHANNEL's own page in SETTINGS (E-149): its daemon, what it is for, what works it and when, its limit, and who it
// reports to; and removing one, which only retires it. BANDS (company_bands.js) opens it. DRAFT
import { el, plural } from "./ui.js";
import { sure, tell } from "./ask.js";
import { pickDaemon } from "./company_pick.js";
import { forChannel } from "./company_held.js";
import { dayBoxes, numberBox } from "./company_hours.js";
import { allHarnesses, paid as costs, paidOk } from "./company_harnesses.js";

export const who = (l) => l.nickname || l.title || l.daemonName || l.lane;
export const face = (l, size) => (l.daemon != null ? el("img", { class: "cs-face", src: `/sprite/${l.daemon}.png`, width: size, height: size, alt: "" }) : el("span", { class: "cs-mark", "aria-hidden": "true" }, "\u25CB"));
/** E-155: whether a channel is at work, with its PRAXIS user and key, and not only planned */
export const atWork = (org, lane) => !!lane && org.bands.some((b) => b.fields.some((f) => f.lanes.some((l) => l.lane === lane && l.harness)));
export const channel = (lane) => el("a", { class: "cs-button", href: `/dashboard#lane=${lane}`, target: "_blank", rel: "noopener" }, "ITS CHANNEL \u2197");
export const worker = (c, l) => c.v.org.workers.find((w) => w.id === l.worker) ?? c.v.org.workers[0];
/** another daemon for a channel, TEMP or not, and its nickname; one held in another channel or place is greyed (E-155). A
 *  planned channel takes one too, kept until it has its PRAXIS user (E-154) */
export async function assign(c, l) {
  const p = await pickDaemon({ title: `A DAEMON FOR THE ${l.lane.toUpperCase()} CHANNEL`, chosen: l.daemon, temp: l.temp, nicknames: c.v.org.nicknames, none: "NO DAEMON", blocked: forChannel(c.v.org, l.lane) });
  if (p) await c.run(() => c.post({ do: "assign", lane: l.lane, daemon: p.daemon, temp: p.temp, ...(p.nickname === null ? {} : { nickname: p.nickname }) }), "Saved.");
}

/** a channel removed, once it is said what that does. One that has worked is retired; one only planned is gone. True when it went */
export async function remove(c, field, l, open) {
  const its = who(l).toUpperCase();
  if (l.role === "resolution-conductor") return void await tell(`${its} CONDUCTS ${field.name.toUpperCase()}`, `Give that place to another daemon first, or leave it empty, under WHO CONDUCTS IT. Then this channel can go.`);
  const working = l.presence?.state === "working";
  const words = !l.harness ? "It is only planned, so nothing else is lost." : el("div", {}, el("ul", {}, [
    working && `${who(l)} is working now. It finishes what it is on.`, open && `${plural(open, "open ticket")} ${open === 1 ? "goes" : "go"} back up to ${field.name}.`,
    "THE METRONOME wakes it no more.", "What it did, and its daemon's record, stay."].filter(Boolean).map((x) => el("li", {}, x))), el("p", {}, `You can bring it back from ${field.name}'s page.`));
  if (!(await sure(`REMOVE THE ${l.lane.toUpperCase()} CHANNEL?`, words, "REMOVE IT"))) return false;
  return c.run(() => c.post({ do: "lane-remove", lane: l.lane }), `The ${l.lane} channel is gone.`);
}

const LIMITS = [["", "The company's limits"], ["usage", "A percent of the plan's week"], ["credit", "A percent of the usage credits"], ["wakes", "A number of wakes a day"]];
/** its own limit: a kind, and how much */
function monitor(c, l) {
  const all = c.v.hours, kind = el("select", { onchange: () => say(true) }, LIMITS.map(([id, name]) => el("option", { value: id, selected: (l.limit?.kind ?? "") === id }, name)));
  const most = numberBox("How much", l.limit?.most ?? 50, 99), note = el("p", { class: "cs-dim" });
  const say = (chosen = false) => {
    if (chosen === true && kind.value) most.box.value = kind.value === l.limit?.kind ? l.limit.most : kind.value === "wakes" ? 5 : 50;
    most.node.hidden = !kind.value;
    note.textContent = !kind.value ? (all ? `${all.usageCap}% of the plan's week, ${all.creditCap}% of the credits, and ${plural(all.wakes, "wake")} a day for every channel together.` : "")
      : kind.value === "wakes" ? "0 never wakes it. The company's limits still hold above this one."
        : "Claude says how much of the plan is used, not how much one channel used, so this reads the whole plan. The company's limits still hold above it.";
  };
  say();
  return { node: el("div", { class: "cs-box" }, el("b", {}, "USAGE MONITOR"), el("label", {}, "Stop waking it at", kind), el("div", { class: "cs-line" }, most.node), note),
    read: () => (kind.value ? { kind: kind.value, most: most.num } : null) };
}

/** who it may report to: a Conductor of its Field with a channel, or no preference */
function reportsTo(org, band, field, l) {
  const names = (hs) => hs.filter((h) => atWork(org, h.lane)).map(who).join(" and "), above = names(band.navigators.holders) || "you";
  if (l.role === "resolution-conductor") return { node: el("label", {}, "Reports to", el("select", { disabled: true }, el("option", {}, `The Navigator of ${band.name}: ${above}`))), value: "" };
  const leads = field.conductors.holders.filter((h) => atWork(org, h.lane) && h.lane !== l.lane);   // E-155: one only planned has no key to lead with
  if (!leads.length) return { node: el("label", {}, "Reports to", el("select", { disabled: true }, el("option", {}, `The Navigator, ${above}, until ${field.name} has a Conductor`))), value: "" };
  const to = el("select", {}, leads.map((h) => el("option", { value: h.lane, selected: l.reports === h.lane || (leads.length === 1) }, `${who(h)}, Conductor of ${field.name}`)),
    leads.length > 1 && el("option", { value: "", selected: !leads.some((h) => h.lane === l.reports) }, "No preference"));
  return { node: el("label", {}, "Reports to", to), get value() { return leads.length > 1 ? to.value : ""; } };
}

/** `open`: how many open tickets it has; `moved`: called when it went to another Field, or went */
export function lanePage(c, { band, field, lane: l, open, moved }) {
  const { org } = c.v, text = (value, most, hint = "") => el("input", { maxlength: most, placeholder: hint, value: value ?? "" });
  const nickname = text(l.nickname, 24, "None"), duty = text(l.duty, 60, "e.g. Sprite artist"), about = el("textarea", { rows: 2, maxlength: 400 }, l.about ?? "");
  const link = el("input", { type: "url", maxlength: 200, placeholder: "https://claude.ai/code/...", value: l.link ?? "" });
  const home = el("select", {}, org.bands.flatMap((b) => b.fields.map((f) => el("option", { value: f.id, selected: f.id === field.id }, `${b.name} > ${f.name}`))));
  const works = el("select", { onchange: () => say() }), offer = (id) => works.replaceChildren(...c.v.org.workers.map((w) => el("option", { value: w.id, selected: w.id === id }, `${w.icon} ${w.name}${w.runs ? "" : " (not ready)"}`)));
  offer(worker(c, l).id);
  const note = el("p", { class: "cs-dim" }), say = () => {   // E-152: why nothing would wake it, or what that harness leaves undone
    const w = c.v.org.workers.find((x) => x.id === works.value), its = c.v.org.providers.find((x) => x.id === works.value);
    note.textContent = !w?.runs ? `Nothing wakes this channel while that works it: ${w?.why ?? "it is gone"}.` : !its ? "" : `${its.code ? "It never signs a change as ready to merge." : "It answers questions and reviews. This channel's tickets wait, since CHANGES CODE is off for it."} Claude's plan and credits are no limit on it; the wakes a day are.`;
  };
  say();
  const reports = reportsTo(org, band, field, l), limit = monitor(c, l);
  // its own days and hours, or the company's; FERMATA lifts either
  const day = dayBoxes(l.hours ?? c.v.hours ?? { days: Array(7).fill(true), start: 0, end: 0 }), theirs = el("input", { type: "checkbox", checked: !l.hours, onchange: () => { day.node.hidden = theirs.checked; } }), fermata = el("input", { type: "checkbox", checked: l.fermata });
  day.node.hidden = !l.hours;
  const keep = async () => {
    const moves = home.value !== field.id, other = works.value !== worker(c, l).id, its = { hours: theirs.checked ? null : day.read(), limit: limit.read() };   // what is wrong is said before anything is sent
    const paid = other && costs(c.v.org.providers.find((x) => x.id === works.value));   // E-193: asked before it is chosen
    if (paid && !(await paidOk())) throw new Error("Nothing was changed.");
    if ((moves || other) && l.presence?.state === "working" && !(await sure(`${who(l).toUpperCase()} IS WORKING NOW`, `Change its ${moves ? "Field" : "harness"} anyway?`, "CHANGE IT"))) throw new Error("Nothing was changed.");
    if (moves) { await c.post({ do: "lane-move", lane: l.lane, field: home.value }); c.at.field = home.value; c.at.band = org.bands.find((b) => b.fields.some((f) => f.id === home.value)).id; moved(); }
    await c.post({ do: "lane-edit", lane: l.lane, role: duty.value, about: about.value, session: link.value, worker: works.value, fermata: fermata.checked, reports: moves ? "" : reports.value, ...its });
    if (!nickname.disabled && nickname.value.trim() !== (l.nickname ?? "")) await c.post({ do: "nickname", daemon: l.daemon, name: nickname.value });
  };
  nickname.disabled = l.daemon == null || l.temp;
  return [el("div", { class: "cs-row" }, face(l, 64), el("div", { class: "cs-grow" }, el("b", {}, who(l)), el("small", {}, l.duty || "No role said yet"),
      el("small", {}, [l.nickname && l.daemonName, l.temp && "TEMP", l.lane, l.harness ? l.role?.replace(/-/g, " ") : "planned: it has no PRAXIS user and key yet", l.presence ? l.presence.state : l.harness && "no session seen", l.harness && plural(open, "open ticket")].filter(Boolean).join(" \u00B7 "))),
      l.harness && channel(l.lane), l.session && el("a", { class: "cs-button", href: l.session, target: "_blank", rel: "noopener" }, "ITS SESSION \u2197"),
      el("button", { onclick: () => assign(c, l) }, l.daemon != null ? "CHANGE THE DAEMON" : "CHOOSE A DAEMON")),
    l.role === "resolution-conductor" && el("p", { class: "cs-dim" }, `${who(l)} conducts ${field.name}. The role is the daemon's: put another here and ${field.name} has no Conductor until one is chosen.`),
    c.form(keep, el("div", { class: "cs-two" },
      el("div", {}, el("label", {}, "Its nickname", nickname), l.temp && el("p", { class: "cs-dim" }, l.nickname ? "It is only standing in, so its nickname stays as it is." : "It is only standing in, so it has no nickname."), el("label", {}, "Its role", duty), el("label", {}, "Where it likes to focus", about), el("label", {}, "Its Field", home), reports.node,
        el("label", {}, "A Claude session it should use", link), el("p", { class: "cs-dim" }, link.value ? "While it is open, no second session is woken beside it. Empty this to take the link away." : "Paste the link of a session already going, and no second one is woken beside it.")),
      el("div", {}, el("div", { class: "cs-with" }, el("label", {}, "Worked by", works),
          el("button", { type: "button", class: "cs-sign", title: "All harnesses", "aria-label": "All harnesses", onclick: async () => { const had = works.value; await allHarnesses(c); offer(c.v.org.workers.some((w) => w.id === had) ? had : worker(c, l).id); say(); } }, "\u2699\uFE0F")), note,
        el("label", { class: "cs-tick" }, theirs, "The company's days and hours"), day.node,
        el("label", { class: "cs-tick" }, fermata, el("span", {}, el("b", {}, "FERMATA"), ": this channel works until its tickets are done")), limit.node)),
      el("button", { type: "button", class: "bad", onclick: async () => { if (await remove(c, field, l, open)) { moved(); void c.go({ tab: "bands", band: band.id, field: field.id }); } } }, "REMOVE THIS CHANNEL"))];
}
