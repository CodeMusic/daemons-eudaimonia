#!/usr/bin/env python3
"""DRIVE's key: MANIFOLD's key to THE HOARD, made on the hub and kept in the site's env file. Never printed.

  python3 tools/hoard_key.py --ssh user@hub          make it and keep it, when the one kept does not work
  python3 tools/hoard_key.py --ssh user@hub --new    replace a working one (the old one stops at once)

Restart the site afterwards. The hub makes the key only for a keeper or for its own machine, hence the ssh.
"""
import argparse, json, os, re, subprocess, sys, tempfile, urllib.error, urllib.request
from pathlib import Path

NAME = "HOARD_MANIFOLD_KEY"
LINE = re.compile(rf"^{NAME}=(.*)$", re.M)


def value(text, name):
    m = re.search(rf"^{name}=(.+)$", text, re.M)
    return m.group(1).strip().strip("\"'") if m else ""


def works(url, key):
    req = urllib.request.Request(url.rstrip("/") + "/api/hoard/files", headers={"authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return r.status == 200
    except urllib.error.HTTPError:
        return False


def make(ssh, port):
    ask = f"curl -sf -m 15 -X POST -H 'content-type: application/json' -d '{{}}' http://127.0.0.1:{port}/api/engine/hoard/manifold-key"
    r = subprocess.run(["ssh", "-o", "BatchMode=yes", ssh, ask], capture_output=True, text=True)
    try:
        key = json.loads(r.stdout)["key"]
    except (ValueError, KeyError, TypeError):
        key = ""
    if r.returncode or not re.fullmatch(r"mf_[\w-]{20,}", key):
        sys.exit(f"The hub made no key (ssh/curl exit {r.returncode}). Nothing was changed here.")
    return key


def keep(path, text, key):
    line = f"{NAME}={key}"
    text = LINE.sub(lambda _: line, text) if LINE.search(text) else text.rstrip("\n") + "\n" + line + "\n"
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".hoard-key-")   # 0600
    try:
        with os.fdopen(fd, "w") as f:
            f.write(text)
        os.replace(tmp, path)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--ssh", required=True, help="the hub's own machine, user@host")
    a.add_argument("--port", type=int, default=4730)
    a.add_argument("--env", type=Path, default=Path.home() / ".eudaimonia-site.env")
    a.add_argument("--new", action="store_true", help="replace a key that still works")
    o = a.parse_args()
    path = o.env.resolve()
    text = path.read_text()
    url, kept = value(text, "DAEMONS_HUB_URL"), value(text, NAME)
    if not url:
        sys.exit(f"No DAEMONS_HUB_URL in {path}.")
    if kept and not o.new and works(url, kept):
        print("DRIVE's key is there already, and it works.")
        return
    key = make(o.ssh, o.port)
    keep(path, text, key)
    if not works(url, key):
        sys.exit(f"A key is kept in {path}, but THE HOARD did not take it.")
    print(f"DRIVE's key is made, kept in {path}, and THE HOARD takes it. Restart the site.")


if __name__ == "__main__":
    main()
