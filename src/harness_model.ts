// TALKING TO THE MODEL (E-152): one turn asked and answered, for every kind of harness, and what it cost written down before
// the next is asked. All four speak the same chat with tools; Ollama is asked in its own way, because only there can it be told
// how much to keep in mind, and otherwise it quietly forgets the start of what it was given. The key goes to the address it was
// given for and nowhere else: no redirect is followed.
import { request as http, type IncomingHttpHeaders } from "node:http";
import { request as https } from "node:https";
import type { Ledger } from "./harness_ledger.ts";
import { endpoints, goesOut, type Harness, money, readiness } from "./harnesses.ts";

export type Call = { id: string; name: string; args: Record<string, unknown>; bad?: string };
export type Msg = { role: "system" | "user"; content: string } | { role: "assistant"; content: string; calls: Call[] } | { role: "tool"; id: string; name: string; content: string };
export type Tool = { name: string; description: string; parameters: Record<string, unknown> };
export type Turn = { text: string; calls: Call[]; cut: boolean };
/** the run can't go on: `money` is spent, the `model` can't be used, or it was `stopped` */
export class Halt extends Error { readonly why: "money" | "model" | "stopped"; constructor(why: "money" | "model" | "stopped", words: string) { super(words); this.why = why; } }

type Answer = { status: number; headers: IncomingHttpHeaders; body: string };
/** one question over HTTP. No limit on how long the first word takes but `wait`: a model at home thinks for minutes */
export function post(url: string, key: string, body: unknown, o: { wait: number; signal?: AbortSignal }): Promise<Answer> {
  return new Promise((done, no) => {
    const data = body === undefined ? undefined : JSON.stringify(body), u = new URL(url);
    const q = (u.protocol === "https:" ? https : http)(u, { method: data === undefined ? "GET" : "POST", signal: o.signal, headers: { Accept: "application/json", ...(data === undefined ? {} : { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) }), ...(key ? { Authorization: `Bearer ${key}` } : {}) } }, (r) => {
      const parts: Buffer[] = []; let n = 0;
      r.on("data", (d: Buffer) => { n += d.length; if (n > 32 << 20) q.destroy(new Error("its answer is too long")); else parts.push(d); });
      r.on("end", () => { clearTimeout(t); done({ status: r.statusCode ?? 0, headers: r.headers, body: Buffer.concat(parts).toString("utf8") }); });
      r.on("error", no);
    });
    const t = setTimeout(() => q.destroy(new Error("it took too long")), o.wait);
    q.on("error", (e) => { clearTimeout(t); no(e); });
    q.end(data);
  });
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
function argsOf(v: unknown): Pick<Call, "args" | "bad"> {
  if (v && typeof v === "object" && !Array.isArray(v)) return { args: v as Record<string, unknown> };
  if (typeof v !== "string" || !v.trim()) return { args: {} };
  try { const o = JSON.parse(v); return o && typeof o === "object" && !Array.isArray(o) ? { args: o } : { args: {}, bad: "Its arguments are not an object." }; } catch { return { args: {}, bad: "Its arguments were not whole JSON. Send it again, and shorter if it was long." }; }
}
/** every whole {...} in some words */
function* objects(s: string): Generator<{ v: any; from: number; to: number }> {
  for (let i = s.indexOf("{"); i >= 0; i = s.indexOf("{", i + 1)) {
    let deep = 0, quoted = false;
    for (let j = i; j < s.length; j++) {
      const ch = s[j];
      if (quoted) { if (ch === "\\") j++; else if (ch === '"') quoted = false; } else if (ch === '"') quoted = true; else if (ch === "{") deep++;
      else if (ch === "}" && --deep === 0) { try { yield { v: JSON.parse(s.slice(i, j + 1)), from: i, to: j + 1 }; i = j; } catch { /* not JSON */ } break; }
    }
  }
}
/** a small model often writes its call in its words instead of making it: taken when it names a tool there is */
export function callsIn(text: string, names: string[]): { calls: Call[]; text: string } {
  const calls: Call[] = []; let first = -1;
  for (const { v, from } of objects(text)) {
    const f = v?.function && typeof v.function === "object" ? v.function : v, name = f?.name ?? f?.tool, a = f?.arguments ?? f?.parameters ?? f?.args ?? f?.input;
    if (typeof name === "string" && names.includes(name)) { if (first < 0) first = from; calls.push({ id: `w${calls.length + 1}`, name, ...argsOf(a) }); }
  }
  return calls.length ? { calls, text: text.slice(0, first).replace(/(```(json|tool_call|tool_code)?|<tool_call>|\[TOOL_(REQUEST|CALLS)\])\s*$/i, "").trim() } : { calls, text };
}
/** what it thought to itself is not what it said */
const aloud = (s: string) => s.replace(/<think(ing)?>[\s\S]*?<\/think(ing)?>/gi, "").replace(/^[\s\S]*?<\/think(ing)?>/i, "").trim();

const LETTERS = 3.2;                 // to a token, near enough to fit a conversation in; money is reckoned on a byte to a token, since none is less
// it was never reached, so it can't have been charged for
const NOT_REACHED = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "EHOSTDOWN", "ENETUNREACH", "ENETDOWN"]);
const GATEWAY = new Set([502, 504, 522, 524]);   // something between gave up waiting: what it asked may have answered
const size = (v: unknown) => JSON.stringify(v).length;
const FORGOT = "(left out to make room: ask again if you need it)";

export type Talk = { h: Harness; key: string; ledger: Ledger; run: string; lane: string; ticket: string; signal?: AbortSignal; log?: (words: string) => void;
  /** seconds between tries when it is busy; how long one answer may take */ pause?: number; wait?: number };
export class Mind {
  private readonly o: Talk; private room = 0; private most: number; turns = 0; used = { in: 0, out: 0, cost: 0 };
  constructor(o: Talk) { this.o = o; this.most = 8000; }
  /** how many letters it can be told at once, near enough */
  async holds(): Promise<number> { this.room ||= await this.fits(); return this.room * LETTERS; }

  /** how much it can keep in mind, in tokens, as its kind says; 32,000 where nobody says */
  private async fits(): Promise<number> {
    const { h, key, signal } = this.o, at = endpoints(h.kind, h.url), ask = async (url: string, b?: unknown) => JSON.parse((await post(url, key, b, { wait: 15_000, signal })).body);
    try {
      if (h.kind === "ollama") {
        const m = (await ask(at.models.replace(/\/api\/tags$/, "/api/show"), { model: h.model })).model_info ?? {}, n = num(Object.entries(m).find(([k]) => k.endsWith(".context_length"))?.[1]);
        return Math.min(n || 8192, 32_768);
      }
      if (h.kind === "lmstudio") { const m = (await ask(new URL("/api/v0/models", h.url).href)).data?.find((x: any) => x.id === h.model); return num(m?.loaded_context_length) || Math.min(num(m?.max_context_length) || 8192, 8192); }
      if (h.kind === "openrouter") return Math.min(num((await ask(at.models)).data?.find((x: any) => x.id === h.model)?.context_length) || 32_000, 200_000);
    } catch { /* it doesn't say */ }
    return 32_000;
  }

  /** the conversation made to fit: the first words stay, and the oldest answers from tools go first */
  private fit(all: Msg[], tools: Tool[], room: number): Msg[] {
    const most = Math.max((room - Math.min(this.most, room / 3)) * LETTERS - size(tools), 4000), out = all.map((m) => ({ ...m }));
    let n = size(out);
    for (let i = 2; i < out.length - 3 && n > most; i++) { const m = out[i]; if (m.role === "tool" && m.content.length > 200) { n -= m.content.length - FORGOT.length; m.content = FORGOT; } }
    for (let i = 2; i < out.length - 3 && n > most; i++) { const m = out[i]; if (m.role === "assistant") for (const c of m.calls) for (const [k, v] of Object.entries(c.args)) if (typeof v === "string" && v.length > 400) { n -= v.length - FORGOT.length; c.args = { ...c.args, [k]: FORGOT }; } }
    for (let i = 1; i < out.length && n > most; i++) { const m = out[i]; if (m.role !== "assistant" && m.content.length > most / 3) { const keep = Math.floor(most / 3); n -= m.content.length - keep; m.content = `${m.content.slice(0, keep)}\n... ${FORGOT}`; } }
    return out;
  }

  /** one turn. Throws Halt when there can be no next one */
  async say(all: Msg[], tools: Tool[]): Promise<Turn> {
    const { h, key, ledger, signal } = this.o, at = endpoints(h.kind, h.url), names = tools.map((t) => t.name);
    for (let tries = 0, tight = 0; ; ) {
      if (signal?.aborted) throw new Halt("stopped", String(signal.reason ?? "it was stopped"));
      const now = readiness(h, ledger.today(h.id).spent);
      if (!now.runs) throw new Halt("money", now.why);
      this.room ||= await this.fits();
      const said = this.fit(all, tools, this.room), price = h.price ?? { in: 0, out: 0 };
      let most = Math.min(this.most, Math.floor(this.room / 3));
      const reads = Buffer.byteLength(JSON.stringify(this.body(said, tools, most)));
      if (now.costs) {   // the dearest this turn could be, against what is left of the day
        const spare = now.left - reads * price.in / 1e6;
        if (price.out > 0) most = Math.min(most, Math.floor(spare / (price.out / 1e6)));
        if (spare <= 0 || most < 500) throw new Halt("money", `the next question could cost more than the ${money(now.left)} left of its ${money(h.most)} for today`);
      }
      let r: Answer;
      const dearest = (reads * price.in + most * price.out) / 1e6;
      // asked, and no answer that says what it cost: it is counted as the most it could be
      const unsaid = () => { if (!now.costs) return; ledger.add({ ...row, in: 0, out: 0, cost: dearest }); this.used.cost += dearest; this.o.log?.(`it did not say what that cost: ${money(dearest)} is counted, the most it could be`); };
      const row = { run: this.o.run, harness: h.id, lane: this.o.lane, ticket: this.o.ticket };
      try { r = await post(at.chat, key, this.body(said, tools, most), { wait: this.o.wait ?? 25 * 60_000, signal }); }
      catch (e) {
        if (!NOT_REACHED.has(String((e as { code?: unknown }).code))) unsaid();
        if (signal?.aborted) throw new Halt("stopped", String(signal.reason ?? "it was stopped"));
        if (++tries > 3) throw new Halt("model", `it does not answer (${(e as Error).message})`);
        await this.rest(tries); continue;
      }
      let v: any = null;
      try { v = JSON.parse(r.body); } catch { /* said below */ }
      const wrong = r.status !== 200 ? r.status : v?.error && !v.choices && !v.message ? num(v.error.code) || 500 : !v ? 500 : 0;
      if (wrong) {
        if (GATEWAY.has(r.status) || (r.status === 200 && !v)) unsaid();
        const words = String(v?.error?.message ?? v?.error ?? v?.message ?? "").slice(0, 600);
        if (wrong === 401 || wrong === 403) throw new Halt("model", "it refuses the key");
        if (wrong === 402) throw new Halt("money", "its account has no money left");
        if ([400, 413, 422, 500].includes(wrong) && /context|too (long|large|many tokens)|maximum.*tokens|n_ctx|exceed/i.test(words) && tight++ < 3) { this.room = Math.floor(this.room / 2); this.o.log?.(`it can keep less in mind: ${this.room} tokens now`); continue; }
        if (wrong >= 300 && wrong < 500 && wrong !== 408 && wrong !== 429) throw new Halt("model", `it answers ${wrong}${words ? `: ${words.replace(/\s+/g, " ").slice(0, 160)}` : ""}`);
        if (++tries > 4) throw new Halt("model", `it answers ${wrong}, again and again`);
        await this.rest(tries, Number(r.headers["retry-after"])); continue;
      }
      const u = v.usage ?? {}, i = num(u.prompt_tokens ?? v.prompt_eval_count), o = num(u.completion_tokens ?? v.eval_count);
      // OpenRouter's own word is what it charged. Of any other: the dearest of what it says and what its tokens come to by the
      // price, and tokens it does not say are the most they could be
      const says = num(u.cost) + (u.is_byok ? num(u.cost_details?.upstream_inference_cost) : 0), word = h.kind === "openrouter" && typeof u.cost === "number";
      const cost = word ? says : Math.max(says, num(Number(r.headers["x-litellm-response-cost"])), ((i || reads) * price.in + (o || most) * price.out) / 1e6);
      ledger.add({ ...row, in: i, out: o, cost });
      this.turns++; this.used.in += i; this.used.out += o; this.used.cost += cost;
      if (cost > dearest * 1.02 + 1e-9) throw new Halt("money", `one question cost ${money(cost)}, and by its prices ${money(dearest)} was the most it could: put its prices right on its page`);
      const m = h.kind === "ollama" ? v.message : v.choices?.[0]?.message, end = h.kind === "ollama" ? v.done_reason : v.choices?.[0]?.finish_reason;
      let text = aloud(typeof m?.content === "string" ? m.content : Array.isArray(m?.content) ? m.content.map((p: any) => p?.text ?? "").join("") : "");
      let calls: Call[] = (Array.isArray(m?.tool_calls) ? m.tool_calls : []).slice(0, 12).map((c: any, n: number) => ({ id: String(c?.id || `c${this.turns}-${n}`), name: String(c?.function?.name ?? ""), ...argsOf(c?.function?.arguments) }));
      if (!calls.length && text) { ({ calls, text } = callsIn(text, names)); calls = calls.map((c, n) => ({ ...c, id: `w${this.turns}-${n}` })); }
      return { text, calls, cut: end === "length" };
    }
  }

  private body(all: Msg[], tools: Tool[], most: number): Record<string, unknown> {
    const { h } = this.o, own = h.kind === "ollama";
    const messages = all.map((m) => m.role === "assistant" ? { role: m.role, content: m.content, ...(m.calls.length ? { tool_calls: m.calls.map((c) => (own ? { function: { name: c.name, arguments: c.args } } : { id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } })) } : {}) }
      : m.role === "tool" ? { role: m.role, content: m.content, ...(own ? { tool_name: m.name } : { tool_call_id: m.id }) } : { role: m.role, content: m.content });
    const b = { model: h.model, messages, stream: false, ...(tools.length ? { tools: tools.map((t) => ({ type: "function", function: t })) } : {}) };
    if (own) return { ...b, options: { num_ctx: this.room, num_predict: most } };
    return { ...b, max_tokens: most,
      // no provider dearer than the price it was tested at, and none that would drop the tools without a word
      ...(h.kind === "openrouter" ? { provider: { require_parameters: true, ...(h.price ? { max_price: { prompt: h.price.in, completion: h.price.out } } : {}) } } : {}),
      // the house's LiteLLM passes a question it can't answer on to a mind that costs money: not for this
      ...(h.kind === "openai" && !goesOut(h) ? { disable_fallbacks: true } : {}) };
  }
  private rest(tries: number, asked = NaN): Promise<void> {
    const s = Math.min(asked > 0 ? asked : (this.o.pause ?? 5) * 2 ** (tries - 1), 120);
    return new Promise((ok) => { const t = setTimeout(done, s * 1000), sig = this.o.signal; function done() { clearTimeout(t); sig?.removeEventListener("abort", done); ok(); } sig?.addEventListener("abort", done); });
  }
}
