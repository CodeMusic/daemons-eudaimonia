// E-171: THEORIA on HOME. A guest lands here from the notes of THE MANIFOLD, so the show asks them in; once they have watched, or
// said NOT NOW, and for a member, it is one line. What was watched is what theoria.js keeps in this browser. Every word DRAFT.
import { api, el } from "./ui.js";

const LATER = "theoria-later";
/** the first episode not watched yet, and how to say so; null when there is none to watch at all. `later`: the newest there was at NOT NOW,
 *  so only a newer one asks again, and it is the one offered */
export function nextUp(seasons, kept, guest, later) {
  const all = seasons.flatMap((s) => s.episodes).filter((e) => e.id), newest = all.at(-1), left = all.filter((e) => !kept[e.id]?.watched);
  if (!newest) return null;
  const again = !!later && newest.id !== later && left.includes(newest), episode = (again ? newest : left[0]) ?? null;
  return { episode, newest: newest.id, begun: !!(episode && kept[episode.id]?.scene), big: !!(guest && episode && (!later || again)) };
}
const read = (key, or) => { try { return JSON.parse(localStorage.getItem(key)) ?? or; } catch { return or; } };

export async function theoriaNext(box, guest) {
  const v = await api("GET", "/api/theoria").catch(() => null);
  const draw = (moved) => {
    const n = v && nextUp(v.seasons, read("theoria", {}), guest, read(LATER, null)), e = n?.episode;
    box.hidden = !n; if (!n) return;
    box.className = n.big ? "big" : "";
    box.replaceChildren(...(n.big ? [
      el("span", { class: "tn-faces", "aria-hidden": "true" }, (e.cast ?? []).slice(0, 4).map((c) => el("img", { class: "sprite", src: `/sprite/${c.sprite}.png`, width: 48, height: 48, alt: "" }))),
      el("div", { class: "tn-words" }, el("h2", {}, n.begun ? "THE SHOW IS WAITING FOR YOU" : e.number === 1 ? "FIRST TIME HERE? WATCH THE SHOW" : "THERE IS A NEW EPISODE"),
        el("p", {}, "THEORIA is a little show, with voices and music, about how a company of daemons works."),
        el("p", { class: "dim small" }, `Episode ${e.number}: ${e.title}. ${e.minutes ? `${e.minutes} minutes.` : ""}`)),
      el("span", { class: "tn-act" }, el("a", { class: "tn-go", href: `/theoria#${e.id}` }, n.begun ? "\u25B6 GO ON WATCHING" : `\u25B6 WATCH EPISODE ${e.number}`),
        el("button", { type: "button", onclick: () => { try { localStorage.setItem(LATER, JSON.stringify(n.newest)); } catch { /* it asks again next time */ } draw(true); } }, "NOT NOW"))]
      : [el("a", { href: "/theoria" }, el("b", {}, "THEORIA"), " ", e ? `Episode ${e.number}: ${e.title}` : "Every episode, to watch again")]));
    if (moved) box.querySelector("a").focus();
  };
  draw();
  addEventListener("pageshow", (ev) => { if (ev.persisted) draw(); });   // back from the show by the Back button
}
