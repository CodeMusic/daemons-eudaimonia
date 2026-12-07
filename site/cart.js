// E-46: the playground sends no game. The player's own cart file is made into DAEMONS here, in the browser, by the
// release's patch (BPS, published with every release) -- or is a DAEMONS file already, which is how a DEBUG build is
// played, for no patch makes one. Nothing of the file is sent anywhere. No DOM: the tests import it too.

const GAME = { content: "FireRed", context: "LeafGreen" };
const TITLE = { "CONTENT": "content", "CONTEXT": "context", "CONTENT DBG": "content_debug", "CONTEXT DBG": "context_debug" };
export const EDITION = (build) => build.replace("_debug", "");
const called = (build) => EDITION(build).toUpperCase() + (build.endsWith("_debug") ? " DEBUG" : "");

/** The DAEMONS build a file already is ("content", "context_debug"...), by the title in a cart's header; else null. */
export function daemonsBuild(bytes) {
  if (!bytes || bytes.length < 0xc0) return null;
  return TITLE[String.fromCharCode(...bytes.subarray(0xa0, 0xac)).replace(/\0+$/, "")] ?? null;
}

/** What a file is to the build that is wanted: { ready, release } it is that build, and the release's own or not; { patch } this makes it; { no: why }. */
export function cartFit(bytes, build, patches, crc32Hex) {
  if (!bytes || bytes.length < 1 << 20 || bytes.length > 32 << 20) return { no: "That isn't a Game Boy Advance game." };
  const is = daemonsBuild(bytes);
  if (is === build) { const crc = crc32Hex(bytes); return { ready: true, release: patches.some((p) => p.target === crc) }; }
  if (is) return { no: `That is DAEMONS ${called(is)}, and this is ${called(build)}.` };
  if (build.endsWith("_debug"))
    return { no: `A DEBUG game can't be made from a cart. Choose the ${called(build)} file itself, if you have one.` };
  const crc = crc32Hex(bytes), patch = patches.find((p) => p.source === crc);
  if (patch) return { patch };
  const fits = patches.map((p) => p.fits).join(" or ");
  return { no: fits ? `That isn't a ${GAME[build]} this release fits. It fits ${fits}, as dumped from the cart and unchanged.`
                    : `This release has no patch for ${called(build)}.` };
}

// ---- the file, kept in this browser alone, under the build it is for -------------------------------------------------
const DB = "daemons-playground-carts";
function store(mode, use) {
  return new Promise((done, fail) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("carts");
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const db = open.result;
      let req;
      try {
        const tx = db.transaction("carts", mode);
        req = use(tx.objectStore("carts"));
        tx.oncomplete = () => { db.close(); done(req.result); };
        tx.onerror = tx.onabort = () => { db.close(); fail(tx.error); };
      } catch (e) { db.close(); fail(e); }
    };
  });
}
/** { name, bytes } or null; a private window, or no room, keeps nothing. */
export const keptCart = (build) => store("readonly", (s) => s.get(build)).then((c) => c ?? null, () => null);
export const keepCart = (build, cart) => store("readwrite", (s) => s.put(cart, build)).then(() => true, () => false);
export const forgetCart = (build) => store("readwrite", (s) => s.delete(build)).then(() => true, () => false);
