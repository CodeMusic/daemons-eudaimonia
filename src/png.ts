// A SMALL PNG (E-145): enough to read what the Tiiny draws, clear the paper behind it, cut one sheet into its views and
// write each as a picture with nothing behind it. Eight bits a channel, colour or colour with alpha, not interlaced.
import { crc32, deflateSync, inflateSync } from "node:zlib";

export type Picture = { width: number; height: number; data: Uint8Array };   // RGBA
const HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), MOST = 2048;
const near = (a: number, b: number, c: number) => { const p = a + b - c, x = Math.abs(p - a), y = Math.abs(p - b), z = Math.abs(p - c); return x <= y && x <= z ? a : y <= z ? b : c; };

export function readPng(b: Buffer): Picture {
  if (!b.subarray(0, 8).equals(HEAD)) throw new Error("not a PNG");
  let width = 0, height = 0, n = 0; const parts: Buffer[] = [];
  for (let at = 8; at + 12 <= b.length;) {
    const size = b.readUInt32BE(at), kind = b.toString("latin1", at + 4, at + 8), d = b.subarray(at + 8, at + 8 + size);
    if (kind === "IHDR") {
      width = d.readUInt32BE(0); height = d.readUInt32BE(4); n = d[9] === 2 ? 3 : d[9] === 6 ? 4 : 0;
      if (d[8] !== 8 || !n || d[12] || !width || !height || width > MOST || height > MOST) throw new Error("a PNG of a kind this site does not read");
    } else if (kind === "IDAT") parts.push(d); else if (kind === "IEND") break;
    at += 12 + size;
  }
  if (!n) throw new Error("a PNG with no head");
  const row = width * n, raw = inflateSync(Buffer.concat(parts), { maxOutputLength: (row + 1) * height });
  if (raw.length !== (row + 1) * height) throw new Error("a PNG cut short");
  const px = new Uint8Array(row * height), data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const i = y * row + x, a = x >= n ? px[i - n] : 0, up = y ? px[i - row] : 0, c = x >= n && y ? px[i - row - n] : 0;
      px[i] = raw[y * (row + 1) + 1 + x] + (f === 1 ? a : f === 2 ? up : f === 3 ? (a + up) >> 1 : f === 4 ? near(a, up, c) : 0);
    }
  }
  for (let i = 0, j = 0; j < data.length; i += n, j += 4) { data[j] = px[i]; data[j + 1] = px[i + 1]; data[j + 2] = px[i + 2]; data[j + 3] = n === 4 ? px[i + 3] : 255; }
  return { width, height, data };
}

export function writePng(p: Picture): Buffer {
  const row = p.width * 4, raw = Buffer.alloc((row + 1) * p.height);
  for (let y = 0; y < p.height; y++) {   // each row less the one above it: flat colours come to almost nothing
    raw[y * (row + 1)] = 2;
    for (let x = 0; x < row; x++) raw[y * (row + 1) + 1 + x] = p.data[y * row + x] - (y ? p.data[(y - 1) * row + x] : 0);
  }
  const part = (kind: string, d: Buffer) => {
    const out = Buffer.alloc(12 + d.length); out.writeUInt32BE(d.length, 0); out.write(kind, 4, "latin1"); d.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + d.length)), 8 + d.length); return out;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(p.width, 0); head.writeUInt32BE(p.height, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([HEAD, part("IHDR", head), part("IDAT", deflateSync(raw)), part("IEND", Buffer.alloc(0))]);
}

/** One sheet cut into its views, the biggest first: whatever stands apart on the paper, with the paper gone from behind
 *  it. What is too small to be a view (a swatch, a stray mark) is left out. */
