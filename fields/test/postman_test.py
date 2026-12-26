"""postman.py against a made-up mail service: nothing here touches the network or any password."""
import importlib.util
import smtplib
import sys
from pathlib import Path

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("postman", Path(__file__).parent.parent / "src/dmail/postman.py")
pm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pm)
mail = pm.hermes()
BOX = mail.Box("rover@gmail.com", "made-up", "gmail")
JOB = {"to": ["ann@example.com"], "subject": "Hé", "body": "hello", "msgid": "<dmail.1.ab@dmail.local>", "refs": ["<1@x>"], "auto": True}


class Smtp:
    fail = None
    def __init__(self, host): self.host = host
    def starttls(self, context): pass
    def login(self, a, p):
        if self.fail == "login": raise smtplib.SMTPAuthenticationError(535, b"no")
    def send_message(self, m):
        if self.fail == "send": raise smtplib.SMTPServerDisconnected("gone")
        Smtp.got = m
        return {}
    def quit(self): pass


assert pm.send(JOB, [BOX], Smtp)["status"] == "sent"
raw = Smtp.got.as_bytes()
assert b"To: ann@example.com" in raw and b"Message-ID: <dmail.1.ab@dmail.local>" in raw and b"In-Reply-To: <1@x>" in raw and b"Auto-Submitted: auto-replied" in raw
Smtp.fail = "login"; assert pm.send(JOB, [BOX], Smtp)["status"] == "failed"
Smtp.fail = "send"; assert pm.send(JOB, [BOX], Smtp)["status"] == "unknown"
assert pm.send(JOB, [])["status"] == "failed"
Smtp.fail = Smtp.got = None
assert pm.send(JOB, [BOX], Smtp, off=True)["status"] == "failed" and Smtp.got is None       # E-177: ALL MESSAGES OUT is off
assert pm.send({**JOB, "subject": "a\r\nBcc: x@y.com"}, [BOX], Smtp)["status"] == "failed"


def letter(sender="ann@example.com", ref=JOB["msgid"], dmarc="pass", n=1):
    return (f"Authentication-Results: mx.google.com; dmarc={dmarc} header.from={sender.split('@')[1]}\r\nFrom: {sender}\r\n"
            f"Subject: Re\r\nMessage-ID: <{n}@x>\r\nIn-Reply-To: {ref}\r\n\r\nan answer\r\n").encode()


class Imap:
    letters, opened = {}, []
    def __init__(self, host): pass
    def login(self, a, p): pass
    def select(self, box, readonly): assert readonly; return "OK", []
    def response(self, what): return what, [b"7"]
    def logout(self): pass
    def uid(self, what, *a):
        if what == "search":
            return "OK", [b" ".join(str(u).encode() for u in self.letters)]
        u = int(a[0]); full = "BODY.PEEK[]" in a[1]
        if full: self.opened.append(u)
        x = self.letters[u]
        return "OK", [(b"%d (RFC822.SIZE %d" % (u, len(x)), x if full else x.partition(b"\r\n\r\n")[0] + b"\r\n\r\n")]


job = {"ids": [JOB["msgid"]], "people": ["ann@example.com"], "marks": {}}
Imap.letters = {1: letter()}
first = pm.look(job, [BOX], mail, Imap)
assert first["letters"] == [] and first["marks"]["rover@gmail.com"]["last"] == 1, first     # old mail is left alone
Imap.letters.update({2: letter(n=2), 3: letter(dmarc="fail", n=3), 4: letter(sender="eve@example.com", n=4),
                     5: letter(ref="<other@x>", n=5)})
real, mail.writer = mail.writer, lambda *a: 1 / 0
bad = pm.look({**job, "marks": first["marks"]}, [BOX], mail, Imap)
assert bad["letters"] == [] and bad["marks"]["rover@gmail.com"]["last"] == 5, bad      # none of them holds up the box
mail.writer = real
got = pm.look({**job, "marks": first["marks"]}, [BOX], mail, Imap)
assert [x["msgid"] for x in got["letters"]] == ["<2@x>"] and got["letters"][0]["text"] == "an answer", got
assert Imap.opened == [2], Imap.opened
assert got["marks"]["rover@gmail.com"]["last"] == 5


class Broken(Imap):
    def login(self, a, p):
        if a == "old@icloud.com": raise OSError("shut")


two = pm.look({**job, "marks": first["marks"]}, [mail.Box("old@icloud.com", "made-up", "icloud"), BOX], mail, Broken)
assert [x["msgid"] for x in two["letters"]] == ["<2@x>"], two       # sent from another box since, and that one is shut
