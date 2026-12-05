import re
import json
from collections import defaultdict
from itertools import combinations

import phonenumbers

import database as db

from config import (
    DEFAULT_PHONE_REGION,
    NAME_FUZZY_THRESHOLD,
    GEMINI_REASON_MODEL,
)

from shared_helpers import norm_name, gemini
from case_profiles import case_brief
ROLES = ["suspect", "victim", "witness", "associate", "officer", "unknown"]

def normalize_phone(s):
    if s is None:
        return None
    s = re.sub(r"\.0$", "", str(s).strip())
    if not s or s.lower() in ("nan", "none"):
        return None
    try:
        n = phonenumbers.parse(s, DEFAULT_PHONE_REGION)
        if phonenumbers.is_valid_number(n):
            return phonenumbers.format_number(n, phonenumbers.PhoneNumberFormat.E164)
    except phonenumbers.NumberParseException:
        pass
    return None

def extract_phones(text):
    return list({phonenumbers.format_number(m.number, phonenumbers.PhoneNumberFormat.E164)
                 for m in phonenumbers.PhoneNumberMatcher(text or "", DEFAULT_PHONE_REGION)})

def touch(*pids):
    pids = [p for p in pids if p]
    if pids:
        db.DB.persons.update_many({"_id": {"$in": pids}}, {"$set": {"dirty": True}})

def person(pid):
    p = db.DB.persons.find_one({"_id": pid})
    while p and p.get("merged_into"):
        p = db.DB.persons.find_one({"_id": p["merged_into"]})
    return p

def display_name(pid):
    p = person(pid)
    if not p:
        return str(pid)
    return p.get("name") or f"Unidentified {p['_id']}"

def add_alias(pid, alias):
    if alias and str(alias).strip():
        db.DB.persons.update_one({"_id": pid}, {"$addToSet": {"aliases": str(alias).strip(),
                                                           "aliases_norm": norm_name(alias)}})

def find_person(name=None, phone=None):
    if phone:
        ph = db.DB.phones.find_one({"_id": phone})
        if ph and ph.get("person_id"):
            p = person(ph["person_id"])
            return p["_id"] if p else None
    n = norm_name(name)
    if n:
        p = db.DB.persons.find_one({"aliases_norm": n, "merged_into": None})
        if p:
            return p["_id"]
    return None

def create_person(name=None, role="unknown", description=None, status=None, evidence_id=None):
    pid = db.next_id("P")
    db.DB.persons.insert_one({"_id": pid, "name": name, "aliases": [], "aliases_norm": [], "phones": [],
                           "role": role or "unknown", "is_suspect": role == "suspect",
                           "status": status or ("identified" if name else "unidentified"),
                           "identified_by": None, "description": [description] if description else [],
                           "evidence": [evidence_id] if evidence_id else [], "merged_into": None,
                           "dirty": True, "created_at": db.now()})
    if name:
        add_alias(pid, name)
    return pid

def link_phone(number, evidence_id=None, pid=None, force=False):
    if not number:
        return
    db.DB.phones.update_one({"_id": number}, {"$setOnInsert": {"person_id": None, "first_seen": db.now()},
                                           **({"$addToSet": {"evidence": evidence_id}} if evidence_id else {})},
                         upsert=True)
    if pid:
        cur = db.DB.phones.find_one({"_id": number})["person_id"]
        if cur and cur != pid and not force:
            print(f"  ⚠ {number} already linked to {display_name(cur)}; not re-assigning to {display_name(pid)}")
            return
        if cur and cur != pid:
            db.DB.persons.update_one({"_id": cur}, {"$pull": {"phones": number}})
            touch(cur)
        db.DB.phones.update_one({"_id": number}, {"$set": {"person_id": pid}})
        db.DB.persons.update_one({"_id": pid}, {"$addToSet": {"phones": number}})
        touch(pid)

