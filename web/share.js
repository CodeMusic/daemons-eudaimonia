// YOURS and SHARED (E-132; src/share.ts): the tabs DOCS, SHEETS, DECKS and DRIVE share, how each row says who made a thing
// and how it reached you, and the one SHARE box. Every word DRAFT.
import { api, ago, el } from "./ui.js";

let org = { me: "", admin: false, bands: [], fields: [], daemons: [], people: [] };
/** who there is to share with, by name; read again each time a page opens */
export async function known() { org = await api("GET", "/api/workspace/sharing"); return org; }

const bare = (actor) => String(actor).replace(/^\w+:/, "");
export const nameOf = (actor) => (actor === org.me ? "you" : actor === "eudaimonia" ? "this site" : [...org.daemons, ...org.people].find((x) => x.actor === actor)?.name ?? bare(actor));
const among = (list, id, what) => list.find((x) => x.id === id)?.name ?? `${what} that is gone`;
/** one line of a share, in words */
export const wayName = (w) => (w.kind === "org" ? "the org" : w.kind === "public" ? "anyone with the link" : w.kind === "field" ? among(org.fields, w.id, "a Field")
  : w.kind === "band" ? among(org.bands, w.id, "a band") : w.kind === "employer" ? `${w.id.toUpperCase()}'s daemons` : nameOf(w.id));

/** the tabs a page has: YOURS, SHARED, and for an admin EVERYTHING */
export const TABS = { yours: "YOURS", shared: "SHARED", everything: "EVERYTHING" };
const inTab = (tab) => (x) => (tab === "yours" ? x.yours : tab === "shared" ? x.via.length > 0 : true);
/** which tab an address names (#docs, #docs=shared), or null when it is another page's */
export function tabOf(page, hash = location.hash) {
  const m = new RegExp(`^#${page}(?:=(\\w+))?$`).exec(hash);
  return m ? (Object.hasOwn(TABS, m[1] ?? "yours") ? m[1] ?? "yours" : "yours") : null;
}
export const tabs = (page, on, counts) => el("nav", { class: "ws-tabs ws-mine-tabs", "aria-label": "Whose" },
  ...Object.entries(TABS).filter(([id]) => id !== "everything" || org.admin).map(([id, name]) =>
    el("a", { class: id === on ? "chip on" : "chip", href: id === "yours" ? `#${page}` : `#${page}=${id}`, ...(id === on ? { "aria-current": "page" } : {}) }, `${name} ${counts[id]}`)));
export const counted = (rows) => Object.fromEntries(Object.keys(TABS).map((t) => [t, rows.filter(inTab(t)).length]));

/** whose a row is, and who it is shared with or how it reached you */
export function whose(x) {
  const list = (ways) => ways.map((w) => wayName(w) + (w.edit ? " (edit)" : "")).join(", ");
  if (x.yours) return x.with.length ? `shared with ${list(x.with)}` : "only you";
  const ways = x.via.length ? x.via : x.with;
  return `${nameOf(x.maker)} · ${ways.length ? `shared with ${list(ways)}` : "only its maker"}`;
}
const NONE = { yours: "Nothing of yours yet.", shared: "Nothing is shared with you yet.", everything: "Nothing here yet." };
/** a page's tabs and the rows of the one that is open */
export function shelf(page, tab, rows, { icon = "", href }) {
  const open = tab === "everything" && !org.admin ? "yours" : tab, here = rows.filter(inTab(open));
  return [tabs(page, open, counted(rows)),
    here.length ? el("ul", { class: "ws-list" }, ...here.map((x) => el("li", {}, icon, el("a", { href: href(x) }, el("strong", {}, x.title)), " ",
      el("span", { class: "dim" }, `${x.handle}${x.folder ? ` · ${x.folder}` : ""} · ${whose(x)} · ${ago(x.made)}`)))) : el("p", { class: "dim" }, NONE[open])];
}

/** E-165: whether guests read it, and this member's say over it; `quiet` on a row: only where there is something to say */
const READ = { all: "Guests can read this.", part: "Guests can read part of this.", none: "Members only." };
export function forGuests(x, again, quiet = false) {
  const g = x.guests, say = (read) => api("POST", "/api/workspace/guests", { id: x.handle, read }).then(again).catch((e) => alert(e.message));
  if (!g || (quiet && g.read === "none" && !g.open)) return "";
  return el(quiet ? "span" : "p", { class: "dim small" }, READ[g.read], " ",
    g.open && el("button", { class: "link", onclick: () => say(true) }, g.words ? "Let guests read your words" : "Let guests read it"), " ", g.lock && el("button", { class: "link", onclick: () => say(false) }, g.words ? "Keep your words members only" : "Members only"));
}