export const views = (p: Picture, o: { most?: number; tolerance?: number } = {}): Picture[] => pieces(p, o);
/** E-162: a drawn logo, every piece of it kept together with the paper gone; null where there is nothing on the paper */
export const emblem = (p: Picture): Picture | null => pieces(p, { whole: true })[0] ?? null;
/** the same picture as one faint grey, to stand behind a page's words, dark or light */
export function quiet(p: Picture): Picture {
  const data = new Uint8Array(p.data.length);
  for (let i = 0; i < data.length; i += 4) if (p.data[i + 3]) data.set([140, 140, 140, Math.round(p.data[i + 3] * .3)], i);
  return { width: p.width, height: p.height, data };
}
function pieces(p: Picture, o: { most?: number; tolerance?: number; whole?: boolean }): Picture[] {
  const { width: w, height: h, data: d } = p, most = o.most ?? 6, tolerance = o.tolerance ?? 40, PAPER = 1;
  const rim: number[] = [];
  for (let x = 0; x < w; x += 4) rim.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += 4) rim.push(y * w, y * w + w - 1);
  const paper = [0, 1, 2].map((c) => rim.map((i) => d[i * 4 + c]).sort((a, b) => a - b)[rim.length >> 1]), tinted = Math.max(...paper) - Math.min(...paper) > 25;
  const off = (i: number) => Math.abs(d[i * 4] - paper[0]) + Math.abs(d[i * 4 + 1] - paper[1]) + Math.abs(d[i * 4 + 2] - paper[2]);
  const mark = new Int32Array(w * h), stack: number[] = [];
  const round = (i: number, see: (j: number) => void) => { const x = i % w; if (x) see(i - 1); if (x < w - 1) see(i + 1); if (i >= w) see(i - w); if (i < w * (h - 1)) see(i + w); };
  const blank = (i: number) => { if (!mark[i] && (d[i * 4 + 3] < 16 || off(i) <= tolerance)) { mark[i] = PAPER; stack.push(i); } };
  for (let x = 0; x < w; x++) { blank(x); blank((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { blank(y * w); blank(y * w + w - 1); }
  while (stack.length) round(stack.pop()!, blank);
  // paper shut in by the figure (inside a curled tail) goes too, where the paper is a colour nothing else is
  if (tinted) for (let i = 0; i < w * h; i++) if (!mark[i] && off(i) <= tolerance) {
    const part = [i]; mark[i] = -1; for (let k = 0; k < part.length; k++) round(part[k], (j) => { if (!mark[j] && off(j) <= tolerance) { mark[j] = -1; part.push(j); } });
    if (part.length > 30) for (const j of part) mark[j] = PAPER;
  }
  for (let i = 0; i < w * h; i++) if (mark[i] === -1) mark[i] = 0;
  const found: { id: number; size: number; x0: number; y0: number; x1: number; y1: number }[] = [];
  for (let i = 0; i < w * h; i++) {
    if (mark[i]) continue;
    const f = { id: found.length + 2, size: 0, x0: w, y0: h, x1: 0, y1: 0 }; mark[i] = f.id; stack.push(i);
    while (stack.length) {
      const j = stack.pop()!, x = j % w, y = (j - x) / w; f.size++;
      f.x0 = Math.min(f.x0, x); f.x1 = Math.max(f.x1, x); f.y0 = Math.min(f.y0, y); f.y1 = Math.max(f.y1, y);
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = j + b * w + a; if (x + a >= 0 && x + a < w && y + b >= 0 && y + b < h && !mark[k]) { mark[k] = f.id; stack.push(k); } }
    }
    found.push(f);
  }
  const parts = o.whole ? found.filter((f) => f.size > w * h * .0005) : [];   // less than that is a speck
  const one = parts.length && { size: 0, x0: Math.min(...parts.map((f) => f.x0)), y0: Math.min(...parts.map((f) => f.y0)), x1: Math.max(...parts.map((f) => f.x1)), y1: Math.max(...parts.map((f) => f.y1)), ids: new Set(parts.map((f) => f.id)) };
  const cut = o.whole ? (one ? [one] : []) : found.filter((f) => f.size > w * h * .015 && f.y1 - f.y0 > h * .15 && f.x1 - f.x0 > w * .08).sort((a, b) => b.size - a.size).slice(0, most).map((f) => ({ ...f, ids: new Set([f.id]) }));
  return cut.map((f) => {
    const width = f.x1 - f.x0 + 1, height = f.y1 - f.y0 + 1, data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y + f.y0) * w + x + f.x0, j = (y * width + x) * 4;
      if (!f.ids.has(mark[i])) continue;
      let edge = false; round(i, (k) => { if (mark[k] === PAPER) edge = true; });
      // a pixel at the edge is part ink and part paper: the paper is taken out of it, so that no pale line is left round it
      const a = edge ? Math.max(.05, ...[0, 1, 2].map((c) => (paper[c] > 127 ? (paper[c] - d[i * 4 + c]) / paper[c] : (d[i * 4 + c] - paper[c]) / (255 - paper[c])))) : 1;
      for (let c = 0; c < 3; c++) data[j + c] = Math.max(0, Math.min(255, Math.round((d[i * 4 + c] - (1 - a) * paper[c]) / a)));
      data[j + 3] = Math.round(255 * a);
    }
    return { width, height, data };
  });
}
/** the same picture no taller or wider than `most`, each new pixel the mean of those it stands for */
export function smaller(p: Picture, most: number): Picture {
  const s = Math.max(p.width, p.height) / most; if (s <= 1) return p;
  const width = Math.max(1, Math.round(p.width / s)), height = Math.max(1, Math.round(p.height / s)), data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const t = [0, 0, 0, 0]; let n = 0;
    for (let b = Math.floor(y * p.height / height); b < Math.max(Math.floor(y * p.height / height) + 1, Math.floor((y + 1) * p.height / height)); b++)
      for (let a = Math.floor(x * p.width / width); a < Math.max(Math.floor(x * p.width / width) + 1, Math.floor((x + 1) * p.width / width)); a++) {
        const i = (b * p.width + a) * 4, q = p.data[i + 3]; n++; t[3] += q; for (let c = 0; c < 3; c++) t[c] += p.data[i + c] * q;
      }
    const j = (y * width + x) * 4; data[j + 3] = Math.round(t[3] / n); if (t[3]) for (let c = 0; c < 3; c++) data[j + c] = Math.round(t[c] / t[3]);
  }
  return { width, height, data };
}

