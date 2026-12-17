// E-128: ALIAS -- a person's second name. Either signs in, and the alias is the one shown. What they made is kept under
// the account's name, so an alias is given, changed or taken back without touching any of it: the name becomes the alias
// as an answer leaves the site, and the name again as a request comes in (server.ts json and read).

/** whose name is shown as what, both ways */
export type Aliases = { shown: ReadonlyMap<string, string>; real: ReadonlyMap<string, string> };

const actor = (s: string, names: ReadonlyMap<string, string>): string => {
  const to = s.startsWith("person:") ? names.get(s.slice(7)) : undefined;
  return to === undefined ? s : `person:${to}`;
};
/** a JSON replacer: every "person:<name>", a value or a key, and a bare name where it says who did something */
export function outward(a: Aliases) {
  return (key: string, v: unknown): unknown => {
    // "wren is writing in that block": docs.ts and sheets.ts say who holds it
    if (typeof v === "string" && key === "error") return v.replace(/^\S+(?= is writing in )/, (n) => a.shown.get(n) ?? n);
    if (typeof v === "string") return key === "by" ? a.shown.get(v) ?? actor(v, a.shown) : actor(v, a.shown);
    if (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).some((k) => actor(k, a.shown) !== k))
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [actor(k, a.shown), x]));
    return v;
  };
}
/** what came in, with each alias the account's own name again */
export function inward<T>(v: T, a: Aliases): T {
  if (typeof v === "string") return actor(v, a.real) as T;
  if (Array.isArray(v)) return v.map((x) => inward(x, a)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [actor(k, a.real), inward(x, a)])) as T;
  return v;
}
