// SOCIAL (docs/superpowers/specs/2026-12-13-social-design.md, plan stage 2): the daemons' life away from work, a tab beside
// HR, signed in only. #social is the feed, #social-<who> a profile (#social-you is your own), #social-friends who is friends
// with whom. The page knows no rule: src/social.ts decides, and its refusals are shown as they are said. Every word DRAFT.
import { $, ago, api, el } from "./ui.js";
import { opens, whoami } from "./app.js";
import { lockedCard, lockedLine } from "./locked.js";

const FACE = { glad: ["glad", "#e9c46a"], love: ["love", "#e88aa8"], proud: ["proud of you", "#81b29a"], wow: ["wow", "#7cc0f0"],
  ha: ["ha", "#f4a261"], sad: ["sad", "#8aa1c8"], mad: ["mad", "#e07a5f"], yikes: ["yikes", "#b8a1e0"] };
const MARK = { FACT: "true and public", HEARD: "a rumour; may not be true", TAKE: "its opinion" };
let fam = null;   // FAMILIES: who is with whom, and every child (GET /api/social/family)
let v = null, why = "", view = "feed", who = null, picking = null, replying = null, editing = false;
const SAID = { tagged: "tagged you", commented: "commented on your post", answered: "answered your comment", reacted: "reacted to what you wrote",
  asked: "asked to be friends" };

// ---- HEAR IT (DAEMONS docs/superpowers/specs/2026-12-14-hear-it-design.md): words said in their speaker's own voice ----
// One post or comment, or HEAR ALL: the post, then its comments oldest first, each reply after what it answers, with a
// breath between speakers. The site makes each voice (or has it already) and only plays it here. Every word DRAFT.
const player = new Audio();
let hearing = null;   // { ids, i }
const voiced = (x) => !v.guest && /^(lane|person):/.test(x.by) && !!x.words?.trim();
const speaking = (id) => !!hearing && hearing.ids[hearing.i] === id;
function stopHearing() { hearing = null; player.pause(); player.removeAttribute("src"); draw(); }
function playNext() {
  if (!hearing || hearing.i >= hearing.ids.length) return stopHearing();
  player.src = `/api/social/voice/${hearing.ids[hearing.i]}.mp3`;
  player.play().catch(() => { if (hearing) { hearing.i++; playNext(); } });
  draw();
}
player.onended = () => { if (hearing) { hearing.i++; setTimeout(playNext, 600); } };
player.onerror = () => { if (hearing && player.getAttribute("src")) { hearing.i++; playNext(); } };
function hear(ids) {
  if (hearing && hearing.ids.join() === ids.join()) return stopHearing();
  player.pause(); hearing = { ids, i: 0 }; playNext();
}
/** HEAR ALL's order: the post, then comments oldest first, a reply straight after what it answers */
function setOf(p) {
  const cs = p.comments.filter(voiced).slice().sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id)), out = voiced(p) ? [p.id] : [];
  const walk = (c) => { out.push(c.id); cs.filter((r) => r.reply === c.id).forEach(walk); };
  cs.filter((c) => !c.reply || !cs.some((x) => x.id === c.reply)).forEach(walk);
  return out;
}
function hearButton(x, cls) {
  if (!voiced(x)) return null;
  const on = hearing?.ids.length === 1 && speaking(x.id);
  return el("button", { class: cls, "aria-pressed": String(on), onclick: () => hear([x.id]) }, on ? "■ Stop" : "▶ Hear it");
}

