// HELP's search (help.js), apart from the page so a test can run it: every word asked must be found somewhere in an
// entry, a word asked for by its own name comes first, then titles, then text. Accents and case are ignored, and a
// word asked matches the start of a word written ("conduct" finds Conductor). No index is kept: there are a few hundred
// entries, and searching them all as you type takes well under a millisecond. Every word DRAFT.

export const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** the words asked, folded, without the little ones that would match everything */
const SMALL = new Set(["who", "does", "can", "you", "me", "get", "a", "an", "the", "of", "to", "and", "or", "in", "on", "is", "it", "how", "do", "i", "what", "where", "my", "for"]);
/** a word asked loses an ending, so it finds the word's other forms: "approves" finds approve, approved, approval */
const stem = (w) => (w.length < 5 ? w : w.replace(/(ies|ing|ed|es|s)$/, ""));
export const asked = (q) => fold(q).split(/[^a-z0-9+]+/).filter((w) => w && !SMALL.has(w)).map(stem);

const starts = (hay, w) => { for (let i = hay.indexOf(w); i >= 0; i = hay.indexOf(w, i + 1)) if (i === 0 || !/[a-z0-9]/.test(hay[i - 1])) return true; return false; };
const count = (hay, w) => { let n = 0; for (let i = hay.indexOf(w); i >= 0 && n < 3; i = hay.indexOf(w, i + 1)) if (i === 0 || !/[a-z0-9]/.test(hay[i - 1])) n++; return n; };

/** a house word's plain word, given first in its text as "*team.*": it is found as if it were the title */
const alias = (e) => (e.group === "WORDS" && /^\*([^*]+)\.\*/.exec(e.text)?.[1]) || "";

/** the entries that answer q, best first, each with its score (an empty q: none). A rare word asked counts for more
 *  than a common one: in "how do I call the daemons in", "call" is what matters, not "daemons". */
/** @param {any[]} entries @param {string} q @param {string | null} [group] */
export function search(entries, q, group = null) {
  const ws = asked(q), phrase = ws.join(" ");
  if (!ws.length) return [];
  const seen = entries.map((e) => ({ e, title: fold(e.title), also: fold(alias(e)), page: fold(e.page), text: fold(e.text) }));
  const weight = Object.fromEntries(ws.map((w) => {
    const df = seen.filter((x) => starts(x.title, w) || starts(x.text, w)).length;
    return [w, Math.log((seen.length + 1) / (df + 1)) ** 2 + 0.05];
  }));
  const out = [];
  for (const { e, title, also, page, text } of seen) {
    if (group && e.group !== group) continue;
    const named = (w) => starts(title, w) || starts(also, w);
    if (!ws.every((w) => named(w) || starts(page, w) || starts(text, w))) continue;
    let score = 0;
    if (title === phrase || also === phrase) score += e.group === "WORDS" ? 400 : 200;
    else if (title.startsWith(phrase)) score += 80;
    for (const w of ws) score += weight[w] * ((named(w) ? 30 : 0) + (starts(page, w) ? 6 : 0) + count(text, w));
    if (ws.length > 1 && text.includes(phrase)) score += 40;
    out.push({ e, score: Math.round(score) });
  }
  return out.sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title));
}

/** a line of an entry's text around the first word asked, Markdown's marks taken off, and where the words asked are in it */
export function snippet(text, q, most = 180) {
  const flat = String(text).replace(/(^|\n)\s*(?:[-*]|\d+\.)\s+/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`|#>]+/g, " ").replace(/\s+/g, " ").trim();
  const ws = asked(q), f = fold(flat);
  let at = -1;
  for (const w of ws) { const i = f.indexOf(w); if (i >= 0 && (at < 0 || i < at)) at = i; }
  let from = Math.max(0, at - 50);
  if (from > 0) { const sp = flat.indexOf(" ", from); from = sp > 0 && sp < at ? sp + 1 : from; }
  let s = flat.slice(from, from + most);
  if (from + most < flat.length) s = s.replace(/\s+\S*$/, "") + " …";
  if (from > 0) s = "… " + s;
  const fs = fold(s), marks = [];
  if (fs.length !== s.length) return { text: s, marks };   // a letter that folds to two: no marks rather than wrong ones
  for (const w of ws) for (let i = fs.indexOf(w); i >= 0; i = fs.indexOf(w, i + 1)) if (i === 0 || !/[a-z0-9]/.test(fs[i - 1])) marks.push([i, i + w.length]);
  marks.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const m of marks) { const l = merged.at(-1); if (l && m[0] <= l[1]) l[1] = Math.max(l[1], m[1]); else merged.push([...m]); }
  return { text: s, marks: merged };
}
