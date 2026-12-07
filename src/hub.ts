// The companion hub thinks as a daemon (POST /api/ai/say: its persona, the house's own models only). Its address and
// key are Fields' own, FIELDS_HUB_URL and FIELDS_HUB_KEY in ~/.fields.env, never in this repository.
// patient (C-763): nobody is waiting, so the house's strongest mind, and time to think
export type Say = (o: { species: number; name: string; how: string; about: string; ask: string; tokens: number; patient?: boolean }) => Promise<string>;

// what the hub itself cuts each part to: kept within, so nothing is lost without our knowing
const HOW = 2000, ABOUT = 8000, ASK = 600;

export function hubSay(hub: { url: string; key: string } | null, f: typeof fetch = fetch): Say {
  return async (o) => {
    if (!hub) throw new Error("Fields has no key to the hub yet");
    // a question longer than the hub takes is put whole into what the daemon knows
    const long = o.ask.length > ASK;
    const tail = long ? `\n\nThe message to answer, whole:\n${o.ask.slice(0, 6000)}` : "";
    const r = await f(hub.url.replace(/\/+$/, "") + "/api/ai/say", { method: "POST", signal: AbortSignal.timeout(o.patient ? 290_000 : 60_000),
      headers: { authorization: `Bearer ${hub.key}`, "content-type": "application/json" },
      body: JSON.stringify({ species: o.species, nickname: o.name, how: o.how.slice(0, HOW), about: o.about.slice(0, ABOUT - tail.length) + tail,
                             ask: long ? "Answer the message given whole above." : o.ask, tokens: o.tokens, ...(o.patient ? { patient: true } : {}) }) });
    const j = (await r.json().catch(() => ({}))) as { answer?: string; error?: string };
    if (!r.ok || !j.answer?.trim()) throw new Error(j.error ?? `the hub answered ${r.status}`);
    return j.answer.trim();
  };
}

export function hubEnv(text: string): { url: string; key: string } | null {
  const v: Record<string, string> = {};
  for (const l of text.split("\n")) { const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(l); if (m) v[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2"); }
  return v.FIELDS_HUB_URL && v.FIELDS_HUB_KEY ? { url: v.FIELDS_HUB_URL, key: v.FIELDS_HUB_KEY } : null;
}