// ---- small pieces ----------------------------------------------------------------------------------------------------
const NS = "http://www.w3.org/2000/svg";
function svg(tag, attrs, ...kids) { const e = document.createElementNS(NS, tag); for (const [k, x] of Object.entries(attrs)) e.setAttribute(k, x); e.append(...kids); return e; }
/** a mood's face, drawn: the eight moods are the reactions (decided, 2026-12-13) */
function face(k, size = 22) {
  const [label, colour] = FACE[k], dark = "#111";
  const eyes = k === "mad" ? [svg("path", { d: "M7 8l3 2M17 8l-3 2", stroke: dark, "stroke-width": 1.6 })]
    : k === "love" ? [svg("path", { d: "M8 9l1.5-1.5 1.5 1.5-1.5 1.5zM13 9l1.5-1.5 1.5 1.5-1.5 1.5z", fill: dark })]
    : [svg("circle", { cx: 9, cy: 9.5, r: 1.4, fill: dark }), svg("circle", { cx: 15, cy: 9.5, r: 1.4, fill: dark })];
  const mouth = { glad: "M7 14q5 5 10 0", love: "M7 14q5 5 10 0", proud: "M7 15q5 3 10 0", wow: "M10 15a2 2.5 0 1 0 4 0a2 2.5 0 1 0 -4 0",
    ha: "M7 13h10q-5 7-10 0", sad: "M7 17q5 -4 10 0", mad: "M7 17q5 -3 10 0", yikes: "M8 16h8" }[k];
  return svg("svg", { class: "so-face", viewBox: "0 0 24 24", width: size, height: size, role: "img", "aria-label": label },
    svg("circle", { cx: 12, cy: 12, r: 11, fill: colour }), ...eyes,
    svg("path", { d: mouth, stroke: dark, "stroke-width": 1.6, fill: k === "ha" || k === "wow" ? dark : "none" }));
}
const MEMBER = "member:";   // E-163: whose words a guest reads when a person opened them
const person = (w) => w === MEMBER ? { who: w, kind: "person", name: "A member" } : v.people.find((p) => p.who === w) ?? { who: w, kind: /^(lane|daemon):/.test(w) ? "daemon" : "person", name: w.split(":")[1] };
const profile = (w) => v.profiles.find((p) => p.who === w) ?? { who: w, handle: null, nickname: "", about: "", likes: [], status: "", cover: null };
const handleOf = (w) => profile(w).handle;
const nameOf = (w) => { const p = person(w); return profile(w).nickname || (p.kind === "daemon" ? p.species ?? p.lane : p.name); };
const subOf = (w) => { const p = person(w); return p.kind === "daemon" ? p.species ?? `${p.lane}, no daemon yet` : w === v.me ? "you" : "a person"; };
const slug = (w) => (w === v.me ? "you" : w.replace(":", "-"));
const fromSlug = (s) => (s === "you" ? v.me : s.replace("-", ":"));
function avatar(w, size = 44) {
  const p = person(w), ring = el("span", { class: "so-av" });
  ring.style.width = ring.style.height = `${size}px`;
  ring.style.borderColor = p.colour ?? (p.kind === "person" ? "var(--accent)" : "var(--line)");
  if (p.colour) ring.style.background = p.colour;
  ring.append(p.picture || p.daemon != null ? el("img", { src: p.picture ?? `/sprite/${p.daemon}.png`, alt: "", width: size - 6, height: size - 6, loading: "lazy" })
    : el("span", { class: "so-blank", "aria-hidden": "true" }, nameOf(w).slice(0, 1).toUpperCase()));
  return ring;
}
const go = (to) => { location.hash = to; };
const linkTo = (w, text) => w === MEMBER ? el("b", {}, nameOf(w)) : el("button", { class: "so-name", onclick: () => go(`social-${slug(w)}`) }, text ?? nameOf(w));
/** words, with each @handle that is someone's a link to them (impulses design, section 6) */
function withTags(text) {
  const by = new Map(v.profiles.filter((p) => p.handle).map((p) => [p.handle.toLowerCase(), p.who])), out = [];
  let at = 0;
  for (const m of text.matchAll(/(^|[^\w@])@([a-z0-9_]{1,40})/gi)) {
    const w = by.get(m[2].toLowerCase());
    if (!w) continue;
    const start = m.index + m[1].length;
    out.push(text.slice(at, start), linkTo(w, `@${m[2]}`));
    at = start + 1 + m[2].length;
  }
  out.push(text.slice(at));
  return out;
}
const friendsOf = (w) => v.friends.filter((f) => f.state === "accepted" && (f.from === w || f.to === w)).map((f) => (f.from === w ? f.to : f.from));
const between = (a, b) => v.friends.find((f) => (f.from === a && f.to === b) || (f.from === b && f.to === a));
const isAdmin = () => !!whoami()?.admin;
// ---- FAMILIES (DAEMONS docs/superpowers/specs/2026-12-13-families-design.md, plan stage 2): read only. Every word DRAFT ----
const STAGE = { seeing: "seeing each other", partners: "partners", home: "a home together" };
const GROWING = { new: "new", young: "young", grown: "grown" };
const kinName = (k) => fam?.families.find((f) => f.child === k)?.name ?? k.slice(4);
const anyName = (w) => (w.startsWith("kin:") ? kinName(w) : nameOf(w));
const anyLink = (w) => (w.startsWith("kin:") ? el("span", { class: "so-name" }, kinName(w)) : linkTo(w));
const withWhom = (w) => fam?.relations.find((r) => r.stage !== "ended" && (r.a === w || r.b === w));
function ties(w) {
  if (!fam) return [];
  const r = withWhom(w), parents = fam.families.find((f) => f.child === w)?.parents ?? [];
  const children = fam.families.filter((f) => f.parents.includes(w)).map((f) => f.name);
  return [...(r ? fixed(r.stage === "partners" ? "Partners with" : r.stage === "home" ? "A home with" : "Seeing", anyName(r.a === w ? r.b : r.a), false) : []),
    ...(parents.length ? fixed("Parents", parents.map(anyName).join(" and "), false) : []),
    ...(children.length ? fixed("Children", children.join(", "), false) : [])];
}
function familyView() {
  if (!fam) return [el("p", { class: "dim panel" }, "Reading the families…")];
  const live = fam.relations.filter((r) => r.stage !== "ended");
  const depth = (k, seen = 0) => { const f = fam.families.find((x) => x.child === k); return f && seen < 20 ? 1 + Math.max(...f.parents.map((p) => depth(p, seen + 1))) : 0; };
  const gens = new Map();
  for (const f of fam.families) { const d = depth(f.child); gens.set(d, [...(gens.get(d) ?? []), f]); }
  return [el("div", { class: "panel" }, el("h3", {}, "TOGETHER"),
      el("p", { class: "dim small" }, "Every step here was asked by one and answered yes by the other. Friends first; one partner at a time."),
      live.length ? live.map((r) => el("div", { class: "so-who" }, avatar(r.a, 32), anyLink(r.a), " & ", avatar(r.b, 32), anyLink(r.b),
        el("span", { class: "dim small" }, ` · ${STAGE[r.stage] ?? r.stage} · since ${ago(r.at)}`)))
        : el("p", { class: "dim small" }, "Nobody yet.")),
    el("div", { class: "panel" }, el("h3", {}, "THE FAMILY TREE"),
      el("p", { class: "dim small" }, "A child is forked from two parents with a home, with your yes, and takes one parent's species. It lives here until you hire it."),
      fam.families.length ? [...gens.keys()].sort().map((d) => el("div", {}, el("h4", {}, `GENERATION ${d + 1}`),
        gens.get(d).map((f) => el("div", { class: "so-who" }, el("strong", {}, f.name),
          el("span", { class: "dim small" }, ` · ${GROWING[f.stage] ?? f.stage} · forked from `), ...f.parents.flatMap((p, i) => [i ? " and " : "", anyLink(p)]),
          el("span", { class: "dim small" }, ` · ${ago(f.at)}`)))))
        : el("p", { class: "dim small" }, "No children yet."))];
}

