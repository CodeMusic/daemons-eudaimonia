// DRIVE (d-Suite stage 4.2, src/drive.ts): the folders, a folder's files and docs side by side, putting a file in, and
// RECENTLY DELETED. The files themselves are on THE HOARD, as MANIFOLD's. Every word DRAFT.
import { $, api, ago, el } from "./ui.js";
import { forGuests, known, shareBox, tabOf, TABS, tabs, whose } from "./share.js";

const size = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n >= 1e3 ? `${Math.round(n / 1e3)} KB` : `${n} B`);

async function upload(folder, input) {
  for (const f of input.files) {
    const q = new URLSearchParams({ name: f.name, folder: Object.values(TABS).includes(folder) ? "" : folder, mime: f.type || "application/octet-stream" });
    const r = await fetch(`/api/workspace/drive/upload?${q}`, { method: "POST", body: f, headers: { "content-type": "application/octet-stream" } });
    if (!r.ok) alert((await r.json().catch(() => ({}))).error ?? `${f.name} was not put in.`);
  }
  route();
}

async function drive(tab) {
  const [v, org] = await Promise.all([api("GET", "/api/workspace/drive"), known()]);
  const on = tab === "everything" && !org.admin ? "yours" : tab, count = (name) => v.folders.find((f) => f.name === name)?.count ?? 0;
  const inside = await contents(TABS[on]);
  $("ws-drive").replaceChildren(el("h2", {}, "DRIVE"),
    v.kept ? "" : el("p", { class: "dim" }, "Files wait for THE HOARD's MANIFOLD key; docs are here already."),
    tabs("drive", on, Object.fromEntries(Object.entries(TABS).map(([id, name]) => [id, count(name)]))), ...inside,
    el("h3", {}, "FOLDERS"),
    el("div", { class: "ws-folders" }, ...v.folders.filter((f) => !Object.values(TABS).includes(f.name)).map((f) => el("a", { class: "ws-folder", href: `#drive=${encodeURIComponent(f.name)}` },
      el("strong", {}, f.name), el("span", { class: "dim" }, String(f.count))))));
}

async function folder(name) {
  await known();
  const inside = await contents(name);
  $("ws-drive").replaceChildren(el("p", {}, el("a", { href: "#drive" }, "← DRIVE")), el("h2", {}, name), ...inside);
}

/** a folder's docs and files, or a tab's */
async function contents(name) {
  const deleted = name === "RECENTLY DELETED";
  const v = await api("GET", `/api/workspace/drive?folder=${encodeURIComponent(name)}`);
  const pick = el("input", { type: "file", multiple: true, class: "ws-pick", "aria-label": "Files to put in", onchange: (ev) => upload(name, ev.target) });
  const rows = [
    ...v.docs.map((d) => el("li", {}, "📄 ", el("a", { href: `#doc=${d.handle}` }, el("strong", {}, d.title)), " ", el("span", { class: "dim" }, `${d.handle} · ${whose(d)} · ${ago(d.made)}`))),
    ...v.files.map((f) => el("li", {}, "🗂️ ",
      deleted ? el("strong", {}, f.name) : el("a", { href: `/api/workspace/drive/${f.handle}/open` }, el("strong", {}, f.name)), " ",
      el("span", { class: "dim" }, `${f.kept ? "MADE" : size(f.size)} · ${whose(f)} · ${ago(f.made)}`), " ",
      f.share && !deleted ? el("button", { class: "link", onclick: () => shareBox({ title: f.name, maker: f.maker, share: f.share, edits: false,
        save: async (next) => { await api("POST", `/api/workspace/drive/${f.handle}`, { do: "share", share: next }); route(); } }).catch((e) => alert(e.message)) }, "SHARE") : "", " ",
      f.guests && !deleted ? forGuests(f, route, true) : "", " ",
      f.mine && !deleted ? el("button", { class: "link", onclick: () => confirm(`Put ${f.name} in RECENTLY DELETED?`) && api("POST", `/api/workspace/drive/${f.handle}`, { do: "remove" }).then(route).catch((e) => alert(e.message)) }, "REMOVE") : "",
      deleted ? el("button", { class: "link", onclick: () => api("POST", `/api/workspace/drive/${f.handle}`, { do: "restore" }).then(route).catch((e) => alert(e.message)) }, "RESTORE") : "")),
  ];
  return [
    deleted ? el("p", { class: "dim" }, "Put away, and kept: RESTORE brings one back.") : el("label", { class: "ws-put" }, "PUT FILES IN ", pick),
    rows.length ? el("ul", { class: "ws-list" }, ...rows) : el("p", { class: "dim" }, "Nothing here yet.")];
}

export async function route() {
  const m = /^#drive(?:=(.+))?$/.exec(location.hash);
  if (!m) return;
  const tab = m[1] && !Object.hasOwn(TABS, m[1]) ? null : tabOf("drive");
  return tab ? drive(tab) : folder(decodeURIComponent(m[1]));
}
