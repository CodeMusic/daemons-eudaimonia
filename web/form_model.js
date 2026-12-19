// E-131: a Campaign's form, worked out: which shape it grows into, and how much of it is there. No page here, so it is tested alone.

/** the pieces a form has at most; with more Challenges than that, each piece stands for an equal share of them */
export const PIECES_MOST = 90;

/** a shape of n pieces, the same on both sides and always the same for an id: [x, y] on a grid, in the order they fill (from the foot up) */
export function shapeOf(id, n) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rand = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 2 ** 32; };
  const got = new Map(), edge = new Map(), key = (x, y) => `${x},${y}`;
  const offer = (x, y) => { if (x >= 0 && !got.has(key(x, y)) && !edge.has(key(x, y))) edge.set(key(x, y), { x, y, cost: Math.hypot(x, y * 0.8) + rand() * 2.4 }); };
  const take = (c) => { edge.delete(key(c.x, c.y)); got.set(key(c.x, c.y), c); offer(c.x + 1, c.y); offer(c.x - 1, c.y); offer(c.x, c.y + 1); offer(c.x, c.y - 1); };
  let left = n;
  if (left > 0) { take({ x: 0, y: 0 }); left--; }
  while (left > 0) {   // a piece off the middle is two, one a side
    const c = [...edge.values()].filter((e) => left > 1 || e.x === 0).sort((a, b) => a.cost - b.cost)[0];
    take(c); left -= c.x ? 2 : 1;
  }
  return [...got.values()].flatMap(({ x, y }) => (x ? [[-x, y], [x, y]] : [[0, y]])).sort((a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0]) || a[0] - b[0]);
}

/** how many of n pieces are there, and whose: `done` is [who, how many] in the org's order. Whole only when every Challenge is done */
export function builtOf(n, total, done) {
  const closed = done.reduce((s, [, k]) => s + k, 0);
  if (!closed || !n) return [];
  const there = closed >= total ? n : Math.min(n - 1, Math.max(1, Math.floor((n * closed) / total)));
  const shares = done.filter(([, k]) => k > 0).map(([who, k]) => { const s = (there * k) / closed; return { who, n: Math.floor(s), rest: s % 1 }; });
  let left = there - shares.reduce((s, x) => s + x.n, 0);
  for (const s of [...shares].sort((a, b) => b.rest - a.rest)) if (left > 0) { s.n++; left--; }
  return shares.flatMap((s) => Array(s.n).fill(s.who));
}
