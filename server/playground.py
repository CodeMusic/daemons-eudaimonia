#!/usr/bin/env python3
"""The DAEMONS playground's server: the game in a browser, the companion beside it, what's new in each release.

    ./bindEudaimonia.sh                       the usual way (this, on port 4740)
    python3 server/playground.py              the latest release's patches, from ../DAEMONS' ROM RELEASE
    python3 server/playground.py --port 8000
    python3 server/playground.py --companion http://localhost:8081/   the COMPANION tab's site (default: its own export)
    python3 server/playground.py --no-companion       the tab on its site's own server, not the playground's companion

The page (site/index.html) asks for the edition, DEBUG or not, and a .sav to start from (or none: a new game); plays it
in the page on EmulatorJS's mGBA core, loaded from EmulatorJS's own CDN; keeps the save between visits and downloads it
at any time; and has the companion and the release notes in tabs beside the game.

THE COMPANION TAB IS A COMPANION OF THE PLAYGROUND'S OWN (DAEMONS T-428, companion C-169), never the user's: one for each
build (CONTENT 4731, CONTEXT 4732, their DEBUG builds 4733 and 4734), each with its own database under data/companions/
and, for its save, the browser's -- the page posts the game's save here (POST /save/<build>.sav, into data/saves/)
whenever it changes, and asks its companion to SYNC as the tab opens. A daemon SENT AWAY in the game is taken by that
SYNC, and the save the companion wrote goes back into the game. Each companion is daemons-companion's own server (beside
DAEMONS, linked as DAEMONS/companion), started the first time its build asks for it and stopped with this one. It listens
on this machine only: the companion's site reaches it through this server, at /companion/<build>/, so a phone on the
tailnet uses it with no pairing -- and what only the Mac may do (pairing, its dialogs, the network, the save's path)
is refused here. --no-companion leaves the tab on the companion site's own server, as before.

THE COMPANION'S SITE IS THE PLAYGROUND'S OWN TOO: a static web export of daemons-companion's app (expo export --platform
web, into data/companion-site/), made as this starts and again whenever the companion's HEAD has moved since the last
one -- from what is committed there alone (its app/, server/src and server/data at that commit, taken with git archive
into data/companion-src/), never from what a session has half-written in the shared checkout -- and served from here --
/companion-site/, the page's own origin, so the tab needs no Expo dev server and a phone loads one minified bundle. The
export names its files from the root (/_expo/..., /assets/...; its app.json sets no baseUrl), and this site has neither,
so they are served there.
--companion URL shows another site instead (the Expo dev server's, http://localhost:8081/, to work on the companion);
with no export to be had -- no app installed, no Node, or the export failed -- the tab falls back to this host's 8081.

THE GAME PLAYED HERE IS REPORTED TO THE HOUSEHOLD'S HUB (C-494; the hub's half is C-478, daemons-companion
server/src/game/inplay.ts), where THE ENGINE ROOM lists the games in play: a heartbeat every five seconds as source
"playground", the save with it whenever it changed (the hub reads it as the trainer card does, in memory, and writes it
nowhere), the screen now and then, and a goodbye as the page is left. The page never holds the hub's key: it asks here
(/inplay/...), and this server adds the key its machine keeps -- DAEMONS_HUB_URL and DAEMONS_HUB_KEY in the environment,
else in $PLAYGROUND_HUB_ENV, ~/.eudaimonia-site.env or ~/.redmine.env. With none, or with --no-inplay, nothing is reported.

THE WIRE'S HOST IS THE PAGE (E-22; DAEMONS docs/wire-spike.md 1): a person in the town says a line a mind wrote, when
something outside the cartridge is listening. The page (site/wire.js) finds the game's memory in the emulator, keeps the
handshake, and when the game asks -- only with THE WIRE turned on in it -- posts who was talked to and where (POST
/wire/line). This server names the map as the hub wants it (the folder and the town's name, read from DAEMONS' engineGba at
that moment) and carries the ask to the same hub with the same key (its POST /api/wire/line, C-569: one mind and one
checker for every host); the line comes back wrapped and encoded, and the page writes it into the game. One ask at a
time. With no hub, with --no-wire, or asked by the public name, there is no host and people say their written lines.

THIS SENDS NO GAME (E-46). The player gives the page their own cart's file; the page makes it into DAEMONS with the
release's BPS patch (GET /patch/<release>/<file>, published with every release anyway), or plays a DAEMONS file they already
have (how a DEBUG build is played), and keeps it in their browser alone. The patches are read from DAEMONS' ROM RELEASE/
(beside this repository: ../DAEMONS, or $DAEMONS_ROOT) at the moment they are asked for -- the newest release each time.
THE EASTER EGG is the one exception (the user, 2026-12-06): EUDAIMONIA's own, behind its password, handed to this page.
This server still answers only this machine, the private ranges a LAN uses and the tailnet (100.64.0.0/10,
fd7a:115c:a1e0::/48), and the house's proxy for its public name. Anything else is refused before a byte is read.
"""
import argparse, hashlib, http.client, http.server, ipaddress, json, os, re, shutil, signal, socket, struct, subprocess, sys
import threading, time, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))   # through DAEMONS/eudaimonia's symlink to the repo
DAEMONS = os.environ.get("DAEMONS_ROOT") or os.path.join(os.path.dirname(ROOT), "DAEMONS")
SITE = os.path.join(ROOT, "site")
RELEASES = os.path.join(DAEMONS, "ROM RELEASE")
TAILNET = [ipaddress.ip_network("100.64.0.0/10"), ipaddress.ip_network("fd7a:115c:a1e0::/48")]
DATA = os.path.join(ROOT, "data")               # gitignored: the browser's saves, and the playground's own companions
COMPANION = os.environ.get("COMPANION_ROOT") or os.path.join(DAEMONS, "companion")
BUILDS = {"content": "daemonsContent", "context": "daemonsContext",
          "content_debug": "daemonsContent_debug", "context_debug": "daemonsContext_debug"}
