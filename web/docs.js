// DOCS (d-Suite stage 3, src/docs.ts): the list and the editor, inside THE MANIFOLD WORKSPACE (#docs, #doc=DOC-n). One
// editor a block: focusing a block holds it, typing renews the hold and saves, leaving it lets it go. Someone who may not
// edit SUGGESTS instead; a suggestion is ACCEPTED or DECLINED side by side with the words it would replace. Every word DRAFT.
import { $, api, ago, el } from "./ui.js";
import { forGuests, known, shareBox, shelf, tabOf } from "./share.js";

const TYPES = ["heading", "paragraph", "list", "quote", "table", "picture", "ticket", "daemon"];
const who = (actor) => String(actor).replace(/^\w+:/, "");
let doc = null, typing = null, timer = 0, poll = 0;

async function list(tab) {
  clearInterval(poll); doc = null;
  const [{ docs }] = await Promise.all([api("GET", "/api/workspace/docs"), known()]);
  const title = el("input", { type: "text", placeholder: "A new doc's title", "aria-label": "Title", maxlength: "200" });
  $("ws-docs").replaceChildren(
    el("form", { class: "ws-new", onsubmit: async (ev) => {
      ev.preventDefault();
      if (!title.value.trim()) return;
      const { handle } = await api("POST", "/api/workspace/docs", { title: title.value.trim(), blocks: [{ type: "paragraph", text: "" }] });
      location.hash = `#doc=${handle}`;
    } }, title, el("button", { class: "primary" }, "NEW DOC")),
    ...shelf("docs", tab, docs, { icon: "📄 ", href: (d) => `#doc=${d.handle}` }));
}

const act = (body) => api("POST", `/api/workspace/docs/${doc.handle}`, body);

function block(b, i) {
  const mine = b.held && typing === b.id, other = b.held && !mine;
  const area = el("textarea", { class: `ws-block ws-${b.type}`, rows: String(Math.max(2, b.text.split("\n").length)), "aria-label": `${b.type} ${i + 1}`,
                                ...(doc.may.edit ? {} : { readonly: true }), ...(other ? { readonly: true } : {}) });
  area.value = b.text;
  if (doc.may.edit && !other) {
    area.addEventListener("focus", () => { typing = b.id; act({ do: "hold", block: b.id }).catch((e) => { typing = null; area.readOnly = true; alert(e.message); }); });
    area.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => act({ do: "edit", block: b.id, text: area.value }).catch((e) => alert(e.message)), 700); });
    area.addEventListener("blur", () => { clearTimeout(timer);
      act({ do: "edit", block: b.id, text: area.value }).then(() => act({ do: "release", block: b.id })).then(draw).catch(() => {}).finally(() => { typing = null; }); });
  }
  const type = el("select", { "aria-label": "Kind of block", ...(doc.may.edit ? {} : { disabled: true }), onchange: (ev) => act({ do: "edit", block: b.id, type: ev.target.value }).then(draw) },
    ...TYPES.map((t) => el("option", { value: t, ...(t === b.type ? { selected: true } : {}) }, t)));
  const tools = el("p", { class: "ws-tools" }, type,
    other ? el("span", { class: "dim" }, `${who(b.held.by)} is writing here`) : "",
    doc.may.edit ? el("button", { class: "link", onclick: () => act({ do: "add", after: b.id, type: "paragraph", text: "" }).then(load) }, "+ BLOCK BELOW") : "",
    doc.may.edit ? el("button", { class: "link", onclick: () => confirm("Remove this block?") && act({ do: "remove", block: b.id }).then(load).catch((e) => alert(e.message)) }, "REMOVE") : "",
    el("button", { class: "link", onclick: () => suggest(b) }, "SUGGEST"),
    el("button", { class: "link", onclick: () => comment(b) }, "COMMENT"));
  const sug = b.suggestions.map((s) => el("div", { class: "ws-sug" },
    el("p", { class: "dim" }, `${who(s.by)} suggests, ${ago(s.at)}:`),
    el("div", { class: "ws-side" }, el("div", {}, el("small", { class: "dim" }, "ORIGINAL"), el("p", {}, b.text || "(empty)")),
                                    el("div", {}, el("small", { class: "dim" }, "SUGGESTED"), el("p", {}, s.text))),
    doc.may.edit ? el("p", {}, el("button", { class: "primary", onclick: () => act({ do: "accept", suggestion: s.id }).then(load).catch((e) => alert(e.message)) }, "ACCEPT"), " ",
                               el("button", { onclick: () => act({ do: "decline", suggestion: s.id }).then(load) }, "DECLINE")) : ""));
  const notes = b.comments.map((c) => el("p", { class: "ws-comment" }, el("strong", {}, who(c.by)), " ", c.text, " ", el("span", { class: "dim" }, ago(c.at))));
  return el("section", { class: "ws-b", "data-id": b.id }, area, tools, ...sug, ...notes);
}