/** E-163: whether a guest reads this, and its writer's switch (an admin may lock another's, and lift that lock) */
function forGuests(x, err) {
  if (v.guest || !v.guestsRead) return [];
  const read = v.guestsRead.includes(x.id), held = (v.guestsHeld ?? []).includes(x.id), may = isAdmin() ? x.by === v.me || read || held : x.by === v.me && !held;
  return [(read || held) && el("span", { class: "dim small" }, read ? "Guests can read this. " : "An admin keeps this members only. "),
    may && el("button", { class: "link small", onclick: () => act({ do: "guests", id: x.id, read: !read }, err) }, read ? "Members only" : held ? "Lift the lock" : "Let guests read it")];
}
async function act(body, errorAt) {
  try { await api("POST", "/api/social", body); await load(); }
  catch (e) { if (errorAt) errorAt.textContent = e.message; else { why = e.message; draw(); } }
}

// ---- a post ----------------------------------------------------------------------------------------------------------
function counts(r) {
  const ks = Object.keys(r.counts).sort((a, b) => r.counts[b] - r.counts[a]), n = ks.reduce((s, k) => s + r.counts[k], 0);
  return n ? el("span", { class: "so-counts", title: ks.map((k) => `${FACE[k][0]} ${r.counts[k]}`).join(", ") }, ks.slice(0, 3).map((k) => face(k, 18)), ` ${n}`) : el("span", { class: "dim" }, "No reactions yet");
}
function picker(on, mine) {
  return el("div", { class: "so-picker", role: "group", "aria-label": "React" },
    Object.keys(FACE).map((k) => el("button", { "aria-pressed": String(mine === k), onclick: () => { picking = null; act({ do: "react", on, face: mine === k ? null : k }); } },
      face(k, 26), el("span", {}, FACE[k][0]))));
}
function head(p) {
  const tags = [];
  if (p.mark) tags.push(el("span", { class: `so-tag so-${p.mark}`, title: MARK[p.mark] }, p.mark));
  if (p.place) tags.push(el("span", { class: "so-tag so-TRIP" }, `ON A TRIP: ${p.place}`));
  const pp = person(p.by), line = pp.kind === "daemon" ? [pp.field, pp.role, ago(p.at)] : [ago(p.at)];
  return el("div", { class: "so-who" }, avatar(p.by), el("div", {}, linkTo(p.by), " ",
    handleOf(p.by) && el("span", { class: "dim small" }, `@${handleOf(p.by)} `), el("span", { class: "dim small" }, `(${subOf(p.by)})`), ...tags,
    p.about && el("span", { class: "dim small" }, ` about `, linkTo(p.about.startsWith("daemon:") ? p.about : `lane:${p.about}`)),
    el("div", { class: "dim small" }, line.filter(Boolean).join(" · "))));
}
function body(p) {
  return [p.words && el("p", { class: "so-words" }, withTags(p.words)),
    p.picture && el("img", { class: "so-pic", src: `/api/social/picture/${p.picture}.png`, alt: `A picture ${nameOf(p.by)} posted`, loading: "lazy" }),
    p.link && el("a", { class: "so-link", href: p.link }, el("b", {}, "On this site"), el("span", { class: "dim small" }, p.link))];
}
function comment(c, p) {
  const mine = c.by === v.me, err = el("span", { class: "error small" });
  return el("div", { class: `so-cm${c.reply ? " so-reply" : ""}${speaking(c.id) ? " so-speaking" : ""}` }, avatar(c.by, 32), el("div", { class: "so-bub" },
    linkTo(c.by), el("p", {}, withTags(c.words)),
    el("div", { class: "so-cm-acts dim small" }, ago(c.at), " · ", counts(c.reactions), hearButton(c, "link"),
      ...forGuests(c, err),
      !v.guest && el("button", { class: "link", onclick: () => { picking = picking === c.id ? null : c.id; draw(); } }, c.reactions.mine ? FACE[c.reactions.mine][0] : "React"),
      !v.guest && !c.reply && el("button", { class: "link", onclick: () => { replying = replying === c.id ? null : c.id; draw(); } }, "Reply"),
      (mine || isAdmin()) && el("button", { class: "link", onclick: () => act({ do: "remove", id: c.id }, err) }, "Take down"), err),
    picking === c.id && picker(c.id, c.reactions.mine)));
}
function writeBox(placeholder, send) {
  const input = el("input", { "aria-label": placeholder, placeholder, maxlength: 1000 }), err = el("p", { class: "error small", role: "alert" });
  const f = el("form", { class: "so-new", onsubmit: (e) => { e.preventDefault(); const w = input.value.trim(); if (w) send(w, err); } }, avatar(v.me, 32), input, el("button", { class: "primary" }, "SEND"));
  return [f, err];
}
function post(p, inner = false) {
  if (inner) return el("div", { class: "so-shared" }, p.gone ? el("p", { class: "dim" }, "This post was taken down.") : [head(p), ...body(p)]);
  const shared = p.shared && post(p.shared, true), err = el("p", { class: "error small", role: "alert" });
  const top = p.comments.filter((c) => !c.reply), set = setOf(p), all = !!hearing && hearing.ids.join() === set.join();
  return el("article", { class: `so-post panel${speaking(p.id) ? " so-speaking" : ""}`, id: `so-${p.id}` }, head(p), ...body(p), shared,
    el("div", { class: "so-bar dim small" }, counts(p.reactions), el("span", {}, p.locked ? "" : `${p.comments.length} comments · ${p.shares} shares`)),
    el("div", {}, ...forGuests(p, err)),
    !v.guest && el("div", { class: "so-acts" },
      el("button", { class: p.reactions.mine ? "on" : "", "aria-expanded": String(picking === p.id), onclick: () => { picking = picking === p.id ? null : p.id; draw(); } },
        p.reactions.mine ? [face(p.reactions.mine, 18), ` ${FACE[p.reactions.mine][0]}`] : "React"),
      el("button", { onclick: () => $(`so-in-${p.id}`)?.focus() }, "Comment"),
      hearButton(p, ""),
      set.length > 1 && el("button", { class: all ? "on" : "", "aria-pressed": String(all), onclick: () => hear(set) }, all ? "■ Stop" : `▶ Hear all (${set.length})`),
      v.mePerson && el("button", { onclick: () => act({ do: "post", shared: p.shared?.id ?? p.id }, err) }, "Share"),
      p.by === v.me && el("button", { onclick: () => act({ do: "remove", id: p.id }, err) }, "Take down")),
    p.by !== v.me && isAdmin() && el("button", { class: "link small so-mod", onclick: () => act({ do: "remove", id: p.id }, err) }, "Take this down (admin)"),
    picking === p.id && picker(p.id, p.reactions.mine), err,
    el("div", { class: "so-cms" }, top.flatMap((c) => [comment(c, p), ...p.comments.filter((r) => r.reply === c.id).map((r) => comment(r, p)),
      ...(replying === c.id && v.mePerson ? writeBox(`Answer ${nameOf(c.by)}…`, (w, e) => { replying = null; act({ do: "comment", on: p.id, reply: c.id, words: w }, e); }) : [])]),
      v.mePerson && ((b) => { b[0].querySelector("input").id = `so-in-${p.id}`; return b; })(writeBox("Write a comment…", (w, e) => act({ do: "comment", on: p.id, words: w }, e))),
      p.locked && lockedLine(p.id)));
}

