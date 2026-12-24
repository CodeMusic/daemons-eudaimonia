// What the Tiiny might draw for a logo (E-162), for the tests that need one.
import type { Picture } from "../src/png.ts";

/** green paper with a red roof and, apart from it, a wall under it; a speck in a corner */
export function barn(paper = [190, 250, 212]): Picture {
  const width = 200, height = 200, data = new Uint8Array(width * height * 4);
  const box = (x0: number, y0: number, x1: number, y1: number, c: number[]) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set([...c, 255], (y * width + x) * 4); };
  box(0, 0, 200, 200, paper); box(40, 40, 160, 90, [220, 30, 30]); box(60, 100, 140, 170, [220, 30, 30]); box(195, 195, 197, 197, [20, 20, 20]);
  return { width, height, data };
}
