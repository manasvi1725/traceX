import re
import json
import time

import pandas as pd
from PIL import Image
from google.genai import types

import database as db

from shared_helpers import (
    gemini,
    mmss,
    chunks,
    jpeg_bytes,
    get_gemini_client,
    norm_name,
)

from config import GEMINI_MODEL, GEMINI_REASON_MODEL

from case_profiles import (
    case_brief,
    case_profile,
    FACT_CATEGORIES,
    all_relation_types,
    relation_group,
    to_iso,
)

from identity_store import (
    ROLES,
    person,
    find_person,
    normalize_phone,
    link_phone,
    get_or_create_person,
    add_alias,
    link_identifier,
    node_id,
    touch,
    auto_merge_by_name,
    display_name,
    people_in,
)

from audio_processing import labeled_transcript
from video_processing import abs_time, offset_to_sec


def extract_spec():
    prof = case_profile()
    rel_txt = "; ".join(f"{g}: {', '.join(v)}" for g, v in prof["relation_groups"].items())
    ent_txt = ", ".join(prof["entity_types"])
    return f"""
Return ONLY JSON:
{{"summary": "2-4 sentence summary of this evidence, focused on the case",
 "persons": [{{"ref": "known id like P3, or new local ref p1,p2..", "name": str|null, "aliases": [str], "phones": [str],
              "emails": [str], "role": "{'|'.join(ROLES)}", "description": str}}],
 "entities": [{{"ref": "x1..", "type": "one of: {ent_txt}", "value": "canonical value (plate, account no., UPI id, company name, address, IP, domain…)",
               "detail": str, "attributes": {{"any useful key": "value, e.g. ifsc, bank, registered_address, created_at, quantity"}}}}],
 "events": [{{"ref": "ev1..", "time": "ISO-8601 absolute or null", "end_time": "ISO or null", "time_precision": "exact|minute|hour|day|approx",
             "video_offset": "MM:SS or null", "description": str, "location": "entity ref or null", "participants": ["refs"],
             "quote": "verbatim supporting text or null"}}],
 "relations": [{{"src": "ref", "type": "one of the RELATION TYPES", "dst": "ref", "time": "ISO or null", "amount": number|null,
                "currency": str|null, "detail": str, "quote": "verbatim supporting line or null", "confidence": 0.0-1.0}}],
 "facts": [{{"about": "ref or null", "category": "{'|'.join(FACT_CATEGORIES)}", "claimed_by": "ref of who says it (for claims, alibis, statements) or null",
            "statement": str, "time": "ISO or null", "confidence": 0.0-1.0}}]}}
RELATION TYPES (by group) — {rel_txt}
Rules:
- Write all output in English (translate non-English evidence; keep quotes verbatim in the original language).
- Use ONLY what this evidence supports; never invent names, numbers or amounts.
- Reuse known ids (P..) from the case context whenever the evidence is about them. Unnamed people with no id go in facts.
- Direction matters: src does/sends/pays/owns → dst. Put money amounts on financial relations.
- Every claim, denial, alibi or statement a person makes → a fact with category claim/alibi/statement and claimed_by.
- Suspicious documents (invoice without delivery, backdated/altered, mismatched signatures, fake IDs) → fact category document_anomaly.
- Confidence: directly visible/explicit = 0.9, strongly implied = 0.6, weak inference = 0.4.
- Case focus: {prof['hints'] + prof['watch_for']}"""

def gemini_extract(eid, parts_intro, extra_parts=(), model=GEMINI_MODEL):
    e = db.DB.evidence.find_one({"_id": eid}) or {}
    meta = f"FILE: {e.get('orig_name')} | investigator note: {e.get('note') or '-'} | recorded at: {e.get('start_time') or 'unknown'}"
    prompt = f"You are a forensic intelligence analyst.\n{case_brief()}\n\nEVIDENCE {eid}\n{meta}\n{parts_intro}\n{extract_spec()}"
    return gemini(list(extra_parts) + [prompt], model=model)

OWNERSHIP_LINKS = {"USES_PHONE": "phone", "USES_EMAIL": "email", "USES_HANDLE": "handle", "HOLDS_ACCOUNT": "account",
                   "USES_DEVICE": "device"}

