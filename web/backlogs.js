// E-135: REFINEMENT's four backlogs: a button each with its count, its list in a modal, and each ticket moved to another from there.
// A list holds what PRAXIS has in that backlog and what the picks on the page will put there. A move is written at once, and
// the page's own pick follows it. Every word DRAFT.
import { $, api, el, plural } from "./ui.js";
import { ELSEWHERE, putOn } from "./ladder.js";

const LISTS = [["Backlog", "Wanted, and in no Revolution or cycle yet."],
  ["Revolution Backlog", "Wanted in this Revolution or the one to come. A Navigator may draw from it when a cycle's runs dry."],
  ["Cycle Backlog", "For this cycle or the next: any daemon that finishes early may take from it."],
  ["Latent Backlog", "What the daemons thought of themselves. No one is handed it, and REFINEMENT does not propose it, until you move it."]];

/** `cycle`: the one the page refines; `saved`: the picks on their way; `moved`: called after a change */
export function backlogs({ cycle, saved, moved }) {
  let which = null, shown = 0, turn = 0, cycles = [];
  const buttons = new Map(LISTS.map(([name, about]) => [name, el("button", { class: "chip", title: about, "aria-haspopup": "dialog", onclick: () => open(name) }, name.toUpperCase())]));
  $("re-backlogs").append(el("span", { class: "dim small" }, "Show: "), ...buttons.values());
  const counted = (n) => { for (const [name, b] of buttons) b.textContent = `${name.toUpperCase()} ${n[name]}`; };
  const count = async () => { try { counted((await api("GET", "/api/challenges?backlogs=1&id=none")).backlogs); } catch { /* the names alone */ } };

  /** the cycle a ticket goes into: the one being refined, or the one running once that is over */
  const target = () => cycles.find((c) => c.name === cycle()) ?? cycles[0];
  const row = (t) => {
    const to = target(), rev = /^R\d+/.exec(to.name)[0], at = t.planned ?? t.cycle ?? t.revolution;
    const pick = el("select", { "aria-label": `${t.id}'s backlog` }, LISTS.map(([name]) => el("option", { value: name, selected: name === which },
      name === which ? (at ? `${name} (${at})` : name) : name === "Cycle Backlog" ? `${name} (${to.name})` : name === "Revolution Backlog" ? `${name} (${rev})` : name)));
    pick.addEventListener("change", async () => {
      const name = pick.value;
      pick.disabled = true; said("Saving…");
      try {
        const r = await putOn(t, name === "Cycle Backlog" ? { cycle: to.name } : name === "Revolution Backlog" ? { revolution: rev } : name === "Latent Backlog" ? { latent: true } : { backlog: true }, cycles);
        if (!r) { pick.value = which; pick.disabled = false; return said(""); }
        await moved();
        await read();
        said(`${t.id} is in the ${name} now.`);
      } catch (e) { pick.value = which; pick.disabled = false; said(`Not moved: ${e.message}`, true); }
    });
    return el("li", {}, el("div", {}, el("a", { href: `/dashboard#ticket=${t.id}`, title: ELSEWHERE.challenge }, t.id), ` ${t.title}`,
      el("div", { class: "dim small" }, [t.questTitle, t.lane ? `the ${t.lane} channel` : "no channel", t.planned && `goes to ${t.planned} with the picks`].filter(Boolean).join(" · "))), pick);
  };
  const said = (words, bad) => { $("re-list-said").textContent = words; $("re-list-said").classList.toggle("error", !!bad); };

  /** the list from its start, or its next part */
  async function read(more = false) {
    const mine = ++turn;
    $("re-list-more").disabled = true;
    try {
      const r = await api("GET", `/api/challenges?${new URLSearchParams({ backlog: which, q: $("re-list-search").value, from: more ? shown : 0 })}`);
      if (mine !== turn) return;
      shown = (more ? shown : 0) + r.tickets.length;
      counted(r.backlogs);
      const rows = r.tickets.map(row);
      if (more) $("re-list-rows").append(...rows); else $("re-list-rows").replaceChildren(...rows);
      $("re-list-more").hidden = shown >= r.total;
      said(r.total ? plural(r.total, "ticket") : $("re-list-search").value ? "None found." : "Empty.");
    } finally { $("re-list-more").disabled = false; }
  }
  const tried = (p) => p.catch((e) => said(e.message, true));

  async function open(name) {
    which = name;
    $("re-list-title").textContent = name.toUpperCase();
    $("re-list-about").textContent = LISTS.find(([n]) => n === name)[1];
    $("re-list-search").value = ""; $("re-list-rows").replaceChildren(); $("re-list-more").hidden = true;
    said("Reading…");
    $("re-list").showModal();
    await tried((async () => { await saved(); cycles = (await api("GET", "/api/goals")).cycles; await read(); })());
  }
  let wait;
  $("re-list-search").addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(() => tried(read()), 250); });
  $("re-list-more").addEventListener("click", () => tried(read(true)));
  $("re-list-close").addEventListener("click", () => $("re-list").close());
  return { count };
}
