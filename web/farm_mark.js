// THE FARM'S LOGO (E-162): ours, a seed that is also a musical note, in lines. The user chose it, 2026-12-24. The site
// writes the farm's colours into it (src/farm_marks.ts); SETTINGS draws it in the page, so it changes as a colour is tried.
const draw = (seed, green, soil, more = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"${more}>`
  + '<mask id="vein"><rect width="100" height="100" fill="#fff"/><path d="M57 28C66 33 74 39 80 47" stroke="#000" stroke-width="2.4" stroke-linecap="round" fill="none"/></mask>'
  + `<path d="M8 68Q28 56 46 58M60 58Q76 57 92 68" stroke="${soil}" stroke-width="4" stroke-linecap="round" fill="none"/>`
  + `<path d="M53 76V14" stroke="${green}" stroke-width="5" stroke-linecap="round"/>`
  + `<ellipse cx="40" cy="80" rx="16" ry="11.5" transform="rotate(-24 40 80)" fill="${seed}"/>`
  + `<path d="M53 13C58 28 86 25 85 54C69 53 54 45 53 29Z" fill="${green}" mask="url(#vein)"/><path d="M53 48C48 50 30 50 26 33C40 31 51 36 53 48Z" fill="${green}"/></svg>`;

/** @param {{accent: string, ok: string}} c */
export const sprout = (c) => draw(c.accent, c.ok, "#b98a5a");
export const sproutQuiet = () => draw("#8c8c8c", "#8c8c8c", "#8c8c8c", ' opacity=".3"');