SAVE_MOST = 256 * 1024                          # a save is 128 KB (mGBA's, 16 bytes more); anything near this is not one
BEAT_MOST, FRAME_MOST = 512 * 1024, 400 * 1024  # C-494: a heartbeat with a save in base64; a screen, as the hub takes it
INPLAY_ID = re.compile(r"^playground-[A-Za-z0-9._-]{1,52}$")


def hub_env():
    """C-494: the household hub's address and this machine's key for it -- the environment first, then the first env file
    that names both; None when there is none (the game is then reported nowhere)."""
    if os.environ.get("DAEMONS_HUB_URL") and os.environ.get("DAEMONS_HUB_KEY"):
        return os.environ["DAEMONS_HUB_URL"].rstrip("/"), os.environ["DAEMONS_HUB_KEY"]
    for f in (os.environ.get("PLAYGROUND_HUB_ENV"), "~/.eudaimonia-site.env", "~/.redmine.env"):
        f = f and os.path.expanduser(f)
        if not f or not os.path.isfile(f):
            continue
        v = {}
        with open(f, encoding="utf-8", errors="replace") as fh:
            for line in fh:
                m = re.match(r"^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$", line)
                if m:
                    v[m[1]] = re.sub(r"^([\"'])(.*)\1$", r"\2", m[2])
        if v.get("DAEMONS_HUB_URL") and v.get("DAEMONS_HUB_KEY"):
            return v["DAEMONS_HUB_URL"].rstrip("/"), v["DAEMONS_HUB_KEY"]
    return None


def to_hub(hub, path, body, kind, timeout=15):
    """C-494: one call to the hub with this machine's key: (status, the bytes it answered)."""
    u = urllib.parse.urlsplit(hub[0] + path)
    c = (http.client.HTTPSConnection if u.scheme == "https" else http.client.HTTPConnection)(u.hostname, u.port, timeout=timeout)
    c.request("POST", u.path, body=body, headers={"Authorization": "Bearer " + hub[1], "Content-Type": kind})
    r = c.getresponse()
    return r.status, r.read()


WIRE_MOST = 2048                                # E-22: an ask is a few numbers and a name
WIRE_WAIT = 17                                  # E-69: the page waits 18 s for a line, and the game 20
WIRE_BUSY = threading.Lock()                    # one line at a time: the hub's mind is one small machine


def wire_maps(root=None):
    """E-22: {(map group, map number): (the map's folder, the town's name as the game prints it or None)}, from DAEMONS'
    engineGba as it is now -- tools/wire_bridge.py's map_names(). Read again when map_groups.json changes; {} without it."""
    gba = os.path.join(root or DAEMONS, "engineGba")
    groups_file = os.path.join(gba, "data", "maps", "map_groups.json")
    try:
        stamp = (groups_file, os.path.getmtime(groups_file))
    except OSError:
        return {}
    if wire_maps.kept[0] == stamp:
        return wire_maps.kept[1]
    try:
        with open(groups_file, encoding="utf-8") as f:
            groups = json.load(f)
        try:
            with open(os.path.join(gba, "src", "data", "region_map", "region_map_sections.json"), encoding="utf-8") as f:
                towns = {x["id"]: x.get("name") for x in json.load(f)["map_sections"]}
        except (OSError, ValueError, KeyError, TypeError):
            towns = {}
        names = {}
        for g, group in enumerate(groups["group_order"]):
            for n, folder in enumerate(groups[group]):
                town = None
                try:
                    with open(os.path.join(gba, "data", "maps", folder, "map.json"), encoding="utf-8") as f:
                        town = towns.get(json.load(f).get("region_map_section"))
                except (OSError, ValueError):
                    pass
                names[(g, n)] = (folder, town)
    except (OSError, ValueError, KeyError, TypeError):
        return {}
    wire_maps.kept = (stamp, names)
    return names


wire_maps.kept = (None, {})


def wire_ask(b, maps):
    """E-22: the page's ask made into the hub's (POST /api/wire/line), or a sentence saying what is wrong with it."""
    try:
        group, num, local = int(b.get("mapGroup")), int(b.get("mapNum")), int(b.get("localId"))
    except (TypeError, ValueError, AttributeError, OverflowError):   # OverflowError: JSON's Infinity
        return "an ask is mapGroup, mapNum and localId, as the game holds them"
    if not 0 <= local <= 255:
        return "localId is the person's local id, 0 to 255"
    where = maps.get((group, num))
    if not where or not re.fullmatch(r"[A-Za-z0-9_]{1,40}", where[0]):
        return "no such map in this game"
    ask = {"map": where[0], "localId": local, "edition": "CONTEXT" if str(b.get("edition") or "").lower() == "context" else "CONTENT"}
    if where[1]:
        ask["town"] = str(where[1])[:30]
    name = b.get("name")
    if isinstance(name, str) and re.fullmatch(r"[A-Za-z0-9 ]{1,7}", name.strip()):
        ask["name"] = name.strip()
    return ask


def allowed(host):
    try:
        ip = ipaddress.ip_address(host.split("%")[0])
    except ValueError:
        return False
    if getattr(ip, "ipv4_mapped", None):
        ip = ip.ipv4_mapped
    return ip.is_loopback or ip.is_private or any(ip in n for n in TAILNET if n.version == ip.version)


