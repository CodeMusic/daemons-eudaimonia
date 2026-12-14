// SHEETS' formulas (d-Suite stage 7.1): worked by this small parser, in code. Never a model, never `eval`, never a
// Function: a formula is read into a tree and the tree is walked. What it knows: numbers, "text", TRUE and FALSE, a cell
// (A1, $B$2), a range (A1:C3), + - * / ^ and a leading minus, & (joins text), = <> < > <= >=, brackets, and the
// functions SUM, AVERAGE, MIN, MAX, COUNT, IF and ROUND. A cell that reads itself, near or far, is a #CYCLE!.
// Every word an error says is DRAFT.

export type Value = number | string | boolean | null;
export type Err = { error: "#CYCLE!" | "#REF!" | "#NAME?" | "#VALUE!" | "#DIV/0!" | "#ERROR!" };
export type Result = Value | Err;
export const isErr = (v: unknown): v is Err => !!v && typeof v === "object" && "error" in (v as object);

/** the most columns and rows a sheet has: A to ZZ, and 1000 rows */
export const MOST_COLS = 702, MOST_ROWS = 1000;
const MOST_FORMULA = 2000, MOST_DEPTH = 64, MOST_RANGE = 10_000;

/** "B3" -> [1, 2] (column, row, both from 0); null when it is not a cell in bounds */
export function cellAt(ref: string): [number, number] | null {
  const m = /^\$?([A-Z]{1,2})\$?(\d{1,4})$/.exec(ref.toUpperCase());
  if (!m) return null;
  const col = [...m[1]].reduce((n, c) => n * 26 + (c.charCodeAt(0) - 64), 0) - 1, row = Number(m[2]) - 1;
  return col < MOST_COLS && row >= 0 && row < MOST_ROWS ? [col, row] : null;
}
/** [1, 2] -> "B3" */
export function refOf(col: number, row: number): string {
  let s = "", n = col + 1;
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return `${s}${row + 1}`;
}
/** a plain ref ("$B$3" -> "B3"), or null */
export const plainRef = (ref: string): string | null => { const c = cellAt(ref); return c ? refOf(...c) : null; };

// ---- reading a formula into a tree ---------------------------------------------------------------------------------

type Tok = { t: "num"; v: number } | { t: "str"; v: string } | { t: "ref"; v: string } | { t: "name"; v: string } | { t: "op"; v: string };
type Node =
  | { k: "lit"; v: Value }
  | { k: "ref"; ref: string }
  | { k: "range"; from: string; to: string }
  | { k: "neg"; a: Node }
  | { k: "bin"; op: string; a: Node; b: Node }
  | { k: "call"; name: string; args: Node[] };

class Bad extends Error { readonly err: Err["error"]; constructor(err: Err["error"]) { super(err); this.err = err; } }

function tokens(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
      if (!m) throw new Bad("#ERROR!");
      out.push({ t: "num", v: Number(m[0]) }); i += m[0].length; continue;
    }
    if (c === '"') {
      let j = i + 1, s = "";
      for (;;) {
        if (j >= src.length) throw new Bad("#ERROR!");
        if (src[j] === '"') { if (src[j + 1] === '"') { s += '"'; j += 2; continue; } break; }
        s += src[j++];
      }
      out.push({ t: "str", v: s }); i = j + 1; continue;
    }
    if (/[A-Za-z$_]/.test(c)) {
      const m = /^\$?[A-Za-z_]+\$?\d*/.exec(src.slice(i))!;
      const w = m[0];
      out.push(/\d$/.test(w) && cellAt(w) ? { t: "ref", v: w.toUpperCase() } : /\d|\$/.test(w) ? (() => { throw new Bad("#REF!"); })() : { t: "name", v: w.toUpperCase() });
      i += w.length; continue;
    }
    const two = src.slice(i, i + 2);
    if (two === "<>" || two === "<=" || two === ">=") { out.push({ t: "op", v: two }); i += 2; continue; }
    if ("+-*/^&=<>(),:".includes(c)) { out.push({ t: "op", v: c }); i++; continue; }
    throw new Bad("#ERROR!");
  }
  return out;
}

const LEVELS: string[][] = [["=", "<>", "<", ">", "<=", ">="], ["&"], ["+", "-"], ["*", "/"], ["^"]];