def resolve_refs(eid, data):
    refmap = {}
    for p in data.get("persons") or []:
        ref, name = str(p.get("ref") or ""), (p.get("name") or "").strip() or None
        phones = [x for x in (normalize_phone(ph) for ph in p.get("phones") or []) if x]
        if re.fullmatch(r"P\d+", ref) and person(ref):
            pid = person(ref)["_id"]            # never auto-name a face the investigator left unnamed
            for ph in phones:
                link_phone(ph, eid, pid)
            db.DB.persons.update_one({"_id": pid}, {"$addToSet": {"evidence": eid}})
        elif name or phones:
            pid = get_or_create_person(name, phones[0] if phones else None, p.get("role"), p.get("description"), eid)
            for ph in phones[1:]:
                link_phone(ph, eid, pid)
        else:
            continue
        for em in p.get("emails") or []:
            link_identifier("email", em, eid, pid, source="gemini")
        for a in p.get("aliases") or []:
            add_alias(pid, a)
        refmap[ref] = pid
        if name:
            refmap[norm_name(name)] = pid
    for e in data.get("entities") or []:
        value = str(e.get("value") or "").strip()
        etype = (e.get("type") or "object").lower()
        if not value:
            continue
        if etype == "person":
            pid = get_or_create_person(value, evidence_id=eid)
            refmap[str(e.get("ref"))] = pid
            continue
        if etype == "phone" and normalize_phone(value):
            link_phone(normalize_phone(value), eid)
            nid = f"phone:{normalize_phone(value)}"
        else:
            nid = node_id(etype, value)
            if etype in ("email", "handle", "device", "ip", "domain", "account"):
                link_identifier(etype, value, eid, source="gemini")
        db.DB.assertions.insert_one({"evidence_id": eid, "kind": "entity", "node": nid, "type": etype, "value": value,
                                  "detail": e.get("detail"), "attributes": e.get("attributes") or {}, "source": "gemini"})
        refmap[str(e.get("ref"))] = nid
        refmap[norm_name(value)] = nid
    return refmap

def _ref(refmap, r):
    if not r:
        return None
    r = str(r).strip()
    if r in refmap:
        return refmap[r]
    m = re.search(r"\bP\d+\b", r)
    if m and person(m.group(0)):
        return person(m.group(0))["_id"]
    ph = normalize_phone(r)
    if ph:
        return find_person(phone=ph) or f"phone:{ph}"
    return refmap.get(norm_name(r)) or find_person(name=r)

def _event_time(eid, ev):
    t = to_iso(ev.get("time"))
    if not t and ev.get("video_offset"):
        t = abs_time(eid, offset_to_sec(ev["video_offset"]))      # anchored by recording start time
    return t

def store_extraction(eid, data, faces_in_evidence=()):
    if not data:
        return
    if data.get("summary"):
        db.DB.evidence.update_one({"_id": eid}, {"$set": {"summary": data["summary"]}})
    refmap = resolve_refs(eid, data)
    single_face = list(set(faces_in_evidence))[0] if len(set(faces_in_evidence)) == 1 else None
    rtypes = set(all_relation_types())
    for i, ev in enumerate(data.get("events") or []):
        parts = [x for x in (_ref(refmap, p) for p in ev.get("participants") or []) if x]
        db.DB.assertions.insert_one({"evidence_id": eid, "kind": "event", "node": f"event:{eid}:{i}",
                                  "time": _event_time(eid, ev), "end_time": to_iso(ev.get("end_time")),
                                  "time_precision": ev.get("time_precision") or ("exact" if ev.get("time") else "approx"),
                                  "video_offset": ev.get("video_offset"), "description": ev.get("description"),
                                  "location": _ref(refmap, ev.get("location")), "participants": parts,
                                  "quote": ev.get("quote"), "source": "gemini"})
        touch(*[p for p in parts if p.startswith("P")])
    for r in data.get("relations") or []:
        s, d = _ref(refmap, r.get("src")), _ref(refmap, r.get("dst"))
        rtype = re.sub(r"[^A-Z_]", "_", (r.get("type") or "OTHER").upper())
        if not s or not d or s == d:
            continue
        rtype = rtype if rtype in rtypes else "OTHER"
        db.DB.assertions.insert_one({"evidence_id": eid, "kind": "relation", "src": s, "dst": d, "type": rtype,
                                  "group": relation_group(rtype), "time": to_iso(r.get("time")),
                                  "amount": r.get("amount"), "currency": r.get("currency"), "detail": r.get("detail"),
                                  "quote": r.get("quote"), "confidence": float(r.get("confidence") or 0.5), "source": "gemini"})
        if rtype in OWNERSHIP_LINKS and s.startswith("P"):                     # ownership → identity links
            if d.startswith("phone:"):
                link_phone(d[6:], eid, s)
            elif rtype == "HOLDS_ACCOUNT" and d.startswith("account:"):
                db.DB.accounts.update_one({"_id": d, "holder": None}, {"$set": {"holder": s}})
                db.DB.identifiers.update_one({"_id": d, "person_id": None}, {"$set": {"person_id": s}})
            else:
                db.DB.identifiers.update_one({"_id": d, "person_id": None}, {"$set": {"person_id": s}})
        touch(s, d)
    for f in data.get("facts") or []:
        about = _ref(refmap, f.get("about")) or single_face
        db.DB.assertions.insert_one({"evidence_id": eid, "kind": "fact", "about": about, "category": f.get("category"),
                                  "claimed_by": _ref(refmap, f.get("claimed_by")), "statement": f.get("statement"),
                                  "time": to_iso(f.get("time")), "confidence": float(f.get("confidence") or 0.5),
                                  "source": "gemini"})
        touch(about)