def our_host(host_or_url):
    """A Host or an Origin that is this machine's kind of name -- an address, localhost, .local, .ts.net or a bare name
    -- as the companion's server checks (ourHost): a look-alike name pointed here (DNS rebinding) is refused, and so is
    another site's page asking a tester's browser to post a save or drive the companion."""
    name = (host_or_url or "").strip().lower()
    if not name:
        return True
    if name == "null":
        return False
    try:
        name = urllib.parse.urlsplit(name if "://" in name else "http://" + name).hostname or ""
    except ValueError:
        return False
    if not name:
        return False
    if re.fullmatch(r"[0-9.]+", name) or ":" in name:
        return True
    return name == "localhost" or name.endswith(".local") or name.endswith(".ts.net") or "." not in name


# E-20: the public name the house's web server proxies to this player (play.daemons.codemusic.ca), so THE EASTER EGG plays
# from away. Taken only on a request that carries a proxy's hops, from an allowed address -- the proxy in the house.
PUBLIC_HOSTS = {h.strip().lower() for h in os.environ.get("PLAYGROUND_PUBLIC_HOSTS", "play.daemons.codemusic.ca").split(",") if h.strip()}
HOPS = ("Forwarded", "X-Forwarded-For", "X-Real-IP")


def public_name(host_or_url):
    try:
        s = (host_or_url or "").strip().lower()
        return (urllib.parse.urlsplit(s if "://" in s else "https://" + s).hostname or "") in PUBLIC_HOSTS
    except ValueError:
        return False


def version_key(name):
    """v11.306.3 -> (11, 306, 3); a sealed group, v11.305.x, holds that bible's last release: after all its numbers."""
    m = re.match(r"v(\d+)\.(\d+)\.(\d+|x)$", name)
    if not m:
        return None
    return (int(m[1]), int(m[2]), 10 ** 6 if m[3] == "x" else int(m[3]))


def releases(base):
    """Every release folder under ROM RELEASE/, newest first: (name, path). A sealed group (v11.305.x) holds its last
    release's ROMs flattened, and its notes only as a PDF."""
    found = []
    for group in os.listdir(base) if os.path.isdir(base) else []:
        gpath = os.path.join(base, group)
        if not os.path.isdir(gpath):
            continue
        for name, path in [(group, gpath)] + [(r, os.path.join(gpath, r)) for r in os.listdir(gpath)]:
            if version_key(name) and os.path.isdir(path):
                found.append((name, path))
    return sorted(found, key=lambda r: version_key(r[0]), reverse=True)


def find_patches(base=RELEASES):
    """The newest release with a patch for each edition: (its patches' folder, its name, [each patch: its edition, file,
    what it fits, and the CRC32s of the cart it takes and the game it makes -- a BPS's last twelve bytes]). Or none."""
    for label, path in releases(base):
        d, found = os.path.join(path, "PATCHES"), []
        for file in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            m = re.match(r"^DAEMONS[. ](CONTENT|CONTEXT)[. ]for[. ]([A-Za-z]+)[. ](.+)\.bps$", file)
            p = os.path.join(d, file)
            if not m or not os.path.isfile(p) or os.path.getsize(p) < 16:
                continue
            with open(p, "rb") as f:
                f.seek(-12, os.SEEK_END)
                source, target, _ = struct.unpack("<3I", f.read(12))
            found.append({"edition": m[1].lower(), "file": file, "fits": m[2] + " " + re.sub(r"^Rev\.", "Rev ", m[3]),
                          "source": f"{source:08X}", "target": f"{target:08X}"})
        if {f["edition"] for f in found} == {"content", "context"}:
            return d, label, found
    return None, None, []


def notes(base=RELEASES, most=12):
    """The newest releases' notes, as written (RELEASE_NOTES.md): what changed in the engine and the design since the
    one before. Their PATCHES table is for patching a cart, not for playing here, so it is left off."""
    out = []
    for label, path in releases(base):
        md = os.path.join(path, "RELEASE_NOTES.md")
        if os.path.isfile(md):
            text = open(md, encoding="utf-8").read()
            out.append({"release": label, "notes": re.split(r"\n## Patches\b", text)[0].rstrip() + "\n"})
            if len(out) == most:
                break
    return out


def local_name():
    """This machine on the local network: its Bonjour name on a Mac (what the companion's pairing uses), else its own."""
    try:
        out = subprocess.run(["scutil", "--get", "LocalHostName"], capture_output=True, text=True, timeout=3)
        if out.returncode == 0 and out.stdout.strip():
            return out.stdout.strip() + ".local"
    except Exception:
        pass
    return socket.gethostname()


def tailnet_name():
    try:
        out = subprocess.run(["tailscale", "status", "--json"], capture_output=True, text=True, timeout=3).stdout
        return json.loads(out)["Self"]["DNSName"].rstrip(".")
    except Exception:
        return None


def save_path(base):
    return os.path.join(DATA, "saves", base + ".sav")


def save_info(base):
    p = save_path(base)
    if not os.path.isfile(p):
        return {"sha1": None}
    data = open(p, "rb").read()
    return {"sha1": hashlib.sha1(data).hexdigest(), "size": len(data), "at": int(os.path.getmtime(p) * 1000)}


def find_node():
    """Node for the companion's server: its .nvmrc's (24), else 22.13 or later (node:sqlite unflagged), as bindCompanion.sh
    finds it -- the PATH's first, then Homebrew's node@24, then the hub's /opt/node22."""
    want = (open(os.path.join(COMPANION, ".nvmrc")).read().strip().lstrip("v") if os.path.isfile(os.path.join(COMPANION, ".nvmrc")) else "24")
    found = []
    for node in [shutil.which("node"), f"/opt/homebrew/opt/node@{want}/bin/node", f"/usr/local/opt/node@{want}/bin/node",
                 "/opt/node22/bin/node"]:
        if not node or not os.path.isfile(node):
            continue
        try:
            v = subprocess.run([node, "-v"], capture_output=True, text=True, timeout=5).stdout.strip().lstrip("v")
            major, minor = (int(x) for x in v.split(".")[:2])
        except Exception:
            continue
        if str(major) == want:
            return node
        if (major, minor) >= (22, 13):
            found.append(node)
    return found[0] if found else None


