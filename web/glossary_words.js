// THE GLOSSARY's order and finding (E-141), apart from the page so a test can run them. Every word DRAFT.
import { search } from "./help_search.js";

/** a word as it is filed: THE DASHBOARD under D, 💡ThinkUp under T */
export const filed = (title) => title.replace(/^[^\p{L}\p{N}]+/u, "").replace(/^(the|an?)\s+/i, "");
export const letterOf = (title) => { const c = filed(title).normalize("NFD")[0]?.toUpperCase() ?? "#"; return /[A-Z]/.test(c) ? c : "#"; };
export const inOrder = (words) => [...words].sort((a, b) => Number(letterOf(a.title) === "#") - Number(letterOf(b.title) === "#") || filed(a.title).localeCompare(filed(b.title), "en", { sensitivity: "base", numeric: true }));
/** the kinds of word, in the order the wiki writes them */
export const kindsOf = (words) => [...new Set(words.map((e) => e.kind).filter(Boolean))].sort((a, b) => ORDER(a) - ORDER(b));
const KINDS = ["The site", "Where things are", "The company", "Who may do what", "Where a ticket stands", "The work and its rhythm", "Ceremonies", "RESONANCE", "THE COMMONS", "Pay and time off", "SOCIAL"];
const ORDER = (k) => { const i = KINDS.indexOf(k); return i < 0 ? KINDS.length : i; };
/** the plain word and the meaning, out of an entry's text: "*sprint.* a short stretch of work" */
export function split(text) {
  const m = /^\*([^*]+)\.\*\s*([\s\S]*)$/.exec(text);
  return m ? { plain: m[1], means: m[2] } : { plain: "", means: text };
}
/** the words to show: every one in order, or those that answer q, best first
 * @param {any[]} words @param {string} q @param {string | null} [kind] */
export function matching(words, q, kind = null) {
  const of = kind ? words.filter((e) => e.kind === kind) : words;
  return q ? search(of, q).map((h) => h.e) : of;
}
