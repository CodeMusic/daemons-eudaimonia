"""D-Mail's postman (T-793): one errand on stdin, as JSON, and its answer on stdout. Keeps nothing, logs nothing.

The inboxes are Rover's and the mail code is Hermes's own (mail.py, C-769): how a box is opened read-only, and how a
sender is PROVED (the From line alone proves nothing). A letter's body is opened only when it answers one D-Mail sent,
and the person it was sent to wrote it. The password never leaves this process. Runs on the Mac's own Python 3.9."""
import email.policy
import imaplib
import importlib.util
import json
import re
import smtplib
import socket
import ssl
import sys
from email.message import EmailMessage
from email.utils import formataddr, formatdate
from pathlib import Path


def hermes():
    path = Path.home() / ".hermes/plugins/daemons_levels/mail.py"
    spec = importlib.util.spec_from_file_location("daemons_mail", path)
    m = importlib.util.module_from_spec(spec)
    sys.modules["daemons_mail"] = m
    spec.loader.exec_module(m)
    return m


def message(job, address):
    m = EmailMessage(policy=email.policy.SMTP.clone(max_line_length=998))
    m["From"], m["To"] = formataddr(("RoverByte", address)), ", ".join(job["to"])
    m["Subject"], m["Date"], m["Message-ID"] = job["subject"], formatdate(localtime=True), job["msgid"]
    if job["auto"]:                     # a daemon wrote it: another machine must not answer (RFC 3834)
        m["Auto-Submitted"] = "auto-replied"
    if job["refs"]:
        m["In-Reply-To"], m["References"] = job["refs"][-1], " ".join(job["refs"])
    m.set_content(job["body"])
    return m


def send(job, boxes, smtp=None, off=False):
    if off:                             # E-177: ALL MESSAGES OUT, in SETTINGS
        return {"status": "failed", "why": "all messages out are switched off in SETTINGS"}
    if not boxes:
        return {"status": "failed", "why": "Rover has no inbox set up"}
    box, gave = boxes[0], False         # gave: the letter has been handed over, so it may have gone
    try:
        msg = message(job, box.address)
        c = (smtp or (lambda h: smtplib.SMTP(h, 587, timeout=30)))(box.doors["smtp"])
        try:
            c.starttls(context=ssl.create_default_context())
            c.login(box.address, box.password)
            gave = True
            refused = c.send_message(msg)
        finally:
            try:
                c.quit()
            except Exception:
                pass
    except smtplib.SMTPRecipientsRefused:
        return {"status": "failed", "why": "the address was refused"}
    except Exception as e:
        return {"status": "unknown" if gave else "failed", "why": type(e).__name__}
    return {"status": "sent", "why": "refused for " + ", ".join(refused) if refused else ""}


def ids(msg):
    return re.findall(r"<[^<>\s]{1,400}>", f"{msg.get('References') or ''} {msg.get('In-Reply-To') or ''}")[-25:]


def look_in(job, box, mail, own, imap=None):
    """-> (letters, mark)"""
    c = (imap or (lambda h: imaplib.IMAP4_SSL(h, 993, timeout=30, ssl_context=ssl.create_default_context())))(box.doors["imap"])
    try:
        c.login(box.address, box.password)
        if c.select("INBOX", readonly=True)[0] != "OK":
            raise imaplib.IMAP4.error("not opened")
        validity, mark = mail._number(c.response("UIDVALIDITY")), job["marks"].get(box.address)
        if validity is None:
            raise imaplib.IMAP4.error("no validity")
        if not mark or mark["validity"] != validity:
            return [], {"validity": validity, "last": max(mail.Inbox._uids(c, 1), default=0)}
        out, last = [], mark["last"]
        for uid in sorted(u for u in mail.Inbox._uids(c, last + 1) if u > last)[:50]:
            last = uid
            row = mail.Inbox._part(c, uid, "(RFC822.SIZE BODY.PEEK[HEADER])")
            try:                        # a letter that cannot be read is passed over: it must not hold up those after it
                head = mail.parse(row[1]) if row else None
                if head is None or not set(ids(head)) & set(job["ids"]):
                    continue
                size = re.search(rb"RFC822\.SIZE (\d+)", row[0])
                if mail.writer(head, box, own) not in job["people"] or (size and int(size.group(1)) > mail.MAX_LETTER):
                    continue
            except Exception:
                continue
            row = mail.Inbox._part(c, uid, "(BODY.PEEK[])")
            try:
                got = mail.letter(row[1], box, own) if row else None
            except Exception:
                continue
            if got and got.message_id and got.sender in job["people"]:
                out.append({"msgid": got.message_id, "refs": ids(head), "from": got.sender, "subject": got.subject, "text": got.text
                            + (f"\n\n({got.unopened + len(got.images)} attachment(s), not opened)" if got.unopened or got.images else "")})
        return out, {"validity": validity, "last": last}
    finally:
        try:
            c.logout()
        except Exception:
            pass


def look(job, boxes, mail, imap=None):
    letters, marks, own = [], dict(job["marks"]), {b.address for b in boxes}
    trouble = None
    for box in boxes:                   # all: which one it sends from can change, and answers still come to the last
        try:
            got, marks[box.address] = look_in(job, box, mail, own, imap)
            letters += got
        except Exception as e:          # one that will not open does not hold up the others
            trouble = e
    if trouble and not letters and marks == job["marks"]:
        raise trouble
    return {"letters": letters, "marks": marks}


if __name__ == "__main__":
    job, mail = json.load(sys.stdin), hermes()
    boxes = mail.load_boxes()
    off = getattr(mail, "out_is_off", lambda: False)      # a Hermes from before C-841 has no such switch
    print(json.dumps(send(job, boxes, off=off()) if job["do"] == "send" else look(job, boxes, mail)))
