// E-171: THEORIA's sound: one player for the voices, and two in turn for the show's own tune, bells and hens. All are primed by a click,
// because a phone lets a player sound later only if it was started while a finger was down. Whether sound is on is kept here.
const KEY = "theoria-sound", base = "/api/theoria/";
const voice = new Audio(), fx = [new Audio(), new Audio()];
let on = true, primed = false, turn = 0, speaking = false, held = [];
try { on = localStorage.getItem(KEY) !== "off"; } catch { /* no store: it is on */ }

export const isOn = () => on;
/** is somebody in the middle of a line, even one that has been paused */
export const midLine = () => speaking;

export function setOn(v) {
  on = v;
  try { localStorage.setItem(KEY, v ? "on" : "off"); } catch { /* it holds for this visit */ }
  if (!v) { quiet(); hushed(); }
}

/** called in a click, before anything is to be heard */
export function prime() {
  if (primed || !on) return;
  primed = true;
  for (const p of [voice, ...fx]) { p.src = `${base}sound/hush.mp3`; p.play().catch((e) => { if (e.name === "NotAllowedError") primed = false; }); }
}

export function play(name) {
  if (!on || !primed) return;
  const p = fx.reverse()[0];
  p.volume = name === "laugh" || name === "cheer" ? 0.45 : name === "theme" || name === "end" ? 0.6 : 0.5;
  p.src = `${base}sound/${name}.mp3`;
  p.play().catch(() => {});
}

/** Says a clip, then calls `then` with true; with false when it can't be heard, so the words can keep their own time. */
export function say(show, clip, then) {
  const mine = ++turn;
  let last = -1, watch = null;
  const over = (heard) => { if (mine !== turn) return; clearInterval(watch); turn++; speaking = false; then(heard); };
  if (!on || !primed || !clip) return void setTimeout(() => over(false));
  speaking = true;
  voice.onended = () => over(true);
  voice.onerror = () => over(false);
  voice.src = `${base}${encodeURIComponent(show)}/${clip}.mp3`;
  voice.play().catch((e) => { if (e.name !== "AbortError") over(false); });
  // a line that stops coming, on a poor connection, is not waited for
  watch = setInterval(() => { if (mine !== turn) return clearInterval(watch); if (voice.paused) return; if (voice.currentTime === last) over(false); last = voice.currentTime; }, 6000);
}

const drop = (...ps) => { for (const p of ps) p.pause(); held = held.filter((p) => !ps.includes(p)); };
export function quiet() { turn++; speaking = false; drop(voice); }
/** the show's own sounds stop, whatever is being said */
export function hushed() { drop(...fx); }
/** everything that is sounding waits, and `resume` takes it up where it was */
export function hold() { const now = [voice, ...fx].filter((p) => !p.paused); for (const p of now) p.pause(); held = [...new Set([...held, ...now])]; }
export function resume() { for (const p of held) p.play().catch(() => {}); held = []; }

/** fetches a scene's clips ahead of their turn */
export function ready(show, clips) { if (on) for (const c of clips) fetch(`${base}${encodeURIComponent(show)}/${c}.mp3`).catch(() => {}); }