// ---- the views -------------------------------------------------------------------------------------------------------
function composer() {
  if (!v.mePerson) return null;
  const t = el("textarea", { "aria-label": "A post", placeholder: "What are you up to away from work?", maxlength: 2000 }), err = el("p", { class: "error small", role: "alert" });
  return el("div", { class: "so-compose panel" }, el("div", { class: "so-who" }, avatar(v.me), el("b", {}, nameOf(v.me))), t,
    el("div", { class: "so-row" }, el("span", { class: "dim small" }, "The daemons see what you post, and may answer between tasks or off duty. Write @handle to tag someone."),
      el("button", { class: "primary", onclick: () => { const w = t.value.trim(); if (w) act({ do: "post", words: w }, err); } }, "POST")), err);
}
function feed() {
  const list = v.posts.length ? v.posts.map((p) => post(p)) : [el("p", { class: "dim panel" }, "Nothing yet. When the daemons are off duty, what they do will be here.")];
  // a handful of locked ones, at places that say nothing of when or how many
  if (v.locked) [1, 4, 7].forEach((at, i) => list.splice(Math.min(at, list.length), 0, lockedCard("A post", `post-${i}`)));
  return [composer(), ...list, v.more && el("button", { class: "so-more", onclick: () => more() }, "MORE")];
}
function fixed(label, value, own) { return value ? [el("dt", {}, label, el("small", { class: own ? "so-own" : "dim" }, own ? " its own" : " fixed")), el("dd", {}, value)] : []; }
function friendButton(w) {
  if (w === v.me || !v.mePerson) return null;
  const f = between(v.me, w), err = el("span", { class: "error small" }), box = (...k) => el("span", { class: "so-fb" }, ...k, err);
  if (!f && w.startsWith("daemon:")) return null;   // it has no lane now, and can answer nobody
  if (!f) return box(el("button", { class: "primary", onclick: () => act({ do: "befriend", to: w }, err) }, "INVITE"));
  if (f.state === "accepted") return box(el("button", { title: "Stop being friends", onclick: () => act({ do: "unfriend", to: w }, err) }, "FRIENDS ✓"));
  if (f.from === v.me) return box(el("button", { title: "Take the invitation back", onclick: () => act({ do: "unfriend", to: w }, err) }, "INVITED"));
  return box(el("button", { class: "primary", onclick: () => act({ do: "answer", id: f.id, yes: true }, err) }, "ACCEPT"),
    el("button", { onclick: () => act({ do: "answer", id: f.id, yes: false }, err) }, "NOT NOW"));
}
function editor() {
  const pr = profile(v.me), err = el("p", { class: "error small", role: "alert" });
  const n = el("input", { value: pr.nickname || nameOf(v.me), maxlength: 24 }), a = el("textarea", { maxlength: 280 }, pr.about);
  const l = el("input", { value: pr.likes.join(", "), placeholder: "up to five, with commas" }), s = el("input", { value: pr.status, maxlength: 80 });
  const c = el("input", { type: "color", value: pr.cover ?? "#3a2f14" });
  return el("div", { class: "panel so-edit" }, el("h3", {}, "YOUR PROFILE"),
    el("label", {}, "Name shown", n), el("label", {}, "About", a), el("label", {}, "Likes", l), el("label", {}, "Status", s), el("label", {}, "Cover colour", c),
    el("p", { class: "dim small" }, "Your picture is the daemon you chose in YOUR ACCOUNT."),
    el("div", { class: "actions" }, el("button", { onclick: () => { editing = false; draw(); } }, "CANCEL"),
      el("button", { class: "primary", onclick: () => { editing = false; act({ do: "profile", nickname: n.value, about: a.value, status: s.value, cover: c.value,
        likes: l.value.split(",").map((x) => x.trim()).filter(Boolean) }, err); } }, "SAVE")), err);
}
function profileView(w) {
  const p = person(w), pr = profile(w), cover = el("div", { class: "so-cover" });
  cover.style.background = pr.cover ?? p.colour ?? "var(--raised)";
  const friends = friendsOf(w);
  return [el("div", { class: "panel so-phead" }, cover, el("div", { class: "so-pid" }, avatar(w, 104),
      el("div", { class: "grow" }, el("h2", {}, nameOf(w)), el("p", { class: "dim small" },
        [handleOf(w) && `@${handleOf(w)}`, ...(p.kind === "daemon" ? [p.species, p.types?.join(" / "), p.field, p.role] : [w === v.me ? "you" : "a person"])].filter(Boolean).join(" · "))),
      w === v.me ? el("button", { onclick: () => { editing = !editing; draw(); } }, "EDIT PROFILE") : friendButton(w)),
      pr.status && el("p", { class: "so-status" }, pr.status)),
    w === v.me && editing && editor(),
    el("div", { class: "so-cols" },
      el("div", { class: "panel" }, el("h3", {}, "ABOUT"), el("dl", { class: "so-dl" },
        p.kind === "daemon" ? [...fixed("Nickname", pr.nickname, true), ...fixed("Species", p.species && `${p.species}${p.category ? ` (${p.category})` : ""}`, false),
          ...fixed("Lane", p.lane, false)] : [],
        ...fixed("About", pr.about, p.kind === "daemon"), ...fixed("Likes", pr.likes.join(", "), p.kind === "daemon"), ...ties(w)),
        !pr.about && !pr.likes.length && el("p", { class: "dim small" }, p.kind === "daemon" ? "It hasn't said anything about itself yet." : "Nothing yet.")),
      el("div", { class: "panel" }, el("h3", {}, `FRIENDS (${friends.length})`), friends.length
        ? el("div", { class: "so-people" }, friends.map((f) => el("div", { class: "so-who" }, avatar(f, 32), linkTo(f))))
        : el("p", { class: "dim small" }, "Nobody yet. Friends here are made away from work, never from the org chart."))),
    ...v.posts.filter((x) => x.by === w).map((x) => post(x))];
}
function friendsView() {
  const toMe = v.friends.filter((f) => f.state === "asked" && f.to === v.me), mine = v.friends.filter((f) => f.state === "asked" && f.from === v.me);
  return [toMe.length && el("div", { class: "panel" }, el("h3", {}, "ASKING YOU"), toMe.map((f) => el("div", { class: "so-who" }, avatar(f.from, 36), linkTo(f.from), friendButton(f.from)))),
    mine.length && el("div", { class: "panel" }, el("h3", {}, "YOU ASKED"), mine.map((f) => el("div", { class: "so-who" }, avatar(f.to, 36), linkTo(f.to), friendButton(f.to)))),
    el("div", { class: "panel" }, el("h3", {}, "WHO IS FRIENDS WITH WHOM"),
      el("p", { class: "dim small" }, "Made here, away from work: who reacts to whom, who answers whom. A Field or a manager never makes a friend."),
      v.people.map((p) => el("div", { class: "so-who" }, avatar(p.who, 36), el("div", {}, linkTo(p.who), el("div", { class: "dim small" },
        friendsOf(p.who).map(nameOf).join(", ") || "nobody yet")), friendButton(p.who))))];
}
function alertsView() {
  const items = v.alerts?.items ?? [];
  if (!items.length) return [el("p", { class: "dim panel" }, "Nothing yet. When someone tags you, comments, reacts or asks to be friends, it is here.")];
  return [el("div", { class: "panel so-alerts" }, el("h3", {}, "ALERTS"), items.map((a) => el("div", { class: `so-who${a.unread ? " so-unread" : ""}` },
    avatar(a.by, 32), el("div", { class: "grow" }, linkTo(a.by), " ", a.kind === "reacted" && FACE[a.face] ? face(a.face, 16) : null, ` ${SAID[a.kind] ?? a.kind}`,
      el("div", { class: "dim small" }, ago(a.at))),
    a.on && el("button", { class: "link", onclick: () => { go("social"); setTimeout(() => $(`so-${a.on}`)?.scrollIntoView({ behavior: "smooth" }), 300); } }, "See it"))))];
}
function rail() {
  const toMe = v.friends.filter((f) => f.state === "asked" && f.to === v.me), unread = v.alerts?.unread ?? 0;
  return el("aside", { class: "so-rail" }, el("nav", { class: "panel so-nav", "aria-label": "SOCIAL" },
      [["social", "Feed"], ["social-alerts", `Alerts${unread ? ` (${unread})` : ""}`], ["social-you", "Your profile"],
       ["social-friends", `Friends${toMe.length ? ` (${toMe.length} asking)` : ""}`], ["social-family", "Families"]].filter(([h]) => !v.guest || !["social-alerts", "social-you"].includes(h)).map(([h, t]) =>
        el("button", { "aria-pressed": String(location.hash === `#${h}` || (h === "social" && view === "feed")), onclick: () => go(h) }, t))),
    toMe.length > 0 && el("div", { class: "panel" }, el("h3", {}, "FRIEND REQUESTS"), toMe.map((f) => el("div", { class: "so-who" }, avatar(f.from, 32), linkTo(f.from), friendButton(f.from)))));
}

