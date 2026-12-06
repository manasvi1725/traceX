import re
import hashlib
import json
import shutil
import uuid
import zipfile

from pathlib import Path
from collections import Counter
from email import policy as _email_policy
from email.parser import BytesParser
from email.utils import getaddresses, parsedate_to_datetime

import numpy as np
import pandas as pd

import database as db

from database import next_id, now

from config import CASE_TIMEZONE

from shared_helpers import gemini
from case_profiles import to_iso

from identity_store import (
    normalize_phone,
    store_identifiers,
    link_phone,
    node_id,
    get_or_create_person,
    canon,
    link_identifier,
    display_name,
    find_person,
    UPI_RE,
)

from audio_processing import perceive_speech


KIND_BY_EXT = {
    "text": {".txt", ".md", ".pdf", ".json", ".log", ".html", ".htm", ".docx"},
    "table": {".csv", ".xlsx", ".xls", ".tsv"},
    "email": {".eml"},
    "audio": {".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac", ".amr", ".opus"},
    "image": {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"},
    "video": {".mp4", ".mov", ".avi", ".mkv", ".webm", ".3gp"},
}

CALL_COLS = {
    "a": ["calling number", "calling", "caller", "a party", "a_party", "a number", "from", "source", "msisdn"],
    "b": ["called number", "called", "callee", "b party", "b_party", "b number", "other party", "destination", "to", "contact"],
    "time": ["start time", "call time", "timestamp", "datetime", "date time", "start", "time", "date"],
    "duration": ["duration", "dur", "seconds", "length"],
    "type": ["call type", "call_type", "type", "direction"],
    "imei": ["imei"],
    "cell": ["first cell address", "cell address", "site address", "tower", "first cell", "cell id", "cgi", "location"],
}

TXN_COLS = {
    "time": ["transaction date", "txn date", "tran date", "value date", "date", "timestamp"],
    "narration": ["narration", "description", "particulars", "transaction details", "remarks", "details"],
    "debit": ["withdrawal amt", "withdrawal", "debit amount", "debit", "dr amount"],
    "credit": ["deposit amt", "deposit", "credit amount", "credit", "cr amount"],
    "amount": ["transaction amount", "txn amount", "amount"],
    "dir": ["dr/cr", "cr/dr", "transaction type", "type"],
    "balance": ["closing balance", "running balance", "balance"],
    "ref": ["utr", "ref no", "reference", "cheque no", "chq no", "ref"],
    "counterparty": ["beneficiary name", "counterparty", "payee", "remitter", "beneficiary"],
    "cp_account": ["beneficiary account", "counterparty account", "to account"],
}

WA_LINE = re.compile(
    r"^‎?\[?(\d{1,2}[/.\\-]\d{1,2}[/.\\-]\d{2,4}),?\s+"
    r"(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap]\.?\s?[Mm]\.?)?)\]?"
    r"\s*(?:-|–)?\s*([^:]{1,80}?):\s(.*)$"
)


def _has(col, cand):
    return re.search(rf"(?<![a-z]){re.escape(cand)}(?![a-z])", col) is not None

def sha256_file(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()

def read_text_file(p):
    p = Path(p)
    ext = p.suffix.lower()
    if ext == ".pdf":
        from pypdf import PdfReader
        return "\n".join(pg.extract_text() or "" for pg in PdfReader(str(p)).pages)
    if ext == ".docx":
        import zipfile
        xml = zipfile.ZipFile(p).read("word/document.xml").decode("utf8", "ignore")
        return re.sub(r"<[^>]+>", " ", xml.replace("</w:p>", "\n"))
    txt = p.read_text(errors="ignore")
    return re.sub(r"<[^>]+>", " ", txt) if ext in (".html", ".htm") else txt

def read_table(p):
    """Read CSV/Excel and find the real header row (bank statements often have a preamble)."""
    p = Path(p)

    if p.suffix.lower() in (".csv", ".tsv"):
        raw = pd.read_csv(
            p, dtype=str, header=None, sep=None,
            engine="python", on_bad_lines="skip"
        )
    else:
        raw = pd.read_excel(p, dtype=str, header=None)

    if raw.empty:
        return pd.DataFrame()

    keys = [
        k for spec in (CALL_COLS, TXN_COLS)
        for v in spec.values()
        for k in v
    ]

    best, best_hits = 0, -1

    for i in range(min(40, len(raw))):
        cells = [
            str(x).strip().lower()
            for x in raw.iloc[i].tolist()
            if str(x) != "nan"
        ]

        hits = sum(
            1 for c in cells
            if any(_has(c, k) for k in keys)
        )

        if hits > best_hits:
            best, best_hits = i, hits

    cols, seen = [], Counter()

    for j, c in enumerate(raw.iloc[best].tolist()):
        c = str(c).strip() if str(c) != "nan" else f"col{j}"
        seen[c] += 1
        cols.append(c if seen[c] == 1 else f"{c}_{seen[c]}")

    df_ = raw.iloc[best + 1:].copy()
    df_.columns = cols

    return df_.dropna(how="all").reset_index(drop=True)

def map_columns(df_, spec, required, what):
    cols = {c: str(c).strip().lower() for c in df_.columns}
    mapping = {}
    for key, cands in spec.items():
        for cand in cands:
            hit = next((c for c, lc in cols.items() if _has(lc, cand) and c not in mapping.values()), None)
            if hit is not None:
                mapping[key] = hit
                break
    if any(k not in mapping for k in required):
        g = gemini([f"Map the columns of this {what} to these keys: {list(spec)}. Return JSON {{key: exact column name or null}}.\n"
                    f"{df_.head(6).to_csv(index=False)}"])
        mapping.update({k: v for k, v in (g or {}).items() if v in df_.columns})
    return mapping

def sniff_kind(p):
    p = Path(p)
    ext = p.suffix.lower()
    kind = next((k for k, exts in KIND_BY_EXT.items() if ext in exts), None)
    if kind == "table":
        try:
            cols = " | ".join(str(c).lower() for c in read_table(p).columns)
        except Exception:
            return "table"
        txn = sum(any(_has(cols, c) for c in TXN_COLS[k]) for k in ("narration", "debit", "credit", "balance", "ref"))
        call = sum(any(_has(cols, c) for c in CALL_COLS[k]) for k in ("a", "b", "duration", "imei", "cell"))
        return "transactions" if txn >= 2 and txn >= call else "calllog" if call >= 2 else "table"
    if ext == ".txt":
        head = p.read_text(errors="ignore").splitlines()[:60]
        if sum(1 for l in head if WA_LINE.match(l)) >= 3:
            return "chat"
    return kind

def inbox_details():
    f = db.INBOX_DIR / "_details.json"
    return json.loads(f.read_text()) if f.exists() else {}

def register_evidence(path, kind=None, note=None, **details):
    p = Path(path)
    det = {**inbox_details().get(p.name, {}), **{k: v for k, v in details.items() if v}}
    h = sha256_file(p)
    ex = db.DB.evidence.find_one({"sha256": h})
    if ex:
        print(f"  duplicate → {ex['_id']} ({p.name})")
        return ex["_id"]
    kind = kind or (det.get("kind") if det.get("kind") not in (None, "", "auto") else None) or sniff_kind(p)
    if not kind:
        print(f"  unsupported file type: {p.name}")
        return None
    eid = next_id("E")
    db.EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    dest = db.EVIDENCE_DIR / f"{eid}_{p.name}"
    if p.resolve() != dest.resolve():
        shutil.copy2(p, dest)
    db.DB.evidence.insert_one({"_id": eid, "orig_name": p.name, "path": str(dest), "kind": kind, "sha256": h,
                            "note": note or det.get("note"), "owner_phone": normalize_phone(det.get("owner_phone")),
                            "account_holder": det.get("account_holder") or None, "account_number": det.get("account_number") or None,
                            "holder_is_org": bool(det.get("holder_is_org")),
                            "start_time": to_iso(det.get("start_time")), "time_source": "investigator" if det.get("start_time") else None,
                            "added_at": now(), "stage": "registered", "error": None})
    print(f"  {eid} ← {p.name} [{kind}]")
    return eid



# ---------------- perception per type ----------------
def perceive_text(eid, p):
    text = read_text_file(p)
    db.DB.documents.insert_one({"evidence_id": eid, "label": "document", "text": text})
    store_identifiers(eid, text)

def perceive_table(eid, p):
    df_ = read_table(p)
    text = df_.to_csv(index=False)
    db.DB.documents.insert_one({"evidence_id": eid, "label": "table", "text": text})
    store_identifiers(eid, text)

def perceive_calllog(eid, p):
    df_ = read_table(p)
    m = map_columns(df_, CALL_COLS, ("b",), "call detail record")
    owner = (db.DB.evidence.find_one({"_id": eid}) or {}).get("owner_phone")      # entered in the upload form
    docs = []
    for _, r in df_.iterrows():
        g = lambda k: (None if m.get(k) is None or pd.isna(r.get(m[k])) else str(r.get(m[k])).strip())
        a = normalize_phone(g("a")) if m.get("a") else owner
        b = normalize_phone(g("b"))
        if not a or not b:
            continue
        typ = (g("type") or "").lower()
        if owner and m.get("a") is None and any(w in typ for w in ("in", "mt", "incoming", "received")):
            a, b = b, a                                    # incoming call to the CDR owner
        dur = pd.to_numeric(g("duration"), errors="coerce") if g("duration") else None
        docs.append({"evidence_id": eid, "a": a, "b": b, "time": to_iso(g("time")),
                     "duration": None if dur is None or pd.isna(dur) else float(dur), "type": g("type"),
                     "imei": g("imei"), "cell": g("cell"), "subject": owner or a})
    if docs:
        db.DB.calls.insert_many(docs)
    for n in {d["a"] for d in docs} | {d["b"] for d in docs}:
        link_phone(n, eid)
    for d in docs:                                         # IMEI → device used by the CDR subject's number
        if d.get("imei"):
            db.DB.assertions.update_one({"evidence_id": eid, "kind": "device_use", "phone": d["subject"], "imei": d["imei"]},
                                     {"$setOnInsert": {"source": "cdr"}, "$min": {"first": d["time"]}, "$max": {"last": d["time"]}},
                                     upsert=True)
    print(f"  {eid}: {len(docs)} calls parsed (columns: {m})")

NARR_STOP = {"UPI", "NEFT", "IMPS", "RTGS", "PAYMENT", "TRANSFER", "SENT", "RECEIVED", "MOBILE", "BANKING", "INB",
             "TRF", "FROM", "BY", "REF", "POS", "ATM", "CASH", "CHQ", "CHEQUE", "NACH", "ACH", "PAY", "TO", "FOR", "VIA"}
MODES = ["UPI", "IMPS", "NEFT", "RTGS", "ATM", "CASH", "CHQ", "CHEQUE", "POS", "NACH", "ACH", "CARD"]

def parse_amount(x):
    if x is None or (isinstance(x, float) and np.isnan(x)):
        return None
    s = str(x).strip()
    if not s or s.lower() in ("nan", "-", "none"):
        return None
    neg = s.startswith("(") or s.startswith("-") or s.lower().endswith("dr")
    s = re.sub(r"[^\d.]", "", s)
    try:
        v = float(s)
    except ValueError:
        return None
    return -v if neg else v

def parse_narration(n):
    n = str(n or "")
    up = n.upper()
    upi = UPI_RE.search(n)
    acc = [a for a in re.findall(r"\b\d{9,18}\b", n)]
    names = [x.strip() for x in re.split(r"[/\-:|*]", n)
             if re.fullmatch(r"[A-Za-z][A-Za-z .&]{2,40}", x.strip() or "") and x.strip().upper() not in NARR_STOP
             and not (x.strip().isupper() and len(x.strip()) <= 4)]
    return {"upi": upi.group(0).lower() if upi else None, "account": acc[-1] if len(acc) > 1 else None,
            "name": names[0] if names else None, "mode": next((m_ for m_ in MODES if re.search(rf"\b{m_}\b", up)), None)}

def perceive_transactions(eid, p):
    e = db.DB.evidence.find_one({"_id": eid})

    if not e:
        raise ValueError(f"Evidence not found: {eid}")
    df_ = read_table(p)
    m = map_columns(df_, TXN_COLS, ("time",), "bank / UPI statement")
    own = node_id("account", e["account_number"]) if e.get("account_number") else f"account:stmt_{eid}"
    holder = None
    if e.get("account_holder"):
        if e.get("holder_is_org"):
            holder = node_id("organization", e["account_holder"])
            db.DB.assertions.insert_one({"evidence_id": eid, "kind": "entity", "node": holder, "type": "organization",
                                      "value": e["account_holder"], "source": "statement"})
        else:
            holder = get_or_create_person(e["account_holder"], evidence_id=eid)
    db.DB.accounts.update_one({"_id": own}, {"$set": {"label": e.get("account_number") or f"Statement {eid}",
                                                   "holder": holder, "holder_name": e.get("account_holder"), "kind": "bank"},
                                          "$addToSet": {"evidence": eid}}, upsert=True)
    docs = []
    for _, r in df_.iterrows():
        g = lambda k: (None if m.get(k) is None or pd.isna(r.get(m[k])) else str(r.get(m[k])).strip())
        t = to_iso(g("time"))
        if not t:
            continue
        deb, cre, amt = parse_amount(g("debit")), parse_amount(g("credit")), parse_amount(g("amount"))
        if deb:
            direction, amount = "out", abs(deb)
        elif cre:
            direction, amount = "in", abs(cre)
        elif amt:
            d_ = (g("dir") or "").lower()
            direction = "out" if (amt < 0 or "dr" in d_ or "debit" in d_ or "withdraw" in d_) else "in"
            amount = abs(amt)
        else:
            continue
        narr = g("narration") or ""
        cp = parse_narration(narr)
        cp_name = g("counterparty") or cp["name"]
        cp_acc = g("cp_account") or cp["upi"] or cp["account"]
        mode = cp["mode"]
        if mode in ("ATM", "CASH") and not cp_acc:
            cp_node = None                                       # cash in / out — no counterparty account
        elif cp_acc:
            cp_node = node_id("account", cp_acc)
        elif cp_name:
            cp_node = f"account:cp_{canon('person', cp_name).replace(' ', '_')}"
        else:
            cp_node = None
        if cp_node:
            db.DB.accounts.update_one({"_id": cp_node}, {"$setOnInsert": {"label": cp_acc or f"{cp_name} (counterparty)",
                                                                       "holder": None, "kind": "upi" if cp["upi"] else "bank"},
                                                      "$set": {"holder_name": cp_name} if cp_name else {},
                                                      "$addToSet": {"evidence": eid}}, upsert=True)
            if cp["upi"]:
                link_identifier("account", cp["upi"], eid, source="statement")
        src, dst = (own, cp_node) if direction == "out" else (cp_node, own)
        docs.append({"evidence_id": eid, "time": t, "amount": amount, "direction": direction, "src": src, "dst": dst,
                     "own": own, "counterparty_name": cp_name, "mode": mode, "ref": g("ref"),
                     "balance": parse_amount(g("balance")), "narration": narr[:300]})
    if docs:
        db.DB.transactions.insert_many(docs)
    print(f"  {eid}: {len(docs)} transactions parsed for {own} (columns: {m})")


def perceive_chat(eid, p):
    text = read_text_file(p)
    msgs = []

    for line in text.splitlines():
        mm = WA_LINE.match(line)

        if mm:
            msgs.append({
                "date": mm[1],
                "time": mm[2],
                "sender": mm[3].strip().lstrip("~").strip(),
                "text": mm[4],
            })

        elif msgs:
            msgs[-1]["text"] += "\n" + line

    # Preserve the original text if no WhatsApp messages are detected.
    if not msgs:
        db.DB.documents.insert_one({
            "evidence_id": eid,
            "label": "chat export",
            "text": text,
        })
        print(f"  {eid}: no chat messages matched the WhatsApp format")
        return

    senders = {}

    for s_ in {m_["sender"] for m_ in msgs}:
        ph = normalize_phone(s_)
        senders[s_] = get_or_create_person(
            None if ph else s_,
            ph,
            evidence_id=eid,
        )

    parts = sorted(set(senders.values()))

    group = (
        node_id(
            "group",
            Path(p).stem.replace("WhatsApp Chat with", "").strip()
        )
        if len(parts) > 2
        else None
    )

    docs, lines = [], []

    for m_ in msgs:
        sp = senders[m_["sender"]]
        t = to_iso(f"{m_['date']} {m_['time']}")

        rec = (
            [group]
            if group
            else [x for x in parts if x != sp]
        )

        docs.append({
            "evidence_id": eid,
            "channel": "chat",
            "time": t,
            "sender": sp,
            "recipients": rec,
            "group": group,
            "text": m_["text"][:4000],
        })

        lines.append(
            f"[{t}] {sp} {display_name(sp)}: {m_['text']}"
        )

        store_identifiers(
            eid,
            m_["text"],
            by_person=sp,
            time_=t,
        )

    if docs:
        db.DB.messages.insert_many(docs)

    db.DB.documents.insert_one({
        "evidence_id": eid,
        "label": "chat export",
        "text": "\n".join(lines),
    })

    print(
        f"  {eid}: {len(docs)} chat messages, "
        f"participants {[display_name(x) for x in parts]}"
    )


def _email_party(name, addr, eid):
    addr = (addr or "").strip().lower()
    nid = node_id("email", addr) if addr else None
    ident = db.DB.identifiers.find_one({"_id": nid}) if nid else None
    pid = (ident or {}).get("person_id") or (find_person(name=name) if name else None)
    if not pid and name and not re.search(r"no-?reply|support|info@|admin@", addr):
        pid = get_or_create_person(name, evidence_id=eid)
    if addr:
        link_identifier("email", addr, eid, pid, source="email_header")
    return pid or nid

def perceive_email(eid, p):
    msg = BytesParser(policy=_email_policy.default).parsebytes(Path(p).read_bytes())
    frm = getaddresses(msg.get_all("from", []))
    sender = _email_party(*frm[0], eid) if frm else None
    rec = [_email_party(n, a, eid) for field in ("to", "cc", "bcc") for n, a in getaddresses(msg.get_all(field, []))]
    try:
        t = to_iso(parsedate_to_datetime(msg["date"]).isoformat()) if msg["date"] else None
    except Exception:
        t = None
    body = msg.get_body(preferencelist=("plain", "html"))
    text = body.get_content() if body else ""
    if body and body.get_content_type() == "text/html":
        text = re.sub(r"<[^>]+>", " ", text)
    db.DB.messages.insert_one({"evidence_id": eid, "channel": "email", "time": t, "sender": sender, "recipients": rec,
                            "subject": msg["subject"], "text": text[:20000]})
    db.DB.documents.insert_one({"evidence_id": eid, "label": "email",
                             "text": f"From: {msg['from']}\nTo: {msg['to']}\nCc: {msg['cc']}\nDate: {msg['date']}\n"
                                     f"Subject: {msg['subject']}\n\n{text}"})
    store_identifiers(eid, text, by_person=sender, time_=t)
    att_dir = db.CASE_DIR / "attachments"
    att_dir.mkdir(parents=True, exist_ok=True)
    for part in msg.iter_attachments():
        fname = part.get_filename() or f"attachment_{uuid.uuid4().hex[:6]}"
        ap = att_dir / f"{eid}_{Path(fname).name}"
        ap.write_bytes(part.get_payload(decode=True) or b"")
        register_evidence(ap, note=f"attachment of {eid} ({msg['subject']})", start_time=t)
    print(f"  {eid}: email from {sender} to {rec}")

def perceive_audio(eid, p):
    utts = perceive_speech(eid, p, "audio transcript")
    store_identifiers(eid, "\n".join(u["text"] for u in utts))
    print(f"  {eid}: {len(utts)} utterances, voices {sorted({u['voice_id'] for u in utts if u['voice_id']})}")


def labelling_status():
    db.require_case()

    people = list(
        db.DB.persons.find(
            {"merged_into": None},
            {"_id": 1, "name": 1, "status": 1}
        )
    )

    unidentified = [
        p for p in people
        if not p.get("name") or p.get("status") == "unidentified"
    ]

    print(
        f"Labelling status: {len(people) - len(unidentified)} identified, "
        f"{len(unidentified)} unidentified people."
    )

    return {
        "total": len(people),
        "identified": len(people) - len(unidentified),
        "unidentified": len(unidentified),
    }