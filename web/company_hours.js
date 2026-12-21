// WORKING HOURS (E-88; its own tab since E-146): when THE METRONOME may wake a daemon, FERMATA above it, and the caps.
// Kept on the site, for everyone. How many Navigators there are is no longer asked here: each band has its places. DRAFT
import { el } from "./ui.js";

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// each field's tooltip (the user, 2026-12-09), said as hours.ts and DAEMONS' tools/metronome.py behave
const TIP = {
  fermata: "Keep working until all your tickets are done. Ignores working days and hours, but never the usage caps or the CPU throttle.",
  days: "Days the metronome may wake channels. Unchecked days are rest days. Hours past midnight count as the day the work began.",
  start: "Hour (0 to 23, roverbyteseer's local time) from which channels may be woken. The same start and end is the whole day.",
  end: "Hour (0 to 23) from which no new channel is woken. A channel already running finishes its ticket. If it is before the start, the day runs past midnight.",
  usageCap: "When your Claude plan's weekly usage reaches this percent, the metronome stops waking channels until usage drops or resets.",
  wakes: "How many times a day the metronome may wake a channel, all channels together: work, answers and reviews all count. 0 wakes nobody.",
  creditCap: "The same stop, for your usage credits beyond the plan: the percent of this month's credit limit spent. Checked only while usage credits are turned on.",
};
/** a number of two digits at most, as a box; its value read with .num, which throws what is wrong */
export function numberBox(label, value, most, tip = "") {
  const box = el("input", { type: "text", inputmode: "numeric", maxlength: 2, size: 2, value: String(value), title: tip });
  const node = el("label", { class: "cs-num", title: tip }, `${label} `, box);
  return { node, box, get num() {
    const x = box.value.trim();
    if (!/^\d{1,2}$/.test(x) || Number(x) > most) { box.focus(); throw new Error(`${label} is a number, 0 to ${most}.`); }
    return Number(x);
  } };
}
/** the days and the hours of a day, the company's or a channel's own */
export function dayBoxes(h) {
  const days = DAYS.map((d, i) => el("input", { type: "checkbox", checked: h.days[i] })), start = numberBox("Start of day", h.start, 23, TIP.start), end = numberBox("End of day", h.end, 23, TIP.end);
  const node = el("fieldset", { class: "cs-days" }, el("legend", { title: TIP.days }, "Working days"),
    el("div", { class: "cs-ticks" }, DAYS.map((d, i) => el("label", { class: "cs-tick", title: TIP.days }, days[i], d))),
    el("div", { class: "cs-line" }, start.node, end.node),
    el("p", { class: "cs-dim" }, "Hours 0 to 23, in roverbyteseer's own time. The same start and end is the whole day. A start after the end runs past midnight, and those small hours count as the day the work began."));
  return { node, read: () => ({ days: days.map((b) => b.checked), start: start.num, end: end.num }) };
}

export function draw(c) {
  const h = c.v.hours;
  if (!h) return [el("p", { class: "cs-dim" }, "This site keeps no working hours.")];
  const day = dayBoxes(h), fermata = el("input", { type: "checkbox", checked: h.fermata, onchange: () => { day.node.disabled = fermata.checked; } });
  day.node.disabled = h.fermata;
  const usage = numberBox("Stop at this much of the plan's week, %", h.usageCap, 99, TIP.usageCap), credit = numberBox("Stop at this much of the usage credits, %", h.creditCap, 99, TIP.creditCap),
    wakes = numberBox("Wakes a day, every channel together", h.wakes, 99, TIP.wakes);
  return [el("p", { class: "cs-dim" }, "When THE METRONOME may wake a daemon. These are the company's, for every channel without days and hours of its own."),
    c.form(() => c.post({ hours: { ...day.read(), fermata: fermata.checked, usageCap: usage.num, creditCap: credit.num, wakes: wakes.num } }),
      el("label", { class: "cs-tick", title: TIP.fermata }, fermata, el("span", {}, el("b", {}, "FERMATA"), ": keep working until your tickets are done, whatever the day or the hour")),
      day.node,
      // the caps stand outside FERMATA's fieldset: it never lifts them
      el("h3", {}, "LIMITS"), el("p", { class: "cs-dim" }, "Nobody is woken past any of these. FERMATA does not lift them."),
      el("div", { class: "cs-line" }, usage.node, credit.node, wakes.node))];
}
