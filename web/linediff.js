// E-24: two texts as a run of parts, for PRIVATE MERGES: lines both have, and places where they differ. No DOM: the
// tests import it too.
const CELLS_MOST = 4_000_000;

/** [{ same: [line] } | { here: [line], other: [line] }], in order: here's lines joined give a, other's give b */
export function parts(a, b) {
  const x = a.split("\n"), y = b.split("\n"), out = [];
  let s = 0, e = 0;
  while (s < x.length && s < y.length && x[s] === y[s]) s++;
  while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++;
  const p = x.slice(s, x.length - e), q = y.slice(s, y.length - e);
  const same = (l) => { const t = out.at(-1); if (t?.same) t.same.push(l); else out.push({ same: [l] }); };
  const diff = (k, l) => { let t = out.at(-1); if (!t || t.same) out.push((t = { here: [], other: [] })); t[k].push(l); };
  for (const l of x.slice(0, s)) same(l);
  const n = p.length, m = q.length;
  if (n * m > CELLS_MOST) { for (const l of p) diff("here", l); for (const l of q) diff("other", l); }   // too long to compare: one part
  else {
    // the longest run of lines in common, from each place to the end
    const w = m + 1, t = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      t[i * w + j] = p[i] === q[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && p[i] === q[j]) { same(p[i]); i++; j++; }
      else if (j >= m || (i < n && t[(i + 1) * w + j] >= t[i * w + j + 1])) diff("here", p[i++]);
      else diff("other", q[j++]);
    }
  }
  for (const l of e ? x.slice(x.length - e) : []) same(l);
  return out;
}

/** the parts put together: at each place they differ, the sides ticked, here's first */
export const together = (ps, ticks) => ps.flatMap((p, i) => p.same ?? [...(ticks[i].here ? p.here : []), ...(ticks[i].other ? p.other : [])]).join("\n");