def people_block(eid):
    lines = []
    for pid in people_in(eid):
        p = person(pid)
        times = sorted({mmss(s["t"]) for s in db.DB.sightings.find({"evidence_id": eid, "person_id": pid})})
        lines.append(f"- {pid}: {p.get('name') or 'UNIDENTIFIED (keep as ' + pid + ')'} role={p.get('role')}"
                     + (f" visible at {', '.join(times[:20])}" if times else ""))
    objs = [f"{a['value']}×{a['count']}" for a in db.DB.assertions.find({"evidence_id": eid, "kind": "object_detection"})]
    return ("FACES RECOGNISED IN THIS EVIDENCE (face-matching, use these ids):\n" + ("\n".join(lines) or "- none") +
            f"\nOBJECTS DETECTED (YOLO): {', '.join(objs) or 'none'}")

def _doc_text(eid):
    return "\n".join(d["text"] for d in db.DB.documents.find({"evidence_id": eid}))

def understand_text(eid, label="document"):
    for c in chunks(_doc_text(eid)):
        store_extraction(eid, gemini_extract(eid, f"TYPE: {label}\nCONTENT:\n{c}"))

def understand_calllog(eid):
    calls = pd.DataFrame(list(db.DB.calls.find({"evidence_id": eid})))
    if calls.empty:
        return
    who = lambda n: f"{n} ({display_name(find_person(phone=n))})" if find_person(phone=n) else n
    calls["pair"] = calls.apply(lambda r: " ↔ ".join(sorted([who(r["a"]), who(r["b"])])), axis=1)
    calls["t"] = pd.to_datetime(calls["time"], errors="coerce")
    calls["night"] = calls["t"].dt.hour.between(0, 4)
    agg = calls.groupby("pair").agg(calls=("pair", "size"), total_sec=("duration", "sum"), first=("time", "min"),
                                    last=("time", "max"), night=("night", "sum")).sort_values("calls", ascending=False)
    towers = calls.dropna(subset=["cell"]).groupby(["subject", "cell"]).agg(n=("cell", "size"), first=("time", "min"),
                                                                            last=("time", "max")).reset_index() \
        if "cell" in calls and calls["cell"].notna().any() else pd.DataFrame()
    imeis = calls.dropna(subset=["imei"]).groupby(["subject", "imei"]).size().reset_index(name="n") \
        if "imei" in calls and calls["imei"].notna().any() else pd.DataFrame()
    summary = (f"CONTACT PAIRS (top 40):\n{agg.head(40).to_csv()}\n\nCELL TOWERS / LOCATIONS:\n"
               f"{towers.sort_values('n', ascending=False).head(40).to_csv(index=False) if len(towers) else 'none'}\n\n"
               f"HANDSETS (IMEI):\n{imeis.to_csv(index=False) if len(imeis) else 'none'}")
    db.DB.documents.insert_one({"evidence_id": eid, "label": "call-log summary", "text": summary})
    store_extraction(eid, gemini_extract(eid, "TYPE: call detail record summary (pairs, counts, durations, night calls 00-05h, "
                                              "cell towers, handsets). Cell tower addresses are approximate locations.\n" + summary))