class CompanionDown(Exception):
    pass


class Companions:
    """The playground's own companions: daemons-companion's server, one for each build, each on its own port with its own
    database (data/companions/<build>/) and the browser's save of that build (data/saves/) -- started the first time its
    build asks for one, and stopped with this server. One left running by an earlier run is used again if it is ours."""

    def __init__(self, first_port, enabled):
        self.ports = {b: first_port + i for i, b in enumerate(BUILDS)}
        self.enabled, self.procs, self.lock = enabled, {}, threading.Lock()
        self.locks = {b: threading.Lock() for b in BUILDS}
        self.node = find_node() if enabled else None

    def why_not(self):
        """Why the playground cannot run a companion, or None."""
        if not self.enabled:
            return "--no-companion"
        if not os.path.isfile(os.path.join(COMPANION, "server", "src", "main.ts")):
            return f"no daemons-companion at {COMPANION} (DAEMONS' setup.sh links it as DAEMONS/companion)"
        if not os.path.isdir(os.path.join(COMPANION, "server", "node_modules", "tsx")):
            return f"the companion's server has not been installed: npm install in {COMPANION}/server"
        if not self.node:
            return "no Node 24 (or 22.13 or later) for the companion's server: brew install node@24"
        return None

    def home(self, build):
        return os.path.join(DATA, "companions", build)

    def settings(self, build):
        """Its /api/settings (which names its save), or None when nothing answers on its port."""
        try:
            c = http.client.HTTPConnection("127.0.0.1", self.ports[build], timeout=2)
            c.request("GET", "/api/settings")
            r = c.getresponse()
            return json.loads(r.read()) if r.status == 200 else {}
        except (OSError, ValueError):
            return None

    def config(self, build):
        home = self.home(build)
        os.makedirs(home, exist_ok=True)
        os.makedirs(os.path.dirname(save_path(BUILDS[build])), exist_ok=True)
        cfg = {"port": self.ports[build], "host": "127.0.0.1", "database": os.path.join(home, "companion.sqlite"),
               "edition": "CONTEXT" if build.startswith("context") else "CONTENT",
               "savePath": save_path(BUILDS[build]), "artDir": os.path.join(DAEMONS, "gfx", "daemons"),
               "ai": {"enabled": False}, "talk": {"url": None},
               # the page SYNCs as COMPANION opens and puts the save back into the game; the companion's own watcher
               # (daemons-companion C-261) SYNCing behind it would be undone by the game's next save
               "watchSave": False}
        path = os.path.join(home, "config.json")
        with open(path + ".tmp", "w") as f:
            json.dump(cfg, f, indent=2)
        os.replace(path + ".tmp", path)
        return path

    def port(self, build):
        """Its port, once it answers -- starting it if it is not running."""
        why = self.why_not()
        if why:
            raise CompanionDown(why)
        with self.locks[build]:
            proc, port = self.procs.get(build), self.ports[build]
            if proc and proc.poll() is None:
                return port
            now = self.settings(build)
            if now is not None:
                if now.get("savePath") == save_path(BUILDS[build]):
                    return port                                          # ours, left by an earlier run
                raise CompanionDown(f"port {port} is already another companion's; start the playground with --companion-port")
            config = self.config(build)
            with open(os.path.join(self.home(build), "server.log"), "ab") as log:
                proc = subprocess.Popen(
                    [self.node, "--disable-warning=ExperimentalWarning", "--import", "tsx", "src/main.ts"],
                    cwd=os.path.join(COMPANION, "server"), env={**os.environ, "COMPANION_CONFIG": config},
                    stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
            self.procs[build] = proc
            for _ in range(120):
                if proc.poll() is not None:
                    tail = open(os.path.join(self.home(build), "server.log"), errors="replace").read()[-600:]
                    raise CompanionDown(f"the {build} companion stopped as it started: {tail.strip()}")
                if self.settings(build) is not None:
                    print(f"playground: the {build} companion on port {port} (data/companions/{build})")
                    return port
                time.sleep(0.25)
            raise CompanionDown(f"the {build} companion did not answer in 30 s -- see data/companions/{build}/server.log")

    def stop(self, build):
        proc = self.procs.pop(build, None)
        if proc and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(5)
            except subprocess.TimeoutExpired:
                proc.kill()

    def reset(self, build):
        """A companion for a new game: the old one stopped, its database kept aside (the one before it let go)."""
        with self.locks[build]:
            self.stop(build)
            home = self.home(build)
            if os.path.isdir(home):
                shutil.rmtree(home + ".before", ignore_errors=True)
                os.replace(home, home + ".before")

    def stop_all(self):
        for build in list(self.procs):
            self.stop(build)


SITE_EXPORT = os.path.join(DATA, "companion-site")   # the companion's site, exported; .json beside it says from what
SITE_SRC = os.path.join(DATA, "companion-src")       # what the last export was made from: the companion as committed
SITE_PREFIX = "/companion-site"
SITE_ROOTS = ("/_expo/", "/assets/")                  # what the export names from the root: this site has neither


class CompanionSite:
    """daemons-companion's app as a static site (expo export --platform web) in data/companion-site/, so the COMPANION
    tab needs no Expo dev server. Exported as this starts, and again -- in the background, the old one served meanwhile
    -- when the companion's HEAD has moved since the last export. It is made from that commit alone: what the site is
    built from (app/, and server/src and server/data, which its Metro config reads as well) is taken with git archive
    into data/companion-src/, so nothing a session has left uncommitted in the shared checkout -- a screen half-written,
    an import of a file not there yet (2026-11-11) -- reaches a beta tester or breaks the export. An export that failed
    is not tried again until HEAD moves."""

    FROM = ("app", "server/src", "server/data")

    def __init__(self, enabled):
        self.enabled = enabled
        self.node = find_node() if enabled else None
        self.lock, self.building, self.checked, self.failed, self.failed_for = threading.Lock(), False, 0.0, None, None

    def why_not(self):
        """Why the playground cannot export the site, or None."""
        if not self.enabled:
            return "--companion"
        app = os.path.join(COMPANION, "app")
        if not os.path.isfile(os.path.join(app, "app.json")):
            return f"no daemons-companion app at {app} (DAEMONS' setup.sh links the companion as DAEMONS/companion)"
        if not os.path.isfile(os.path.join(app, "node_modules", "expo", "bin", "cli")):
            return f"the companion's app has not been installed: npm install in {app}"
        if not self.node:
            return "no Node 24 (or 22.13 or later) for the companion's app: brew install node@24"
        return None

    def head(self):
        """The companion's HEAD, the commit an export is made from -- or None when git cannot say."""
        try:
            return subprocess.run(["git", "--no-optional-locks", "-C", COMPANION, "rev-parse", "--verify", "HEAD^{commit}"],
                                  capture_output=True, text=True, timeout=20, check=True).stdout.strip() or None
        except (OSError, subprocess.SubprocessError):
            return None

    def checkout(self, head, log):
        """The companion as committed at head -- its app/, server/src and server/data -- in data/companion-src/, made
        afresh with git archive, which reads the commit and nothing in the working tree. Returns its app/. The app's
        node_modules is not committed, so the shared checkout's is linked in: its Metro config looks for packages in
        app/node_modules only, and Metro follows the link (checked 2026-11-11)."""
        shutil.rmtree(SITE_SRC, ignore_errors=True)         # unlinks the old node_modules link; never follows it
        os.makedirs(SITE_SRC)
        tar = subprocess.run(["git", "-C", COMPANION, "archive", "--format=tar", head, *self.FROM],
                             stdout=subprocess.PIPE, stderr=log, timeout=120, check=True).stdout
        subprocess.run(["tar", "-x", "-f", "-", "-C", SITE_SRC], input=tar, stdout=log, stderr=log, timeout=300, check=True)
        app = os.path.join(SITE_SRC, "app")
        os.symlink(os.path.realpath(os.path.join(COMPANION, "app", "node_modules")), os.path.join(app, "node_modules"))
        return app

    def stamp(self):
        try:
            with open(SITE_EXPORT + ".json") as f:
                return json.load(f)
        except (OSError, ValueError):
            return {}

    def url(self):
        """The export's page, or None while there is none (or --companion names another site). One made before is
        served even when it cannot be made again -- better a companion a little behind than none."""
        if not self.enabled or not os.path.isfile(os.path.join(SITE_EXPORT, "index.html")):
            return None
        return SITE_PREFIX + "/"

    def why(self):
        """None while an export is served; otherwise why not -- "building" while the first one is made."""
        if self.url():
            return None
        if self.building:
            return "building"
        return self.why_not() or self.failed or "not exported yet"

    def ensure(self):
        """Export again, in the background, if the companion's HEAD has moved since the last export (looked at once
        every 30 s at most: the page asks every two minutes, and as the COMPANION tab opens)."""
        if self.why_not():
            return
        with self.lock:
            if self.building or time.time() - self.checked < 30:
                return
            self.checked = time.time()
            head = self.head()
            if head is None:                                # nothing committed to export: the one there, if any, is kept
                self.failed, self.failed_for = "git cannot say what daemons-companion has committed", None
                return
            made = self.stamp()
            # one without "committed" was made in the shared checkout, before 2026-11-11, with what was uncommitted there
            if self.url() and made.get("head") == head and made.get("committed"):
                return                                      # as it was
            if self.failed and head == self.failed_for:
                return                                      # failed at this commit: tried again once HEAD has moved
            self.building = True
        threading.Thread(target=self.build, args=(head,), daemon=True).start()

    def build(self, head):
        nxt, started = SITE_EXPORT + ".next", time.time()
        shutil.rmtree(nxt, ignore_errors=True)
        os.makedirs(DATA, exist_ok=True)            # a fresh clone has no data/ yet: its log could not be opened
        # the site as bindCompanion.sh's own: its default server (127.0.0.1:4730; ?server= names the playground's) and
        # no BUILD, which is the phone's -- whatever this shell was given for the app is not passed on
        env = {k: v for k, v in os.environ.items() if k not in ("EXPO_PUBLIC_DAEMONS_SERVER", "EXPO_PUBLIC_BUILD")}
        env.update(CI="1", EXPO_NO_TELEMETRY="1", PATH=os.path.dirname(self.node) + os.pathsep + env.get("PATH", ""))
        print(f"playground: exporting the companion's site ({head[:7]}, as committed) -- data/companion-site.log")
        try:
            with open(SITE_EXPORT + ".log", "wb") as log:
                log.write(f"playground: daemons-companion {head} as committed -- {', '.join(self.FROM)}, by git archive "
                          f"-- in {SITE_SRC}\n".encode())
                log.flush()                                 # before git, tar and Expo write to the same file
                app = self.checkout(head, log)
                r = subprocess.run([self.node, os.path.join("node_modules", "expo", "bin", "cli"), "export",
                                    "--platform", "web", "--output-dir", nxt], cwd=app,
                                   env=env, stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, timeout=900)
            ok = r.returncode == 0 and os.path.isfile(os.path.join(nxt, "index.html"))
        except (OSError, subprocess.SubprocessError):
            ok = False
        if ok:
            old = SITE_EXPORT + ".old"
            shutil.rmtree(old, ignore_errors=True)
            if os.path.isdir(SITE_EXPORT):
                os.replace(SITE_EXPORT, old)
            os.replace(nxt, SITE_EXPORT)
            shutil.rmtree(old, ignore_errors=True)
            with open(SITE_EXPORT + ".json.tmp", "w") as f:
                json.dump({"head": head, "committed": True, "at": time.strftime("%Y-%m-%d %H:%M:%S")}, f, indent=2)
            os.replace(SITE_EXPORT + ".json.tmp", SITE_EXPORT + ".json")
            self.failed = self.failed_for = None
            print(f"playground: the companion's site exported in {time.time() - started:.0f} s: {SITE_PREFIX}/")
        else:
            shutil.rmtree(nxt, ignore_errors=True)
            self.failed, self.failed_for = "the export failed -- see data/companion-site.log", head
            kept = "the last export is served still" if self.url() else "the COMPANION tab falls back to port 8081"
            print(f"playground: {self.failed}; {kept}")
        self.building = False


# What only the Mac may do, which the companion's server allows any request from this machine -- and through this proxy
# every request is from this machine. So they are refused here: pairing a phone, the network, the Mac's dialogs and
# Finder, the relay's secret, Home Assistant, the AI's door, and the save's path (the playground's, not a tester's).
NOT_THROUGH = {"/api/pair", "/api/pair/code", "/api/pair/phones", "/api/pair/forget", "/api/settings/network",
               "/api/settings/pick", "/api/settings/reveal", "/api/settings/relay", "/api/settings/home"}


class Handler(http.server.SimpleHTTPRequestHandler):
    base, companion, companions, site = RELEASES, None, None, None
    hub, device = None, "THE PLAYGROUND"                                    # C-494: where the game in play is reported
    wire = None                                                             # E-22: the hub THE WIRE's lines come from
    status = None

    def __init__(self, *a, **k):
        super().__init__(*a, directory=SITE, **k)

    def log_message(self, fmt, *args):
        sys.stderr.write("playground: %s %s\n" % (self.client_address[0], fmt % args))

    def send_response(self, code, message=None):
        self.status = code
        super().send_response(code, message)

    def end_headers(self):
        # the export's bundle and assets are named for what is in them, so a phone fetches each once; the rest is asked
        # again every time (the companion's page names a new bundle after each export)
        named = urllib.parse.urlsplit(self.path).path.startswith(("/_expo/static/", "/assets/"))
        self.send_header("Cache-Control", "max-age=31536000, immutable" if named and self.status in (200, 304)
                         else "no-cache")
        super().end_headers()

    def translate_path(self, path):
        # the companion's site, exported: its page at /companion-site/, and what it names from the root (SITE_ROOTS)
        p = urllib.parse.urlsplit(path).path
        if p == "/bps.js":                               # E-46: the patcher, the same file THE EASTER EGG's page runs
            return os.path.join(ROOT, "web", "bps.js")
        strip = len(SITE_PREFIX) if p == SITE_PREFIX or p.startswith(SITE_PREFIX + "/") else 0 if p.startswith(SITE_ROOTS) else None
        if strip is None:
            return super().translate_path(path)
        self.directory = SITE_EXPORT
        try:
            return super().translate_path(path[strip:] or "/")
        finally:
            self.directory = SITE

    def list_directory(self, path):
        self.send_error(404)                            # a folder of the site's or the export's is not a page
        return None

    def json(self, value, head=False, status=200):
        body = json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")       # the companion's site reads its errors from another port
        self.end_headers()
        if not head:
            self.wfile.write(body)

    def public(self):
        """E-20: asked by its public name, through the house's proxy."""
        return any(self.headers.get(h) is not None for h in HOPS) and public_name(self.headers.get("Host", ""))

    def refused(self):
        """Anything not from this machine's network, or naming a host or a page that is not this machine's."""
        if not allowed(self.client_address[0]):
            self.send_error(403, "this page is for this machine's network only")
        elif not (our_host(self.headers.get("Host", "")) or self.public()):
            self.send_error(403, "not an address of this playground's")
        elif self.command not in ("GET", "HEAD") and not (our_host(self.headers.get("Origin", ""))
                                                          or (self.public() and public_name(self.headers.get("Origin", "")))):
            self.send_error(403, "not from a page of this playground's")
        else:
            return False
        return True

    def do_HEAD(self):
        self.do_GET(head=True)

    def do_OPTIONS(self):
        # the companion's site (another port: another origin) asks before it POSTs JSON to /companion/
        if self.refused():
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET,POST")
        self.send_header("Access-Control-Allow-Headers", "content-type, authorization")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_POST(self):
        if self.refused():
            return
        path = urllib.parse.urlparse(self.path).path
        m = re.match(r"^/save/(daemonsCont(?:ent|ext)(?:_debug)?)\.sav$", path)
        if m:
            return self.put_save(m[1])
        m = re.match(r"^/companion-reset/([a-z_]+)$", path)
        if m and m[1] in BUILDS and self.companions:
            self.companions.reset(m[1])
            return self.json({"reset": m[1]})
        if path.startswith("/companion/"):
            return self.proxy()
        if path == "/client-log":
            return self.client_log()
        if path.startswith("/inplay/"):
            return self.inplay(path)
        if path == "/wire/line":
            return self.wire_line()
        self.send_error(404)

    def wire_line(self):
        """E-22: one ask of THE WIRE's, from the page's host to the hub's mind and checker, with this machine's key. Never
        for the public name: a line costs the house's mind its time."""
        if not self.wire or self.public():
            return self.json({"error": "nothing is listening on this playground's wire"}, status=404)
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = -1
        if n < 0 or n > WIRE_MOST:
            return self.json({"error": "an ask is who was talked to, and where"}, status=413)
        try:
            b = json.loads(self.rfile.read(n) or b"{}")
        except ValueError:
            return self.json({"error": "send JSON"}, status=400)
        ask = wire_ask(b, wire_maps())
        if isinstance(ask, str):
            return self.json({"error": ask}, status=400)
        if not WIRE_BUSY.acquire(blocking=False):
            return self.json({"error": "the wire is carrying another line"}, status=429)
        try:
            status, data = to_hub(self.wire, "/api/wire/line", json.dumps(ask).encode(), "application/json", WIRE_WAIT)
        except OSError as e:
            return self.json({"error": f"the hub did not answer: {e}"}, status=502)
        finally:
            WIRE_BUSY.release()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def inplay(self, path):
        """C-494: the page's heartbeat, screen and goodbye, carried to the household's hub with this machine's key. The
        source is always the playground's, the device this machine; the page names only its game and its edition."""
        if not self.hub:
            return self.json({"error": "this playground reports to no hub"}, status=404)
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = -1
        if path == "/inplay/beat":
            if n < 0 or n > BEAT_MOST:
                return self.json({"error": "a heartbeat is a game's id, its edition and its save"}, status=413)
            try:
                b = json.loads(self.rfile.read(n) or b"{}")
            except ValueError:
                return self.json({"error": "send JSON"}, status=400)
            gid = str(b.get("id") or "")
            if not INPLAY_ID.match(gid):
                return self.json({"error": "an id that begins playground-"}, status=400)
            edition = "CONTEXT" if str(b.get("edition") or "").lower() == "context" else "CONTENT"
            beat = {"id": gid, "source": "playground", "edition": edition,    # the hub keeps CONTENT or CONTEXT, nothing else
                    "device": (self.device + (", DEBUG" if b.get("debug") else ""))[:40]}
            if isinstance(b.get("save"), str) and b["save"]:
                beat["save"] = b["save"]
            body, kind = json.dumps(beat).encode(), "application/json"
            sub = "/api/games/beat"
        else:
            m = re.match(r"^/inplay/([A-Za-z0-9._-]{1,64})/(frame|over)$", path)
            if not m or not INPLAY_ID.match(m[1]):
                return self.json({"error": "no such game in play"}, status=404)
            if m[2] == "frame":
                kind = (self.headers.get("Content-Type") or "").split(";")[0].strip()
                if kind not in ("image/jpeg", "image/png") or n <= 0 or n > FRAME_MOST:
                    return self.json({"error": "a screen is a JPEG or PNG, 400 KB at most"}, status=413)
                body = self.rfile.read(n)
            else:
                body, kind = b"{}", "application/json"
            sub = f"/api/games/{m[1]}/{m[2]}"
        try:
            status, data = to_hub(self.hub, sub, body, kind)
        except OSError as e:
            return self.json({"error": f"the hub did not answer: {e}"}, status=502)
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def client_log(self):
        """What went wrong on a tester's device (the page's errors, EmulatorJS's warnings), written in this log beside
        its address: a phone has no console to read. A line of printable text, 2000 characters at most."""
        try:
            n = min(int(self.headers.get("Content-Length") or 0), 4096)
        except ValueError:
            n = 0
        text = self.rfile.read(n).decode("utf-8", "replace") if n > 0 else ""
        text = re.sub(r"[^\x20-\x7e\u00a0-\uffff]+", " ", text)[:2000]
        if text:
            sys.stderr.write(f"playground: {self.client_address[0]} says: {text}\n")
        self.send_response(204)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def put_save(self, base):
        """The browser's save of a build, for its companion to read: written whole, or with no body, put aside (a new
        game, not saved yet -- the companion must not go on reading the game before it)."""
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = -1
        if n < 0 or n > SAVE_MOST:
            return self.json({"error": "a save is 128 KB"}, status=413)
        data = self.rfile.read(n) if n else b""
        p = save_path(base)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        if not data:
            if os.path.isfile(p):
                os.replace(p, os.path.join(os.path.dirname(p), base + ".before-new-game.sav"))
        else:
            with open(p + ".playground-writing", "wb") as f:
                f.write(data)
            os.replace(p + ".playground-writing", p)
        return self.json(save_info(base))

    def proxy(self, head=False):
        """/companion/<build>/<path> -> that build's companion, on this machine. To the companion every request through
        here is this machine's, so what only the Mac may do is refused here (NOT_THROUGH)."""
        m = re.match(r"^/companion/([a-z_]+)(/[^?#]*)?(\?.*)?$", self.path)
        if not m or m[1] not in BUILDS or not self.companions:
            return self.json({"error": "no such companion here"}, head, 404)
        build, sub, query = m[1], m[2] or "/", m[3] or ""
        if sub in NOT_THROUGH or sub.startswith("/ollama") or (self.command == "POST" and sub == "/api/settings"):
            return self.json({"error": "the playground's companion does not do that -- it is done on the companion's own "
                                       "site, on the Mac"}, head, 403)
        try:
            port = self.companions.port(build)
        except CompanionDown as e:
            return self.json({"error": f"the playground's companion is not running: {e}"}, head, 503)
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = -1
        if n < 0 or n > 8 * 1024 * 1024:
            return self.json({"error": "too big"}, head, 413)
        body = self.rfile.read(n) if n else None
        headers = {k: self.headers[k] for k in ("Content-Type", "Accept", "Origin") if self.headers.get(k)}
        try:
            c = http.client.HTTPConnection("127.0.0.1", port, timeout=120)
            c.request(self.command, sub + query, body=body, headers=headers)
            r = c.getresponse()
            data = r.read()
        except OSError as e:
            return self.json({"error": f"the playground's companion did not answer: {e}"}, head, 502)
        self.send_response(r.status)
        for k in ("Content-Type", "Access-Control-Allow-Origin", "Access-Control-Allow-Methods",
                  "Access-Control-Allow-Headers"):
            if r.getheader(k):
                self.send_header(k, r.getheader(k))
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if not head:
            self.wfile.write(data)

    def do_GET(self, head=False):
        if self.refused():
            return
        path = urllib.parse.urlparse(self.path).path
        if path == "/info.json":
            _, label, patches = find_patches(self.base)
            why = self.companions.why_not() if self.companions else "--no-companion"
            if self.site:
                self.site.ensure()                      # made again if the companion's HEAD has moved since
            return self.json({"release": label, "patches": patches, "companion": self.companion,
                              "companions": why is None, "companionsWhy": why,
                              "companionSite": self.site and self.site.url(),
                              "companionSiteWhy": self.site.why() if self.site else "--companion",
                              "inplay": bool(self.hub), "wire": bool(self.wire) and not self.public()}, head)
        if path.startswith("/companion/"):
            return self.proxy(head)
        m = re.match(r"^/save/(daemonsCont(?:ent|ext)(?:_debug)?)\.(sav|json)$", path)
        if m:
            if m[2] == "json":
                return self.json(save_info(m[1]), head)
            p = save_path(m[1])
            if not os.path.isfile(p):
                return self.json({"error": "no save of that build here yet"}, head, 404)
            data = open(p, "rb").read()
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if not head:
                self.wfile.write(data)
            return
        if path == "/notes.json":
            return self.json(notes(self.base), head)
        # E-46: /patch/<release>/<file>.bps, only a file the newest release lists: the one way the game leaves here
        m = re.match(r"^/patch/([^/]+)/([^/]+\.bps)$", path)
        if m:
            folder, label, patches = find_patches(self.base)
            file = urllib.parse.unquote(m[2])
            if urllib.parse.unquote(m[1]) != label or file not in [p["file"] for p in patches]:
                return self.send_error(404, "no such patch in this release")
            with open(os.path.join(folder, file), "rb") as f:
                data = f.read()
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if not head:
                self.wfile.write(data)
            return
        return super().do_GET() if not head else super().do_HEAD()


def main():
    ap = argparse.ArgumentParser(description="The DAEMONS playground: the game in a browser, the companion beside it")
    ap.add_argument("--port", type=int, default=4740)
    ap.add_argument("--build", action="store_true", help=argparse.SUPPRESS)   # gone with E-46: choose the file in the page
    ap.add_argument("--companion", help="the COMPANION tab's site (default: the playground's own export of it, made "
                                        "from DAEMONS/companion/app; the page's own host, port 8081, when there is none)")
    ap.add_argument("--releases", default=RELEASES, help="where the releases are (default: ../DAEMONS/ROM RELEASE)")
    ap.add_argument("--no-companion", action="store_true",
                    help="run no companion of the playground's own: the COMPANION tab shows its site's own server")
    ap.add_argument("--no-inplay", action="store_true", help="report the game played here to no hub (C-494)")
    ap.add_argument("--no-wire", action="store_true", help="be no host for THE WIRE: people say their written lines (E-22)")
    ap.add_argument("--companion-port", type=int, default=4731,
                    help="the first of the four companions' ports (CONTENT, CONTEXT, then their DEBUG builds; default 4731)")
    a = ap.parse_args()
    _, label, patches = find_patches(a.releases)
    if a.build:
        print("playground: --build does nothing now (E-46): choose the .gba you built, in the page")
    companions = Companions(a.companion_port, not a.no_companion)
    site = CompanionSite(not a.companion)
    Handler.base, Handler.companion, Handler.companions = a.releases, a.companion, companions
    Handler.site = site
    Handler.hub = None if a.no_inplay else hub_env()                       # C-494
    Handler.wire = None if a.no_wire else hub_env()                        # E-22
    Handler.device = f"THE PLAYGROUND on {socket.gethostname().split('.')[0]}"
    sys.stdout.reconfigure(line_buffering=True)
    srv = http.server.ThreadingHTTPServer(("0.0.0.0", a.port), Handler)
    print(f"playground: {label}'s patches -- {', '.join(p['fits'] for p in patches)}" if label
          else f"playground: no release's patches in {a.releases} (DAEMONS tools/romrelease.py): only a DAEMONS file plays")
    print(f"playground: http://localhost:{a.port}/")
    name = tailnet_name()
    if name:
        print(f"playground: http://{name}:{a.port}/   (the tailnet: the phone, away from home)")
    print(f"playground: http://{local_name()}:{a.port}/   (this network)")
    why = companions.why_not()
    if why is None:
        print(f"playground: its own companions on ports {a.companion_port}-{a.companion_port + 3}, each started when a game "
              "of its build asks (data/companions/)")
    else:
        print(f"playground: no companion of its own ({why}): the COMPANION tab shows its site's own server")
    why = site.why_not()
    if a.companion:
        print(f"playground: the COMPANION tab's site: {a.companion}")
    elif why and site.url():
        print(f"playground: the COMPANION tab's site is its last export, at {SITE_PREFIX}/ -- not made again ({why})")
    elif why:
        print(f"playground: no export of the companion's site ({why}): the COMPANION tab shows this host's port 8081")
    else:
        print(f"playground: the COMPANION tab's site is its own export, at {SITE_PREFIX}/ (data/companion-site/), made "
              "again whenever daemons-companion's HEAD moves, from what is committed there")
        site.ensure()
    print(f"playground: the game played here is reported to the hub at {Handler.hub[0]} (C-494)" if Handler.hub
          else "playground: the game played here is reported to no hub (no DAEMONS_HUB_URL and DAEMONS_HUB_KEY)")
    print(f"playground: THE WIRE's lines come from the hub at {Handler.wire[0]} (E-22)" if Handler.wire
          else "playground: no host for THE WIRE: people say their written lines")
    print("playground: answering this machine, private addresses and the tailnet only. Ctrl-C stops it.")
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        companions.stop_all()


if __name__ == "__main__":
    main()