/** E-36: a picture made into a sprite as the daemons are drawn: the middle square of it, `side` across, in `colours`
 *  colours at most, each pixel either seen or not. Whatever it was, it is kept only as this. */
export function sprite(p: Picture, side = 64, colours = 16): Picture {
  const s = Math.min(p.width, p.height), x0 = (p.width - s) >> 1, y0 = (p.height - s) >> 1, sq = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) sq.set(p.data.subarray(((y0 + y) * p.width + x0) * 4, ((y0 + y) * p.width + x0 + s) * 4), y * s * 4);
  let q = smaller({ width: s, height: s, data: sq }, side);
  if (q.width < side) {   // too small: each pixel made a block
    const data = new Uint8Array(side * side * 4);
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) data.set(q.data.subarray(((Math.floor(y * q.height / side)) * q.width + Math.floor(x * q.width / side)) * 4, ((Math.floor(y * q.height / side)) * q.width + Math.floor(x * q.width / side)) * 4 + 4), (y * side + x) * 4);
    q = { width: side, height: side, data };
  }
  // the most used colours, four bits a channel, then each seen pixel the nearest of them
  const counts = new Map<number, number>(), d = q.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 128) { const k = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4); counts.set(k, (counts.get(k) ?? 0) + 1); }
  const palette = [...counts].sort((a, b) => b[1] - a[1]).slice(0, colours).map(([k]) => [((k >> 8) & 15) * 17, ((k >> 4) & 15) * 17, (k & 15) * 17]);
  const out = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128 || !palette.length) continue;
    let best = palette[0], far = Infinity;
    for (const c of palette) { const f = (c[0] - d[i]) ** 2 + (c[1] - d[i + 1]) ** 2 + (c[2] - d[i + 2]) ** 2; if (f < far) { far = f; best = c; } }
    out[i] = best[0]; out[i + 1] = best[1]; out[i + 2] = best[2]; out[i + 3] = 255;
  }
  return { width: side, height: side, data: out };
}