def understand_transactions(eid):
    tx = pd.DataFrame(list(db.DB.transactions.find({"evidence_id": eid})))
    if tx.empty:
        return
    tx["cp"] = tx["counterparty_name"].fillna("") + " " + tx.apply(lambda r: r["dst"] if r["direction"] == "out" else r["src"], axis=1).fillna("cash")
    by_cp = tx.groupby(["direction", "cp"]).agg(n=("amount", "size"), total=("amount", "sum"), first=("time", "min"),
                                                last=("time", "max")).reset_index().sort_values("total", ascending=False)
    big = tx.sort_values("amount", ascending=False).head(30)[["time", "direction", "amount", "cp", "mode", "narration"]]
    cash = tx[tx["mode"].isin(["ATM", "CASH"])][["time", "direction", "amount", "narration"]].head(30)
    summary = (f"TOTAL IN {tx[tx.direction == 'in'].amount.sum():,.0f} | OUT {tx[tx.direction == 'out'].amount.sum():,.0f} | "
               f"{len(tx)} txns {tx.time.min()} → {tx.time.max()}\n\nBY COUNTERPARTY (top 40):\n{by_cp.head(40).to_csv(index=False)}\n\n"
               f"LARGEST 30:\n{big.to_csv(index=False)}\n\nCASH:\n{cash.to_csv(index=False) if len(cash) else 'none'}")
    db.DB.documents.insert_one({"evidence_id": eid, "label": "statement summary", "text": summary})
    store_extraction(eid, gemini_extract(eid, "TYPE: bank / UPI statement summary. Identify who the counterparties are, "
                                              "purpose of key payments, suspicious items.\n" + summary))

def understand_audio(eid):
    tr = labeled_transcript(eid)
    for c in chunks(tr):
        store_extraction(eid, gemini_extract(
            eid, "TYPE: audio recording transcript. Speaker labels come from voice-print matching: "
                 "'P..' speakers are identified people, 'Voice V..' are unidentified voices. Offsets are [MM:SS] from "
                 "the recording start.\n" + c))

def understand_image(eid):
    e = db.DB.evidence.find_one({"_id": eid})
    img = Image.open(e["path"])
    prompt = (people_block(eid) + f"\nEXIF: {e.get('exif') or {}}\nTYPE: photograph. Describe each person (appearance, clothing, "
              "action), ALL visible text (OCR), vehicle number plates, location clues (signboards, landmarks), time clues, "
              "documents, screens (chats, payment apps, transaction ids), objects of interest.")
    store_extraction(eid, gemini_extract(eid, prompt, [types.Part.from_bytes(data=jpeg_bytes(img), mime_type="image/jpeg")]),
                     people_in(eid))

def understand_video(eid):
    e = db.DB.evidence.find_one({"_id": eid})
    client = get_gemini_client()

    f = client.files.upload(file=e["path"])

    while f.state.name == "PROCESSING":
        time.sleep(5)
        f = client.files.get(name=f.name)

    if f.state.name != "ACTIVE":
        raise RuntimeError(f"video upload failed: {f.state}")

    prompt = (
        people_block(eid)
        + "\nSPEAKER-LABELLED TRANSCRIPT (voice-prints):\n"
        + (labeled_transcript(eid)[:15000] or "none")
        + "\nTYPE: video. Build a timeline (video_offset MM:SS) of what each person does, who speaks, ALL visible "
        "text, vehicle number plates, location clues, objects of interest."
    )

    try:
        store_extraction(eid, gemini_extract(eid, prompt, [f]), people_in(eid))
    finally:
        client.files.delete(name=f.name)

def blocking_faces(eid):
    return [pid for pid in people_in(eid) if person(pid).get("status") == "unidentified"]

def understand_pending(force=False):
    db.require_case()
    for e in list(db.DB.evidence.find({"stage": "perceived"})):
        block = blocking_faces(e["_id"]) if e["kind"] in ("image", "video") else []
        if block and not force:
            print(f"⏸ {e['_id']} waiting for face labels: {block}")
            continue
        print(f"▶ understanding {e['_id']} ({e['kind']})")
        try:
            db.DB.assertions.delete_many({"evidence_id": e["_id"], "source": "gemini"})   # idempotent re-runs
            db.DB.documents.delete_many({"evidence_id": e["_id"], "label": {"$in": ["call-log summary", "statement summary"]}})
            UNDERSTAND[e["kind"]](e["_id"])
            db.DB.evidence.update_one({"_id": e["_id"]}, {"$set": {"stage": "understood", "error": None}})
        except Exception as ex:
            db.DB.evidence.update_one({"_id": e["_id"]}, {"$set": {"error": repr(ex)[:500]}})
            print(f"  ✖ failed: {ex!r}")
    auto_merge_by_name()
    db.save_case()
