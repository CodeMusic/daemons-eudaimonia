// E-134: the ladder, shared by THE ALMANAC and a ticket's own page: a Campaign Initiative (epic) holds Quests (projects), a Quest
// its Challenges (tickets). ladderBox is a Challenge's place on it and on the year, changed there by the user. Every word DRAFT.
import { api, el } from "./ui.js";

/** the names used elsewhere, for a tooltip */
export const ELSEWHERE = { campaign: "Campaign Initiative: an epic", quest: "Quest: a project", challenge: "Challenge: a ticket (issue)", waystep: "Waystep: a sub-ticket" };

/** when a Challenge is worked on, in words */
export const whenSaid = (t) => t.cycle ?? (t.revolution ? `${t.revolution}'s Revolution Backlog` : t.planned ? `planned for ${t.planned}` : "not on the year yet");

/** put a Challenge on a cycle, a Revolution or back; on the cycle running now, ask first, and offer to make it Ready */
export function putOn(t, where, cycles) {
  if (!where.cycle || where.cycle !== cycles[0]?.name) return api("POST", "/api/challenges", { ticket: t.id, ...where });
  return new Promise((done, no) => {
    const d = el("dialog", { class: "go-goal" });
    const go = (body) => async () => { d.close(); try { done(body && await api("POST", "/api/challenges", { ticket: t.id, ...body })); } catch (e) { no(e); } };
    d.append(...[el("h2", {}, `${t.id} INTO ${where.cycle}, RUNNING NOW`),
      el("p", {}, "Its Cycle Backlog holds it until someone takes it. READY NOW hands it to its channel, and THE METRONOME may wake that channel for it."),
      !t.lane && el("p", { class: "dim small" }, "It has no channel yet, so it can't be made Ready."),
      el("div", { class: "al-buttons" }, el("button", { class: "primary", onclick: go(where) }, "CYCLE BACKLOG"),
        el("button", { disabled: !t.lane, onclick: go({ ...where, ready: true }) }, "READY NOW"), el("button", { onclick: go(null) }, "CANCEL"))].filter(Boolean));
    d.addEventListener("cancel", () => done(null));
    d.addEventListener("close", () => d.remove());
    document.body.append(d);
    d.showModal();
  });
}

/** a Challenge's Quest, Campaign and cycle, as a box that fills itself; `moved` is called after a change */
export function ladderBox(id, moved) {
  const box = el("div", { class: "ladder" });
  const draw = (t, v) => {
    const quest = v.quests.find((q) => q.id === t.quest), campaign = v.goals.find((g) => g.id === t.goal);
    const said = el("p", { class: "al-ladder" }, el("span", { title: ELSEWHERE.campaign }, campaign ? campaign.title : "No Campaign"), " › ",
      el("span", { title: ELSEWHERE.quest }, quest?.title ?? "No Quest"), ` · ${whenSaid(t)}`);
    if (!v.mine || t.closed) return box.replaceChildren(said);
    const err = el("p", { class: "error", role: "alert" });
    const act = async (s, was, f) => { err.textContent = ""; s.disabled = true; try { if (await f()) return moved(); s.value = was; } catch (e) { err.textContent = e.message; s.value = was; } s.disabled = false; };
    const q = el("select", { "aria-label": "Its Quest", onchange: () => act(q, t.quest, () => api("POST", "/api/challenges", { ticket: t.id, quest: q.value })) },
      v.quests.filter((x) => (!x.done && (!x.project || x.project === t.project)) || x.id === t.quest).map((x) => el("option", { value: x.id, selected: x.id === t.quest }, x.title)));
    const revs = [...new Set(v.cycles.map((c) => /^R\d+/.exec(c.name)[0]))], now = t.cycle ? `c:${t.cycle}` : t.revolution ? `r:${t.revolution}` : "";
    const known = !now || v.cycles.some((c) => now === `c:${c.name}`) || revs.some((r) => now === `r:${r}`);
    const w = el("select", { "aria-label": "Its cycle", onchange: () => act(w, now, () => putOn(t, !w.value ? { backlog: true } : w.value[0] === "c" ? { cycle: w.value.slice(2) } : { revolution: w.value.slice(2) }, v.cycles)) },
      el("option", { value: "", selected: !now }, `No cycle (${t.status === "Latent Backlog" ? t.status : "Backlog"})`), !known && el("option", { value: now, selected: true }, now.slice(2)),
      revs.map((r) => el("optgroup", { label: `Revolution ${r.slice(1)}` },
        !v.cycles.some((c) => c.name === `${r}L`) || v.cycles.some((c) => c.name.startsWith(`${r}C`)) ? el("option", { value: `r:${r}`, selected: now === `r:${r}` }, `${r} · Revolution Backlog`) : null,
        v.cycles.filter((c) => c.name.startsWith(`${r}C`) || c.name === `${r}L`).map((c) => el("option", { value: `c:${c.name}`, selected: now === `c:${c.name}` }, `${c.name} · from ${c.start}`)))));
    box.replaceChildren(said, el("div", { class: "controls" }, el("label", { title: ELSEWHERE.quest }, "Quest ", q), el("label", {}, "Cycle ", w)), err);
  };
  Promise.all([api("GET", `/api/challenges?id=${encodeURIComponent(id)}`), api("GET", "/api/goals")])
    .then(([c, v]) => { if (c.tickets[0]) draw(c.tickets[0], v); }).catch(() => {});   // not signed in: nothing to show
  return box;
}