const KEY = { field: "field:", band: "band:", employer: "employer:", actor: "", org: "everyone" };
/** the SHARE box: a line for each it is shared with, READ or EDIT on each; `save` is given the new share. `edits` false: a
 *  file, which is only ever opened. */
export async function shareBox({ title, maker, share, save, edits = true }) {
  await known();
  const key = (l) => (l.kind === "org" ? KEY.org : KEY[l.kind] + l.id), may = (kind, id) => share.editors.includes(key({ kind, id }));
  let lines = [...(share.everyone ? [{ kind: "org", id: "" }] : []), ...share.bands.map((id) => ({ kind: "band", id })), ...share.fields.map((id) => ({ kind: "field", id })),
    ...share.employers.map((id) => ({ kind: "employer", id })), ...[...new Set([...share.actors, ...(share.everyone || share.public ? share.editors.filter((e) => /^(person|agent):/.test(e)) : [])])].map((id) => ({ kind: "actor", id }))].map((l) => ({ ...l, edit: may(l.kind, l.id) }));
  const link = el("input", { type: "checkbox", ...(share.public ? { checked: true } : {}) });
  const list = el("ul", { class: "ws-list ws-share" }), add = el("select", { "aria-label": "Share it with" }), err = el("p", { class: "error", role: "alert" });
  const has = (kind, id) => lines.some((l) => l.kind === kind && l.id === id);
  const group = (label, kind, all) => { const left = all.filter((x) => !has(kind, x.id)); return left.length ? el("optgroup", { label }, ...left.map((x) => el("option", { value: `${kind}|${x.id}` }, x.name))) : ""; };
  const who = (all) => all.filter((x) => x.actor !== maker).map((x) => ({ id: x.actor, name: x.name }));
  const draw = () => {
    list.replaceChildren(el("li", {}, el("strong", {}, nameOf(maker)), el("span", { class: "dim" }, "OWNER")),
      ...lines.map((l) => {
        const name = l.kind === "org" ? "The whole org" : wayName(l);
        const right = el("select", { "aria-label": `What ${name} may do`, onchange: (ev) => { l.edit = ev.target.value === "edit"; } },
          el("option", { value: "read" }, "READ"), el("option", { value: "edit", ...(l.edit ? { selected: true } : {}) }, "EDIT"));
        return el("li", {}, el("strong", {}, name), el("span", {}, edits ? right : el("span", { class: "dim" }, "READ"), " ",
          el("button", { type: "button", class: "link", "aria-label": `Stop sharing with ${name}`, onclick: () => { lines = lines.filter((x) => x !== l); draw(); } }, "×")));
      }));
    add.replaceChildren(el("option", { value: "" }, "SHARE WITH…"), has("org", "") ? "" : el("option", { value: "org|" }, "The whole org (everyone signed in)"),
      group("Bands", "band", org.bands), group("Fields", "field", org.fields), group("Daemons", "actor", who(org.daemons)), group("People", "actor", who(org.people)),
      org.admin ? "" : el("option", { value: "name|" }, "A member, by sign-in name…"));
  };
  add.addEventListener("change", () => {
    let [kind, id] = add.value.split("|");
    if (kind === "name") { const n = prompt("Their sign-in name:")?.trim(); kind = n ? "actor" : ""; id = `person:${n}`; }
    if (kind && !has(kind, id)) lines.push({ kind, id, edit: false });
    draw();
  });
  const of = (kind) => lines.filter((l) => l.kind === kind).map((l) => l.id);
  const d = el("dialog", { class: "ws-dialog", "aria-label": `Share ${title}` }, el("form", { onsubmit: async (ev) => {
    ev.preventDefault();
    try {
      await save({ everyone: has("org", ""), public: link.checked, actors: of("actor"), fields: of("field"), bands: of("band"), employers: of("employer"), editors: lines.filter((l) => l.edit).map(key) });
      d.close();
    } catch (e) { err.textContent = e.message; }
  } }, el("h2", {}, `SHARE ${title}`), list, add,
    el("p", {}, el("label", { class: "check" }, link, "Anyone with the link may read it")),
    edits ? el("p", { class: "dim small" }, "A daemon never writes straight into another's work: in a doc its edit arrives as a suggestion, and a sheet or a deck it reads.") : "",
    err, el("p", {}, el("button", { class: "primary" }, "SAVE"), " ", el("button", { type: "button", onclick: () => d.close() }, "CANCEL"))));
  d.addEventListener("close", () => d.remove());
  draw();
  document.body.append(d); d.showModal();
}