async function suggest(b) {
  const text = prompt("Your words for this block. They count once someone who edits it accepts them.", b.text);
  if (text != null && text !== b.text) { await act({ do: "suggest", block: b.id, text }).catch((e) => alert(e.message)); load(); }
}
async function comment(b) {
  const text = prompt("Your comment on this block:");
  if (text?.trim()) { await act({ do: "comment", block: b.id, text }).catch((e) => alert(e.message)); load(); }
}

const share = () => shareBox({ title: doc.title, maker: doc.maker, share: doc.share, save: async (next) => { await act({ do: "share", share: next }); load(); } }).catch((e) => alert(e.message));

async function history() {
  const { history: h } = await api("GET", `/api/workspace/docs/${doc.handle}/history`);
  const d = el("dialog", { class: "ws-dialog" }, el("h2", {}, "HISTORY"),
    el("ul", { class: "ws-list" }, ...h.map((x) => el("li", {}, el("strong", {}, who(x.by)), ` ${x.what} `, el("span", { class: "dim" }, ago(x.at))))),
    el("form", { method: "dialog" }, el("button", {}, "CLOSE")));
  d.addEventListener("close", () => d.remove());
  document.body.append(d); d.showModal();
}

function draw() {
  if (!doc) return;
  const keep = typing && document.activeElement?.closest(".ws-b")?.dataset.id === typing ? document.activeElement : null;
  if (keep) return;   // never redraw under someone typing
  $("ws-docs").replaceChildren(
    el("p", {}, el("a", { href: "#docs" }, "← DOCS")),
    el("h2", { class: "ws-title" }, doc.title, " ", el("span", { class: "dim" }, doc.handle)),
    el("p", { class: "ws-tools" },
      el("span", { class: "dim" }, `by ${who(doc.maker)}${doc.folder ? ", in " + doc.folder : ""}${doc.may.edit ? "" : ". You may suggest and comment."}`),
      doc.may.share ? el("button", { class: "link", onclick: share }, "SHARE") : "",
      el("button", { class: "link", onclick: history }, "HISTORY")),
    forGuests(doc, load),
    ...doc.blocks.map(block),
    doc.may.edit ? el("p", {}, el("button", { onclick: () => act({ do: "add", type: "paragraph", text: "" }).then(load) }, "+ BLOCK")) : "");
}

async function load() {
  const h = /^#doc=(DOC-\d+)$/.exec(location.hash)?.[1];
  if (!h) return;
  try { ({ doc } = await api("GET", `/api/workspace/docs/${h}`)); draw(); }
  catch (e) { $("ws-docs").replaceChildren(el("p", { class: "error" }, e.message), el("p", {}, el("a", { href: "#docs" }, "← DOCS"))); }
}

export async function route() {
  const tab = tabOf("docs"), on = tab || location.hash.startsWith("#doc=");
  if (!on) { clearInterval(poll); return; }
  if (tab) return list(tab);
  await load();
  clearInterval(poll);
  poll = setInterval(() => { if (document.visibilityState === "visible" && !typing) load(); }, 5000);
}