def get_or_create_person(name=None, phone=None, role=None, description=None, evidence_id=None):
    name = name.strip() if name and str(name).strip() else None
    pid = find_person(name, phone)
    if pid is None:
        pid = create_person(name, role, description, evidence_id=evidence_id)
    else:
        p = db.DB.persons.find_one({"_id": pid})
        upd = {}
        if name and not p.get("name"):
            upd.update(name=name, status="identified")
        if role and role != "unknown" and p.get("role") in (None, "unknown"):
            upd.update(role=role, is_suspect=role == "suspect")
        if upd:
            db.DB.persons.update_one({"_id": pid}, {"$set": upd})
        if description:
            db.DB.persons.update_one({"_id": pid}, {"$addToSet": {"description": description}})
        if evidence_id:
            db.DB.persons.update_one({"_id": pid}, {"$addToSet": {"evidence": evidence_id}})
        if name:
            add_alias(pid, name)
    if phone:
        link_phone(phone, evidence_id, pid)
    touch(pid)
    return pid

def merge_persons(keep, drop):
    """Fold `drop` into `keep` everywhere (faces, voices, phones, assertions...)."""
    if keep == drop:
        return keep
    k, d = db.DB.persons.find_one({"_id": keep}), db.DB.persons.find_one({"_id": drop})
    for coll, field in [("faces", "person_id"), ("sightings", "person_id"), ("voices", "person_id"),
                        ("phones", "person_id"), ("identifiers", "person_id"), ("assertions", "src"),
                        ("assertions", "dst"), ("assertions", "about"), ("assertions", "claimed_by"),
                        ("messages", "sender"), ("accounts", "holder")]:
        db.DB[coll].update_many({field: drop}, {"$set": {field: keep}})
    for coll, field in [("assertions", "participants"), ("messages", "recipients")]:
        db.DB[coll].update_many({field: drop}, {"$set": {f"{field}.$": keep}})
    db.DB.voices.update_many({"votes.person_id": drop}, {"$set": {"votes.$[v].person_id": keep}},
                          array_filters=[{"v.person_id": drop}])
    upd = {"$addToSet": {"aliases": {"$each": d.get("aliases", [])},
                         "aliases_norm": {"$each": d.get("aliases_norm", [])},
                         "phones": {"$each": d.get("phones", [])},
                         "description": {"$each": d.get("description", [])},
                         "evidence": {"$each": d.get("evidence", [])}},
           "$set": {"dirty": True}}
    for f in ("name", "role"):
        if not k.get(f) or k.get(f) == "unknown":
            upd["$set"][f] = d.get(f)
    if d.get("is_suspect"):
        upd["$set"]["is_suspect"] = True
    if k.get("status") != "identified" and d.get("status") == "identified":
        upd["$set"]["status"] = "identified"
    db.DB.persons.update_one({"_id": keep}, upd)
    db.DB.persons.update_one({"_id": drop}, {"$set": {"merged_into": keep, "status": "merged"}})
    db.DB.nodes.delete_one({"_id": drop})
    print(f"  merged {drop} → {keep} ({display_name(keep)})")
    return keep

def auto_merge_by_name():
    groups = defaultdict(list)
    for p in db.DB.persons.find({"merged_into": None, "name": {"$ne": None}}):
        groups[norm_name(p["name"])].append(p["_id"])
    for ids in groups.values():
        ids = sorted(ids, key=lambda s: int(s[1:]))
        for d in ids[1:]:
            merge_persons(ids[0], d)

# ---------- canonical keys: the same real-world thing gets the same node id across all evidence ----------
ORG_SUFFIX_RE = re.compile(r"\b(private limited|pvt\.?\s*ltd\.?|pvt|limited|ltd\.?|llp|inc\.?|corp(oration)?\.?|"
                           r"co\.?|company|plc|gmbh|llc|enterprises?|& co)\b", re.I)
UPI_RE = re.compile(r"\b[\w.\-]{2,}@(?!gmail|yahoo|hotmail|outlook)[a-z]{2,}\b(?!\.)", re.I)
EMAIL_RE = re.compile(r"\b[\w.+\-]+@[\w\-]+\.[\w.\-]+\b")
IP_RE = re.compile(r"\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b")
URL_RE = re.compile(r"\b(?:https?://)?(?:www\.)?([a-z0-9\-]+\.(?:com|in|net|org|io|co|info|xyz|online|site|app|me|biz|top|shop)(?:\.[a-z]{2})?)\b", re.I)
PLATE_RE = re.compile(r"\b((?:AN|AP|AR|AS|BR|CH|CG|DD|DL|DN|GA|GJ|HP|HR|JH|JK|KA|KL|LA|LD|MH|ML|MN|MP|MZ|NL|OD|OR|PB|PY|RJ|SK|TN|TR|TS|UK|UP|WB)"
                      r"[ -]?\d{1,2}[ -]?[A-Z]{1,3}[ -]?\d{4})\b")   # Indian registration plates