function parse(src: string): Node {
  const ts = tokens(src);
  let at = 0, depth = 0;
  const peek = () => ts[at], isOp = (v: string) => peek()?.t === "op" && peek()!.v === v;
  const want = (v: string) => { if (!isOp(v)) throw new Bad("#ERROR!"); at++; };
  const level = (n: number): Node => {
    if (n === LEVELS.length) return unary();
    let a = level(n + 1);
    while (peek()?.t === "op" && LEVELS[n].includes(String(peek()!.v))) {
      const op = (ts[at++] as { v: string }).v;
      // ^ binds to the right; the rest to the left
      const b = n === LEVELS.length - 1 ? level(n) : level(n + 1);
      a = { k: "bin", op, a, b };
    }
    return a;
  };
  const unary = (): Node => {
    if (isOp("-")) { at++; return { k: "neg", a: unary() }; }
    if (isOp("+")) { at++; return unary(); }
    return atom();
  };
  const atom = (): Node => {
    if (++depth > MOST_DEPTH) throw new Bad("#ERROR!");
    try {
      const t = ts[at++];
      if (!t) throw new Bad("#ERROR!");
      if (t.t === "num") return { k: "lit", v: t.v };
      if (t.t === "str") return { k: "lit", v: t.v };
      if (t.t === "ref") {
        if (isOp(":")) { at++; const to = ts[at++]; if (to?.t !== "ref") throw new Bad("#REF!"); return { k: "range", from: plainRef(t.v)!, to: plainRef(String(to.v))! }; }
        return { k: "ref", ref: plainRef(t.v)! };
      }
      if (t.t === "name") {
        if (t.v === "TRUE" || t.v === "FALSE") return { k: "lit", v: t.v === "TRUE" };
        if (!isOp("(")) throw new Bad("#NAME?");
        at++;
        const args: Node[] = [];
        if (!isOp(")")) { for (;;) { args.push(level(0)); if (isOp(",")) { at++; continue; } break; } }
        want(")");
        return { k: "call", name: t.v, args };
      }
      if (t.v === "(") { const e = level(0); want(")"); return e; }
      throw new Bad("#ERROR!");
    } finally { depth--; }
  };
  const tree = level(0);
  if (at !== ts.length) throw new Bad("#ERROR!");
  return tree;
}

// ---- working a sheet out -------------------------------------------------------------------------------------------

/** what a raw cell holds, read as a person typed it: a formula after "=", a number, TRUE/FALSE, else text */
export function literal(raw: string): Value {
  const s = raw.trim();
  if (s === "") return null;
  if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return Number(s);
  if (/^(true|false)$/i.test(s)) return s.toLowerCase() === "true";
  return raw;
}

const num = (v: Result): number => {
  if (isErr(v)) throw new Bad(v.error);
  if (v === null || v === "") return 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return v;
  const n = Number(v);
  if (v.trim() !== "" && Number.isFinite(n)) return n;
  throw new Bad("#VALUE!");
};
const str = (v: Result): string => {
  if (isErr(v)) throw new Bad(v.error);
  return v === null ? "" : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v);
};
const truthy = (v: Result): boolean => (typeof v === "string" ? (() => { throw new Bad("#VALUE!"); })() : num(v) !== 0);
const finite = (n: number) => { if (!Number.isFinite(n)) throw new Bad("#VALUE!"); return n; };

/**
 * Work a whole sheet out: every raw cell to its value. A formula is read once; a cell that reads itself, near or far, is a
 * #CYCLE!, and so is each cell it passes through. `live` gives a read-only cell from the record (7.2), or undefined.
 */