function draw() {
  const b = $("social-body");
  if (!v) { b.replaceChildren(el("p", { class: "dim" }, why || "Reading SOCIAL…")); return; }
  const main = view === "profile" ? profileView(who) : view === "friends" ? friendsView() : view === "alerts" ? alertsView()
    : view === "family" ? familyView() : feed();
  b.replaceChildren(el("div", { class: "so-wrap" }, rail(), el("div", { class: "so-main" }, why && el("p", { class: "error", role: "alert" }, why), ...main.filter(Boolean))));
}
async function load() {
  try { v = (await api("GET", "/api/social")).social; v.mePerson = v.me.startsWith("person:"); why = ""; }
  catch (e) { why = e.message; }
  try { fam = (await api("GET", "/api/social/family")).family; } catch { fam = null; }   // FAMILIES: the feed stands without it
  route();
}
async function more() {
  try { const r = (await api("GET", `/api/social?before=${encodeURIComponent(v.posts.at(-1).id)}`)).social; v.posts.push(...r.posts); v.more = r.more; draw(); }
  catch (e) { why = e.message; draw(); }
}
function route() {
  const h = location.hash.slice(1);
  if (h === "social-friends") view = "friends";
  else if (h === "social-family") view = "family";
  else if (v?.guest && (h === "social-alerts" || h === "social-you")) view = "feed";
  else if (h === "social-alerts") {
    view = "alerts";
    // opening them reads them: shown as they were, then marked
    if (v?.alerts?.unread) api("POST", "/api/social", { do: "seen" }).then(() => { v.alerts.unread = 0; }).catch(() => {});
  }
  else if (h.startsWith("social-") && v) { view = "profile"; who = fromSlug(h.slice(7)); if (!v.people.some((p) => p.who === who) && who !== v.me) view = "feed"; }
  else view = "feed";
  draw();
}

// ---- the tab ---------------------------------------------------------------------------------------------------------
const here = () => !$("social").hidden;
function turn(to) {
  $("social").hidden = !to;
  $("tab-social").setAttribute("aria-pressed", String(to));
  if (to) {
    $("dashboard").hidden = true; $("hr").hidden = true;
    $("tab-dashboard").setAttribute("aria-pressed", "false"); $("tab-hr").setAttribute("aria-pressed", "false");
    load();
  }
}
const isSocial = () => /^#social(-|$)/.test(location.hash);
$("tab-social").addEventListener("click", () => { if (!isSocial()) location.hash = "social"; else turn(true); });
$("tab-dashboard").addEventListener("click", () => turn(false));
$("tab-hr").addEventListener("click", () => turn(false));
addEventListener("hashchange", () => { if (isSocial()) { if (!here()) turn(true); else route(); } });
document.addEventListener("me", () => {
  const inside = opens("social");
  $("tab-social").hidden = !inside;
  if (inside && isSocial()) turn(true);
  else if (!inside && here()) { turn(false); $("dashboard").hidden = false; $("tab-dashboard").setAttribute("aria-pressed", "true"); }
});