IMEI_RE = re.compile(r"\bIMEI[:\s#]*([0-9]{15})\b", re.I)
IFSC_RE = re.compile(r"\b[A-Z]{4}0[A-Z0-9]{6}\b")

def canon(etype, value):
    v = str(value or "").strip()
    if not v:
        return ""
    if etype == "vehicle":
        return re.sub(r"[^A-Z0-9]", "", v.upper())
    if etype == "phone":
        return normalize_phone(v) or re.sub(r"\D", "", v)
    if etype in ("email", "domain"):
        return v.lower().strip(" .")
    if etype == "handle":
        return v.lower().lstrip("@")
    if etype == "account":
        return v.lower() if "@" in v else re.sub(r"[^A-Z0-9]", "", v.upper())
    if etype == "ip":
        return v
    if etype == "organization":
        return norm_name(re.sub(r"[^\w ]", " ", ORG_SUFFIX_RE.sub(" ", v.lower()))) or norm_name(v)
    return norm_name(re.sub(r"[^\w ,\-]", " ", v))

def node_id(etype, value):
    if etype == "person":
        return value
    nid = f"{etype}:{canon(etype, value)}"
    a = db.DB.node_alias.find_one({"_id": nid})           # investigator / Gemini confirmed duplicates
    return a["to"] if a else nid

def canon_node(nid):
    if nid and str(nid).startswith("P"):
        p = person(nid)
        return p["_id"] if p else nid
    seen = set()
    while nid and nid not in seen:
        seen.add(nid)
        a = db.DB.node_alias.find_one({"_id": nid})
        if not a:
            break
        nid = a["to"]
    return nid

def link_identifier(itype, value, evidence_id=None, pid=None, source="regex"):
    """Email / handle / device / IP / domain / account identifiers,
    optionally tied to a person.
    """

    if itype == "phone":
        return link_phone(normalize_phone(value), evidence_id, pid)

    nid = node_id(itype, value)

    if not nid or nid.endswith(":"):
        return None

    update = {
        "$setOnInsert": {
            "type": itype,
            "value": str(value).strip(),
            "person_id": None
        },
        "$addToSet": {
            "sources": source
        }
    }

    if evidence_id:
        update["$addToSet"]["evidence"] = evidence_id

    db.DB.identifiers.update_one(
        {"_id": nid},
        update,
        upsert=True
    )

    if pid:
        db.DB.identifiers.update_one(
            {"_id": nid, "person_id": None},
            {"$set": {"person_id": pid}}
        )
        touch(pid)

    return nid

def extract_identifiers(text):
    """Deterministic identifiers in any text (documents, transcripts, chats, emails)."""
    text = text or ""
    out = [("email", m) for m in set(EMAIL_RE.findall(text))]
    emails = {e for _, e in out}
    out += [("account", m) for m in set(UPI_RE.findall(text)) if m not in emails and not any(m in e for e in emails)]
    out += [("ip", m) for m in set(IP_RE.findall(text))]
    out += [("domain", m.lower()) for m in set(URL_RE.findall(text)) if not any(m.lower() in e.lower() for e in emails)]
    out += [("vehicle", m) for m in set(PLATE_RE.findall(text.upper()))]
    out += [("device", "IMEI " + m) for m in set(IMEI_RE.findall(text))]
    out += [("phone", p) for p in extract_phones(text)]
    return out

def store_identifiers(eid, text, by_person=None, time_=None):
    nids = []
    for itype, val in extract_identifiers(text):
        if itype == "phone":
            link_phone(val, eid)
            nid = f"phone:{val}"
        elif itype == "vehicle":
            nid = node_id("vehicle", val)
        else:
            nid = link_identifier(itype, val, eid)
        if not nid:
            continue
        nids.append(nid)
        db.DB.assertions.insert_one({"evidence_id": eid, "kind": "identifier", "node": nid, "type": itype, "value": val,
                                  "by": by_person, "time": time_, "source": "regex"})
    return nids

