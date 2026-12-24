// THE SEED (E-83): the will, planted. Five drawings, from a seed to a flower, by how much of the promised work is finished.
const LEAF = [[1, "M60 126c-4-14-16-16-24-14 2 10 12 18 24 14z"], [2, "M60 112c4-14 16-16 24-14-2 10-12 18-24 14z"], [3, "M60 88c-4-14-16-16-24-14 2 10 12 18 24 14z"]];
const TOP = [150, 122, 94, 66, 36];
/** how far it has grown, in words: said to a reader, and under the drawing */
export const STAGES = ["planted", "begun", "under way", "nearly there", "all finished"];

export function seed(stage) {
  const k = Math.max(0, Math.min(4, Number(stage) || 0)), s = document.createElement("span");
  s.className = "seed"; s.setAttribute("role", "img"); s.setAttribute("aria-label", `A seed, ${STAGES[k]}`);
  s.innerHTML = '<svg viewBox="0 0 120 170"><path d="M14 150h92" stroke="#b98a5a" stroke-width="5" stroke-linecap="round"/><ellipse cx="60" cy="156" rx="9" ry="6" fill="var(--accent)"/>'
    + (k ? `<path d="M60 150V${TOP[k]}" stroke="var(--ok)" stroke-width="5" stroke-linecap="round"/>` : "")
    + LEAF.filter(([n]) => k >= n).map(([, d]) => `<path d="${d}" fill="var(--ok)"/>`).join("")
    + (k === 4 ? [0, 72, 144, 216, 288].map((a) => `<ellipse cx="60" cy="24" rx="8" ry="13" fill="var(--bad)" transform="rotate(${a} 60 36)"/>`).join("") + '<circle cx="60" cy="36" r="7" fill="var(--accent)"/>' : "") + "</svg>";
  return s;
}
/** "4 of 9 promised tickets finished · 1 doubt open" */
export function grown(m) {
  const g = m.growth, open = m.doubts.filter((d) => !d.settled).length;
  return [!g ? "Its tickets can't be counted just now" : g.total ? `${g.finished} of ${g.total} promised ${g.total === 1 ? "ticket" : "tickets"} finished` : g.letGo ? "Every promised ticket was let go" : "No tickets promised",
          g?.total && g.letGo ? `${g.letGo} let go` : "", open ? `${open} ${open === 1 ? "doubt" : "doubts"} open` : ""].filter(Boolean).join(" \u00B7 ");
}