export function evaluate(raw: Readonly<Record<string, string>>, live: (ref: string) => Value | undefined = () => undefined): Record<string, Result> {
  const out: Record<string, Result> = {}, trees = new Map<string, Node | Err>(), busy = new Set<string>();
  const tree = (ref: string): Node | Err => {
    if (!trees.has(ref)) {
      const src = raw[ref].slice(1);
      try { trees.set(ref, src.length > MOST_FORMULA ? { error: "#ERROR!" } : parse(src)); } catch (e) { trees.set(ref, { error: e instanceof Bad ? e.err : "#ERROR!" }); }
    }
    return trees.get(ref)!;
  };
  const cell = (ref: string): Result => {
    if (ref in out) return out[ref];
    const l = live(ref);
    if (l !== undefined) return (out[ref] = l);
    const r = raw[ref];
    if (r === undefined || !r.startsWith("=")) return (out[ref] = r === undefined ? null : literal(r));
    if (busy.has(ref)) throw new Bad("#CYCLE!");
    busy.add(ref);
    try {
      const t = tree(ref);
      return (out[ref] = isErr(t) ? t : work(t));
    } catch (e) {
      const err: Err = { error: e instanceof Bad ? e.err : "#ERROR!" };
      out[ref] = err;
      if (err.error === "#CYCLE!") throw e;   // every cell on the loop is a #CYCLE!
      return err;
    } finally { busy.delete(ref); }
  };
  const range = (from: string, to: string): Result[] => {
    const [c1, r1] = cellAt(from)!, [c2, r2] = cellAt(to)!;
    const [ca, cb] = [Math.min(c1, c2), Math.max(c1, c2)], [ra, rb] = [Math.min(r1, r2), Math.max(r1, r2)];
    if ((cb - ca + 1) * (rb - ra + 1) > MOST_RANGE) throw new Bad("#REF!");
    const vs: Result[] = [];
    for (let r = ra; r <= rb; r++) for (let c = ca; c <= cb; c++) vs.push(cell(refOf(c, r)));
    return vs;
  };
  /** the values a function is handed: a range spreads out, its blanks and text left out of sums */
  const spread = (args: Node[]): { v: Result; fromRange: boolean }[] =>
    args.flatMap((a): { v: Result; fromRange: boolean }[] => (a.k === "range" ? range(a.from, a.to).map((v) => ({ v, fromRange: true })) : [{ v: work(a), fromRange: false }]));
  const numbers = (args: Node[]): number[] => spread(args).flatMap(({ v, fromRange }) => {
    if (isErr(v)) throw new Bad(v.error);
    if (fromRange && (v === null || typeof v === "string" || typeof v === "boolean")) return [];
    return [num(v)];
  });
  const work = (n: Node): Result => {
    switch (n.k) {
      case "lit": return n.v;
      case "ref": { const v = cell(n.ref); if (isErr(v)) throw new Bad(v.error); return v; }
      case "range": throw new Bad("#VALUE!");   // a range alone is no one value
      case "neg": return finite(-num(work(n.a)));
      case "bin": {
        const a = work(n.a), b = work(n.b);
        switch (n.op) {
          case "+": return finite(num(a) + num(b));
          case "-": return finite(num(a) - num(b));
          case "*": return finite(num(a) * num(b));
          case "/": { const d = num(b); if (d === 0) throw new Bad("#DIV/0!"); return finite(num(a) / d); }
          case "^": return finite(num(a) ** num(b));
          case "&": return str(a) + str(b);
          default: {
            const both = typeof a === "number" && typeof b === "number";
            const x = both ? (a as number) : str(a).toLowerCase(), y = both ? (b as number) : str(b).toLowerCase();
            return n.op === "=" ? x === y : n.op === "<>" ? x !== y : n.op === "<" ? x < y : n.op === ">" ? x > y : n.op === "<=" ? x <= y : x >= y;
          }
        }
      }
      case "call": {
        const f = n.name, xs = () => numbers(n.args);
        switch (f) {
          case "SUM": return xs().reduce((s, x) => s + x, 0);
          case "AVERAGE": { const v = xs(); if (!v.length) throw new Bad("#DIV/0!"); return v.reduce((s, x) => s + x, 0) / v.length; }
          case "MIN": { const v = xs(); return v.length ? Math.min(...v) : 0; }
          case "MAX": { const v = xs(); return v.length ? Math.max(...v) : 0; }
          case "COUNT": return spread(n.args).filter(({ v }) => typeof v === "number").length;
          case "IF": {
            if (n.args.length < 2 || n.args.length > 3) throw new Bad("#VALUE!");
            return truthy(work(n.args[0])) ? work(n.args[1]) : n.args[2] ? work(n.args[2]) : false;
          }
          case "ROUND": {
            if (n.args.length < 1 || n.args.length > 2) throw new Bad("#VALUE!");
            const x = num(work(n.args[0])), d = n.args[1] ? Math.trunc(num(work(n.args[1]))) : 0;
            if (d < -10 || d > 10) throw new Bad("#VALUE!");
            const p = 10 ** d;
            return Math.sign(x) * Math.round(Math.abs(x) * p + 1e-9) / p;
          }
          default: throw new Bad("#NAME?");
        }
      }
    }
  };
  for (const ref of Object.keys(raw)) { try { cell(ref); } catch { /* a cycle is written into each cell on it */ } }
  return out;
}