def merge_nodes(keep, drop):
    """Non-person duplicates (organisations, locations, accounts...) — alias drop → keep."""
    if keep != drop:
        db.DB.node_alias.update_one({"_id": drop}, {"$set": {"to": keep, "at": db.now()}}, upsert=True)

# ---------- possible duplicates (fuzzy names) — Gemini opinion + investigator decision ----------
try:
    from rapidfuzz import fuzz
    _ratio = lambda a, b: fuzz.token_sort_ratio(a, b)
except ImportError:
    from difflib import SequenceMatcher
    _ratio = lambda a, b: 100 * SequenceMatcher(None, " ".join(sorted(a.split())), " ".join(sorted(b.split()))).ratio()

def find_duplicate_candidates():
    cands = []
    ppl = [(p["_id"], norm_name(p["name"])) for p in db.DB.persons.find({"merged_into": None, "name": {"$ne": None}})]
    for (a, na), (b, nb) in combinations(ppl, 2):
        sc = _ratio(na, nb)
        if sc >= NAME_FUZZY_THRESHOLD or (len(na) > 3 and (f" {na} " in f" {nb} " or f" {nb} " in f" {na} ")):
            cands.append(("person", a, b, sc))
    for t in ("organization", "location"):
        ns = [(n["_id"], n["_id"].split(":", 1)[1]) for n in db.DB.nodes.find({"type": t})]
        for (a, na), (b, nb) in combinations(ns, 2):
            sc = _ratio(na, nb)
            if sc >= NAME_FUZZY_THRESHOLD:
                cands.append((t, a, b, sc))
    new = 0
    for kind, a, b, sc in cands:
        key = "|".join(sorted([a, b]))
        if not db.DB.merge_candidates.find_one({"_id": key}):
            db.DB.merge_candidates.insert_one({"_id": key, "kind": kind, "a": a, "b": b, "score": round(sc, 1),
                                            "status": "pending", "created_at": db.now()})
            new += 1
    if new:
        adjudicate_duplicates()
    return new

def _brief_of(x):
    if x.startswith("P"):
        p = person(x) or {}
        return {"id": x, "name": p.get("name"), "aliases": p.get("aliases"), "phones": p.get("phones"), "role": p.get("role"),
                "description": (p.get("description") or [])[:3], "evidence": (p.get("evidence") or [])[:8]}
    n = db.DB.nodes.find_one({"_id": x}) or {}
    return {"id": x, "label": n.get("label"), "attrs": {k: v for k, v in (n.get("attrs") or {}).items() if k != "face"},
            "evidence": (n.get("evidence") or [])[:8]}

def adjudicate_duplicates():
    pend = list(db.DB.merge_candidates.find({"status": "pending", "gemini_verdict": None}))
    for i in range(0, len(pend), 25):
        part = [{"key": c["_id"], "a": _brief_of(c["a"]), "b": _brief_of(c["b"])} for c in pend[i:i + 25]]
        res = gemini([f"{case_brief()}\n\nFor each pair decide whether A and B are the same real-world entity. Similar names "
                      "alone are NOT enough — consider phones, roles, context. Return JSON {\"results\": [{\"key\", "
                      "\"verdict\": \"same|different|unsure\", \"reason\"}]}\n" + json.dumps(part, default=str)], model=GEMINI_REASON_MODEL)
        for r in res.get("results", []):
            db.DB.merge_candidates.update_one({"_id": r.get("key")}, {"$set": {"gemini_verdict": r.get("verdict"),
                                                                            "gemini_reason": r.get("reason")}})

def decide_duplicate(key, same):
    c = db.DB.merge_candidates.find_one({"_id": key})
    if not c:
        return
    if same:
        if c["kind"] == "person":
            a, b = sorted([c["a"], c["b"]], key=lambda s: int(s[1:]))
            merge_persons(a, b)
        else:
            merge_nodes(c["a"], c["b"])
    db.DB.merge_candidates.update_one({"_id": key}, {"$set": {"status": "merged" if same else "different",
                                                           "decided_by": "investigator", "decided_at": db.now()}})


def people_in(eid):
    ids = {
        face["person_id"]
        for face in db.DB.faces.find({"evidence_id": eid})
    } | {
        sighting["person_id"]
        for sighting in db.DB.sightings.find({"evidence_id": eid})
    }

    ids = {
        person_id
        for person_id in ids
        if person(person_id)
    }

    return sorted(ids)



    