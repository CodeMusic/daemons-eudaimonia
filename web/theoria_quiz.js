// E-171: THEORIA's quiz: drawn and marked by the site, which keeps the answers until it is handed in (src/theoria.ts). Every word DRAFT.
import { ending } from "./theoria_model.js";
import { el } from "./ui.js";

const button = (words, onclick, props = {}) => el("button", { type: "button", onclick, ...props }, words);

/** what went wrong, in words: the site's own, or that it could not be reached at all */
export const wentWrong = (e) => (e.status ? e.message : "The connection was lost. Try again in a moment.");

/** a CALLOW SCHOOL certificate, on the school's own paper */
export const certificate = (c) => el("div", { class: "th-paper" }, el("p", { class: "small" }, "CALLOW SCHOOL · ", c.number), el("p", {}, el("b", {}, c.learner), " completed ", el("b", {}, c.course), ` with the mark ${c.mark} (${c.letter}).`),
  el("p", { class: "small" }, `Taught by ${c.teacher} · ${c.day}`), el("p", {}, el("a", { href: `/cs/${c.number}` }, "ITS PUBLIC PAGE")));

/** question `at` of a drawn quiz; `picks` holds the place of each choice made so far */
export function question(drawn, at, picks, { pick, back, on }) {
  const q = drawn.questions[at], last = at === drawn.questions.length - 1;
  return el("form", { class: "th-quiz", onsubmit: (ev) => { ev.preventDefault(); on(); } }, el("h2", {}, `QUESTION ${at + 1} OF ${drawn.questions.length}`),
    el("fieldset", {}, el("legend", {}, q.text), q.choices.map((c, i) => el("label", {}, el("input", { type: "radio", name: "choice", value: i, checked: picks[q.id] === i, onchange: () => pick(i) }), el("span", {}, c)))),
    el("p", { class: "error", role: "alert" }),
    el("div", { class: "actions" }, at > 0 && button("BACK", back), el("button", { type: "submit", class: "primary", disabled: picks[q.id] === undefined }, last ? "HAND IT IN" : "NEXT")));
}

/** what the site said of it: each answer, why, and the scene that shows it */
export function marked(drawn, m, { watch, again, done }) {
  const right = m.answers.filter((a) => a.right).length;
  return el("div", { class: "th-quiz" }, el("h2", { tabindex: -1 }, `${m.passed ? "PASSED" : "NOT YET"} · ${m.mark}`), el("p", {}, `${right} of ${m.answers.length} right. 80 passes.`),
    m.certificate && certificate(m.certificate), m.note && el("p", {}, m.note),
    el("ol", { class: "th-marks" }, m.answers.map((a) => {
      const q = drawn.questions.find((x) => x.id === a.id);
      return el("li", { class: a.right ? "right" : "wrong" }, el("p", {}, el("b", {}, q.text), " ", el("span", { class: "tag" }, a.right ? "RIGHT" : "NOT THIS TIME")),
        !a.right && a.yours !== null && el("p", {}, `You said: ${q.choices[a.yours]}`), el("p", {}, `${a.right ? "" : "The answer: "}${q.choices[a.answer]}`), el("p", { class: "dim" }, a.why),
        !a.right && button(`WATCH: ${a.title.toUpperCase()}`, () => watch(a.scene)));
    })),
    el("div", { class: "actions" }, button(m.passed ? "TAKE IT AGAIN" : "TAKE A NEW ONE", again, m.passed ? {} : { class: "primary" }), button("BACK TO THE END", done)));
}

/** One sitting in `box`. `ask` posts to the quiz's route; `live` says whether anyone is still there to be shown the answer. */
export async function sit(box, { ask, live, watch, done, told }) {
  const drawn = await ask({}), picks = {};
  if (!live()) return;
  const again = async (ev) => { ev.target.disabled = true; try { await sit(box, { ask, live, watch, done, told }); } catch (e) { ev.target.disabled = false; ev.target.after(el("span", { class: "error", role: "alert" }, wentWrong(e))); } };
  let sending = false;
  const show = (at) => {
    const q = drawn.questions[at], submit = () => box.querySelector("[type=submit]");
    box.replaceChildren(question(drawn, at, picks, {
      pick: (i) => { picks[q.id] = i; submit().disabled = false; },
      back: () => show(at - 1),
      on: async () => {
        if (at < drawn.questions.length - 1) return show(at + 1);
        if (sending) return;
        sending = submit().disabled = true;
        try {
          const m = await ask({ sitting: drawn.sitting, answers: picks });
          if (!live()) return;
          told(m);
          box.replaceChildren(marked(drawn, m, { watch, again, done }));
          box.querySelector("h2").focus();
        } catch (e) {
          sending = submit().disabled = false;
          box.querySelector(".error").replaceChildren(wentWrong(e), e.status ? " " : " Your answers are still here.", ...(e.status === 409 ? [button("TAKE A NEW ONE", again)] : []));
        }
      },
    }));
    (box.querySelector("input:checked") ?? box.querySelector("input")).focus();
  };
  show(0);
}

/** THE END: what they did, the quiz or the certificate they hold, the real pages, and the cast */
export function finale(ep, s, { admin, quiz, again }) {
  const real = admin ? ep.real.admin : ep.real.anyone;
  return [el("h2", {}, "THE END"), el("ul", {}, ending(ep, s).map((l) => el("li", {}, l))),
    el("h3", {}, ep.certificate ? "YOUR CERTIFICATE" : "THE QUIZ"), ep.certificate ? certificate(ep.certificate) : el("p", {}, "A few questions about what you just watched. 80 passes."),
    ep.certifies && !ep.certificate && el("p", { class: "dim" }, "A pass gives you a certificate. Its page is public, with your @name and your mark."),
    el("p", {}, el("button", { type: "button", class: ep.certificate ? "" : "primary", onclick: quiz }, ep.certificate ? "TAKE THE QUIZ AGAIN" : "TAKE THE QUIZ")),
    el("h3", {}, admin ? "NOW DO IT FOR REAL" : "SEE IT FOR REAL"), el("p", { class: "th-real" }, real.map(([words, href]) => el("a", { href }, words))),
    el("div", { class: "actions" }, el("button", { type: "button", onclick: again }, "WATCH IT AGAIN"), el("a", { class: "th-button", href: "/theoria#" }, "ALL EPISODES")),
    el("h3", { class: "th-star" }, "STARRING"), el("dl", { class: "th-credits" }, Object.values(ep.cast).map((c) => el("div", {}, el("dt", {}, c.name), el("dd", {}, c.part))))].filter(Boolean);
}
