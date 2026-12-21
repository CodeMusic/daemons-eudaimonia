// THE SITE'S OWN QUESTIONS (E-143; the user, 2026-12-21: "all confirmations are custom dialogs in the site's theme, never the
// browser's"). ask() puts a question with its answers as buttons and gives back the one pressed, or null for Escape; sure()
// is a yes or a no; tell() only says something. Their own sheet, ask.css, since some pages load no style.css. Every word DRAFT.
import { el } from "./ui.js";

/** a stylesheet, once */
export function sheet(href) { if (!document.querySelector(`link[href="${href}"]`)) document.head.append(el("link", { rel: "stylesheet", href })); }

/** choices: [{ id, name, main?, bad? }]. `words` is a line, or nodes. The first that is not `bad` is the one Enter presses. */
export function ask({ title, words, choices }) {
  sheet("/ask.css");
  return new Promise((done) => {
    let answer = null;
    const say = (id) => { answer = id; d.close(); };
    const buttons = choices.map((c) => el("button", { type: "button", class: c.main ? "main" : c.bad ? "bad" : "", onclick: () => say(c.id) }, c.name));
    const d = el("dialog", { class: "ask", role: "alertdialog", "aria-label": title }, el("h2", {}, title),
      el("div", { class: "ask-words" }, typeof words === "string" ? words.split("\n").filter(Boolean).map((w) => el("p", {}, w)) : words), el("div", { class: "ask-act" }, buttons));
    d.addEventListener("close", () => { d.remove(); done(answer); }, { once: true });
    document.body.append(d);
    d.showModal();
    buttons[Math.max(0, choices.findIndex((c) => c.main))]?.focus();
  });
}
/** a yes or a no: `yes` names what will be done. What can't be undone is `bad`, and then Enter keeps it. */
export const sure = async (title, words, yes, { bad = true, no = "KEEP IT" } = {}) =>
  (await ask({ title, words, choices: [{ id: "no", name: no, main: bad }, { id: "yes", name: yes, bad, main: !bad }] })) === "yes";
export const tell = (title, words) => ask({ title, words, choices: [{ id: "ok", name: "GOOD", main: true }] });
