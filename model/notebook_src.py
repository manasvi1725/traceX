# %% [markdown]
# # 🕵️ Evidence Intelligence Pipeline
#
# **Evidence → Perception → Investigator labelling → Understanding (Gemini) → Knowledge graph (MongoDB) → Patterns · Timeline · Statement checks · Notes · Gaps**
#
# Works for every case type — violent crime, fraud / scam, corporate & financial crime, cyber crime, narcotics, trafficking, missing person, or general. The case type tunes what Gemini looks for and the analyst checklist; all ~36 pattern detectors run on every case.
#
# | Step | What happens |
# |---|---|
# | Case context (cell 9) | Investigator ID → pick / create an investigation → case type, what it is about, incident window & location, amount threshold. Gemini can suggest extra case-specific entity/relation types — you approve them. |
# | Known people (10) | Suspects, victims, witnesses with optional photo (face matching). |
# | Evidence (11) | Documents/PDF, tables, call logs (CDR incl. towers & IMEI), bank/UPI statements, WhatsApp chats, e-mails (+attachments), audio, images (EXIF time/GPS), video. Per-file type, recording time, CDR owner, account holder. SHA-256 chain of custody. |
# | 1. Perception (12) | Whisper speech-to-text (auto language) · ECAPA voice-prints · YOLO objects · face matching · voice↔face linking · parsers for calls, money, chats, e-mail · identifiers (phones, e-mails, UPI, IPs, domains, plates, IMEI) |
# | 2. Labelling (13) | Unnamed faces **must** be named / marked "can't identify" before Gemini sees that image/video. Possible duplicate people/companies (Gemini gives an opinion, you decide), unknown voices, unknown numbers. |
# | 3. Understanding (14) | Gemini reads each evidence item with the case context → persons, entities, events, ~65 relation types in 10 groups, amounts, claims/alibis, document anomalies — every item cites its evidence. |
# | 4. Graph (15) | Rebuilt into MongoDB `nodes` + `edges`: each edge carries evidence ids, times, amounts, quotes, confidence, source, verification verdict. |
# | 5. Patterns (16) | Network · communication · place & time · money flows · corporate · digital · statements · evidence quality. |
# | 6. Timeline (17) | One timeline from events, calls, chats, e-mails, payments, face sightings, spoken lines, recordings — real clock times, key moments, unaccounted gaps. |
# | 7. Analysis (18) | Edge verification, statement & alibi checks, per-node notes, analyst review with case-type checklist, hypotheses, missing information. |
# | Add evidence later (24-25) | Only new evidence is processed; everything else is reconstructed from the database. |
#
# **One investigator can run many investigations — each one is a separate MongoDB database** and a separate Drive folder.
#
# > ⚠️ Real case data: Gemini API free-tier inputs may be used by Google to improve products — use a **paid** Google AI Studio key for real evidence. Face/voice matches and AI-derived links are *leads*, not proof; every link records its source, confidence and whether an investigator confirmed it.
#
# Runtime: **GPU** recommended (Runtime → Change runtime type → T4 GPU).
#
# Run the cells **one by one** — cells 9-11 and 13 are forms you fill in before moving on. Only the API keys in cell 2 are typed into code.
# %%
# @title 1. Install dependencies (~2-3 min)
!pip -q install ultralytics faster-whisper google-genai pymongo phonenumbers networkx pyvis pypdf openpyxl speechbrain plotly rapidfuzz
!pip -q install --no-deps facenet-pytorch

# %%
# @title 2. Configuration — fill in the placeholders
import os, io, re, json, time, uuid, shutil, hashlib, subprocess, html, datetime as dt
from pathlib import Path
from collections import Counter, defaultdict
from itertools import combinations

import numpy as np
import pandas as pd
from PIL import Image

# ---- Keys (placeholders — replace, or store in Colab Secrets with the same names) ----
GEMINI_API_KEY = "YOUR_GEMINI_API_KEY"          # Google AI Studio → Get API key
MONGO_URI      = "YOUR_MONGODB_URI"             # e.g. mongodb+srv://user:pass@cluster0.xxxx.mongodb.net/
# If MONGO_URI is left as a placeholder, a local MongoDB is started inside Colab (bound to 127.0.0.1)
# and each investigation is exported to Google Drive so it survives the session.

# Investigator, investigation and case details are entered in the on-screen form (cell 9), not here.

# ---- Models ----
GEMINI_MODEL        = "gemini-2.5-flash"        # perception-heavy calls (images, video, extraction)
GEMINI_REASON_MODEL = "gemini-2.5-pro"          # notes, patterns, gap analysis
LANGUAGE            = None                      # None = auto-detect per file (Hindi, English, ...); or "en", "hi"
WHISPER_MODEL       = "large-v3"                # multilingual; auto-falls back to "small" on CPU
YOLO_MODEL          = "yolo11n.pt"
DEFAULT_PHONE_REGION = "IN"
CASE_TIMEZONE       = "Asia/Kolkata"            # all timestamps are shown in this local time

# ---- Tuning ----
FACE_MATCH_THRESHOLD   = 0.60   # cosine similarity, FaceNet (VGGFace2)
FACE_MIN_PROB          = 0.92
MAX_FACE_CROPS_PER_PERSON_PER_EVIDENCE = 3
VOICE_MATCH_THRESHOLD  = 0.55   # cosine similarity, ECAPA voice-prints
MIN_UTTERANCE_SEC      = 1.5
VOICE_LINK_MIN_VOTES   = 2      # utterances where exactly one face was on screen
VIDEO_FRAME_EVERY_SEC  = 2.0
NAME_FUZZY_THRESHOLD   = 88     # 0-100, possible-duplicate names (investigator confirms)
# Pattern-detector defaults (per-case amount threshold is set in the case form)
LAYERING_WINDOW_HOURS  = 48     # money received and forwarded within this window = a "hop"
MULE_MIN_SOURCES       = 5
FANOUT_MIN_RECIPIENTS  = 5
BURNER_MAX_DAYS        = 14
SIM_SWITCH_MAX_GAP_DAYS = 3
TIMELINE_GAP_HOURS     = 3      # unaccounted gap for a suspect around the incident window

try:
    from google.colab import drive, userdata
    IN_COLAB = True
except ImportError:
    IN_COLAB = False

def _secret(name, current):
    if IN_COLAB:
        try:
            v = userdata.get(name)
            if v:
                return v
        except Exception:
            pass
    return os.environ.get(name, current)

GEMINI_API_KEY = _secret("GEMINI_API_KEY", GEMINI_API_KEY)
MONGO_URI = _secret("MONGO_URI", MONGO_URI)

if IN_COLAB:
    drive.mount("/content/drive")
    ROOT = Path("/content/drive/MyDrive/evidence_investigations")
else:
    ROOT = Path("./evidence_investigations")

def slug(s, n=24):
    return re.sub(r"[^a-z0-9_]+", "_", str(s).lower()).strip("_")[:n]

ROOT.mkdir(parents=True, exist_ok=True)

# Set when an investigation is opened from the form in cell 9
INVESTIGATOR_ID = CASE_ID = DB = DB_NAME = None
CASE_DIR = INBOX_DIR = EVIDENCE_DIR = FACES_DIR = VOICES_DIR = OUT_DIR = None

if IN_COLAB:
    from google.colab import output as _colab_output
    _colab_output.enable_custom_widget_manager()

import torch
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
print("Device:", DEVICE, "| Investigations folder:", ROOT)

# %%
# @title 3. MongoDB — one database per investigation
from pymongo import MongoClient, ReturnDocument, ASCENDING
from bson import json_util
from IPython.display import display

LOCAL_MONGO = (not MONGO_URI) or MONGO_URI.startswith("YOUR_")

def start_local_mongo():
    bin_dir = Path("/content/mongodb/bin")
    if not (bin_dir / "mongod").exists():
        url = "https://fastdl.mongodb.org/linux/mongodb-linux-x86_64-ubuntu2204-7.0.14.tgz"
        subprocess.run(f"wget -q {url} -O /tmp/mongo.tgz && mkdir -p /content/mongodb && "
                       "tar -xzf /tmp/mongo.tgz -C /content/mongodb --strip-components=1", shell=True, check=True)
    Path("/content/mongo_data").mkdir(exist_ok=True)
    subprocess.Popen([str(bin_dir / "mongod"), "--dbpath", "/content/mongo_data", "--bind_ip", "127.0.0.1",
                      "--port", "27017", "--fork", "--logpath", "/content/mongod.log"])
    time.sleep(4)
    return "mongodb://127.0.0.1:27017/"

if LOCAL_MONGO:
    print("No MONGO_URI set → starting local MongoDB inside Colab (127.0.0.1 only).")
    MONGO_URI_EFFECTIVE = start_local_mongo()
else:
    MONGO_URI_EFFECTIVE = MONGO_URI

mongo = MongoClient(MONGO_URI_EFFECTIVE, serverSelectionTimeoutMS=15000)
mongo.admin.command("ping")

REGISTRY = mongo["evidence_registry"]["investigations"]

COLLECTIONS = ["case", "counters", "evidence", "persons", "phones", "identifiers", "faces", "sightings", "voices",
               "utterances", "calls", "messages", "transactions", "accounts", "documents", "assertions",
               "node_alias", "merge_candidates", "nodes", "edges", "patterns", "gaps", "timeline"]

def export_case(path=None):
    """Snapshot every collection of this investigation to Drive (needed for local Mongo)."""
    path = Path(path or OUT_DIR / "db_snapshot.json")
    snap = {c: list(DB[c].find()) for c in COLLECTIONS}
    path.write_text(json_util.dumps(snap))
    return path

def import_case(path=None):
    path = Path(path or OUT_DIR / "db_snapshot.json")
    if not path.exists():
        return False
    snap = json_util.loads(path.read_text())
    for c, docs in snap.items():
        DB[c].delete_many({})
        if docs:
            DB[c].insert_many(docs)
    return True

def db_name_for(investigator, case_id):
    return f"inv_{slug(investigator, 18)}_{slug(case_id, 24)}"

def new_case_id(title):
    return f"{dt.date.today():%Y%m%d}_{slug(title, 12)}_{uuid.uuid4().hex[:4]}"

def require_case():
    if DB is None:
        raise RuntimeError("No investigation open — use the form in cell 9 to open or create one.")

def open_investigation(investigator, case_id, title=None):
    """Switch every later step to this investigation (own MongoDB database + own Drive folder)."""
    global INVESTIGATOR_ID, CASE_ID, DB, DB_NAME, CASE_DIR, INBOX_DIR, EVIDENCE_DIR, FACES_DIR, VOICES_DIR, OUT_DIR
    INVESTIGATOR_ID, CASE_ID = investigator, case_id
    CASE_DIR = ROOT / slug(investigator) / slug(case_id, 40)
    INBOX_DIR, EVIDENCE_DIR = CASE_DIR / "inbox", CASE_DIR / "evidence"
    FACES_DIR, VOICES_DIR, OUT_DIR = CASE_DIR / "faces", CASE_DIR / "voices", CASE_DIR / "outputs"
    for d in (INBOX_DIR, EVIDENCE_DIR, FACES_DIR, VOICES_DIR, OUT_DIR, CASE_DIR / "known_photos"):
        d.mkdir(parents=True, exist_ok=True)
    DB_NAME = db_name_for(investigator, case_id)
    DB = mongo[DB_NAME]
    if LOCAL_MONGO and DB.evidence.estimated_document_count() == 0 and import_case():
        print("Restored investigation from Drive snapshot.")
    DB.evidence.create_index("sha256", unique=True)
    DB.persons.create_index("aliases_norm")
    DB.faces.create_index([("person_id", ASCENDING), ("evidence_id", ASCENDING)])
    DB.sightings.create_index("evidence_id")
    DB.utterances.create_index("evidence_id")
    DB.assertions.create_index("evidence_id")
    DB.calls.create_index([("a", ASCENDING), ("b", ASCENDING)])
    DB.messages.create_index("evidence_id")
    DB.transactions.create_index([("src", ASCENDING), ("dst", ASCENDING)])
    DB.identifiers.create_index("person_id")
    DB.timeline.create_index("t")
    meta = {"investigator": investigator, "case_id": case_id, "db": DB_NAME}
    prev = json.loads((CASE_DIR / "case.json").read_text()) if (CASE_DIR / "case.json").exists() else {}
    meta["title"] = title or prev.get("title") or case_id
    meta["created_at"] = prev.get("created_at") or now()
    (CASE_DIR / "case.json").write_text(json.dumps(meta, indent=1))      # lets the case be found again on Drive
    REGISTRY.update_one({"_id": DB_NAME}, {"$set": meta}, upsert=True)
    print(f"📂 Investigation open: {meta['title']}  (case {case_id}, database {DB_NAME})")
    print("   Evidence inbox:", INBOX_DIR)

def list_investigations(investigator):
    """Cases of one investigator — from the registry and from Drive folders (survives local-Mongo restarts)."""
    found = {r["case_id"]: r for r in REGISTRY.find({"investigator": investigator})}
    for f in (ROOT / slug(investigator)).glob("*/case.json"):
        m = json.loads(f.read_text())
        if m.get("investigator") == investigator:
            found.setdefault(m["case_id"], m)
    return sorted(found.values(), key=lambda r: str(r.get("created_at")), reverse=True)

def now():
    return dt.datetime.utcnow().isoformat(timespec="seconds")

def next_id(prefix):
    c = DB.counters.find_one_and_update({"_id": prefix}, {"$inc": {"n": 1}}, upsert=True,
                                        return_document=ReturnDocument.AFTER)
    return f"{prefix}{c['n']}"

def save_case():
    if LOCAL_MONGO and DB is not None:
        export_case()

print("MongoDB connected.")

# %%
# @title 4. Gemini client + shared helpers
from google import genai
from google.genai import types

assert not GEMINI_API_KEY.startswith("YOUR_"), "Set GEMINI_API_KEY (placeholder in cell 2 or Colab Secrets)."
gclient = genai.Client(api_key=GEMINI_API_KEY)

def _parse_json(text):
    try:
        return json.loads(text)
    except Exception:
        m = re.search(r"\{.*\}", text or "", re.S)
        return json.loads(m.group(0)) if m else {}

def gemini(parts, model=GEMINI_MODEL, as_json=True, temperature=0.1, retries=5):
    cfg = types.GenerateContentConfig(temperature=temperature,
                                      response_mime_type="application/json" if as_json else "text/plain")
    for i in range(retries):
        try:
            r = gclient.models.generate_content(model=model, contents=parts, config=cfg)
            return _parse_json(r.text) if as_json else (r.text or "")
        except Exception as e:
            wait = 5 * 2 ** i
            print(f"  Gemini error ({type(e).__name__}: {str(e)[:120]}) — retry in {wait}s")
            time.sleep(wait)
    return {} if as_json else ""

def jpeg_bytes(img, max_side=2048):
    img = img.copy()
    img.thumbnail((max_side, max_side))
    buf = io.BytesIO()
    img.convert("RGB").save(buf, "JPEG", quality=90)
    return buf.getvalue()

def mmss(sec):
    sec = int(sec or 0)
    return f"{sec // 60:02d}:{sec % 60:02d}"

def to_iso(t):
    if not t:
        return None
    ts = pd.to_datetime(str(t), errors="coerce", dayfirst=True)
    return None if pd.isna(ts) else ts.isoformat()

def norm_name(n):
    return re.sub(r"\s+", " ", str(n)).strip().lower() if n and str(n).strip() else None

def chunks(text, size=12000, overlap=500):
    text = text or ""
    return [text[i:i + size] for i in range(0, max(len(text), 1), size - overlap)]

# %%
# @title 5. Ontology (entity + relation types) and case-type profiles
ENTITY_TYPES = {
    "person": "an individual", "organization": "company, firm, shell entity, NGO, gang, department",
    "phone": "phone number", "email": "email address", "handle": "social-media / messaging handle or username",
    "account": "bank account, UPI id, wallet, card or crypto address", "vehicle": "vehicle (plate number when visible)",
    "location": "address, place, landmark, GPS point", "device": "phone handset (IMEI), laptop, SIM, router",
    "ip": "IP address", "domain": "website / domain / URL", "document": "invoice, contract, agreement, ID, report",
    "object": "physical item of interest", "weapon": "weapon", "drug": "narcotic substance / consignment",
    "group": "chat group / channel",
}

RELATION_GROUPS = {
    "communication": ["CALLED", "MESSAGED", "EMAILED", "MET", "CONTACTED_ONLINE", "MENTIONED"],
    "financial": ["TRANSFERRED_TO", "PAID", "RECEIVED_FROM", "HOLDS_ACCOUNT", "SIGNATORY_OF", "LOANED_TO",
                  "INVESTED_IN", "INVOICED", "OWES", "WITHDREW_CASH"],
    "corporate": ["DIRECTOR_OF", "SHAREHOLDER_OF", "EMPLOYEE_OF", "PROMOTER_OF", "AUDITOR_OF", "CONTRACTED_WITH",
                  "SUBSIDIARY_OF", "REGISTERED_AT", "SHARES_ADDRESS_WITH"],
    "physical": ["PRESENT_AT", "SEEN_WITH", "TRAVELLED_TO", "LIVES_AT", "WORKS_AT", "VISITED", "FLED_TO"],
    "ownership": ["OWNS", "DRIVES", "POSSESSES", "RENTED", "USES_PHONE", "USES_DEVICE", "USES_EMAIL", "USES_HANDLE"],
    "digital": ["LOGGED_IN_FROM", "ACCESSED", "HOSTED_ON", "REGISTERED_DOMAIN", "SENT_PHISHING_TO", "HACKED",
                "SHARES_DEVICE_WITH"],
    "social": ["FAMILY_OF", "SPOUSE_OF", "FRIEND_OF", "ASSOCIATE_OF", "KNOWS", "RIVAL_OF", "MEMBER_OF"],
    "criminal": ["INSTRUCTED", "THREATENED", "ASSAULTED", "SUPPLIED", "BOUGHT_FROM", "RECRUITED", "DECEIVED",
                 "BRIBED", "KIDNAPPED", "TRAFFICKED", "HARBOURED", "ACCOMPLICE_OF", "VICTIM_OF"],
    "event": ["PARTICIPATED_IN", "OCCURRED_AT"],
    "other": ["OTHER"],
}
UNDIRECTED = {"SEEN_WITH", "MET", "FAMILY_OF", "SPOUSE_OF", "FRIEND_OF", "ASSOCIATE_OF", "KNOWS", "RIVAL_OF",
              "SHARES_ADDRESS_WITH", "SHARES_DEVICE_WITH", "ACCOMPLICE_OF", "CONTRACTED_WITH", "CALLED"}

FACT_CATEGORIES = ["activity", "movement", "appearance", "statement", "claim", "alibi", "financial", "threat",
                   "admission", "document_anomaly", "digital", "other"]

CASE_PROFILES = {
    "general": {"label": "General / mixed", "hints": [], "checklist": [
        "Who did what, where, when — and what evidence shows it?", "Who is connected to whom and how strongly?"]},
    "violent_crime": {"label": "Violent crime (murder, assault, robbery)", "hints": [
        "presence at the scene and its time window", "weapons, injuries, blood, clothing", "vehicles used to arrive/flee",
        "motive (disputes, debts, threats)", "alibis and who can confirm them"], "checklist": [
        "Who was at or near the scene during the incident window?", "Any threats or disputes before the incident?",
        "How did suspects arrive and leave (vehicles, routes)?", "Do alibis hold against calls, CCTV, location data?",
        "Communication between suspects right before/after the incident?"]},
    "fraud_scam": {"label": "Fraud / scam (cheating, online fraud, investment / job / loan scams)", "hints": [
        "victim payments (amount, date, account / UPI receiving it)", "mule accounts and onward transfers",
        "scripts, promises, fake documents, websites, apps", "phone numbers / handles used to contact victims",
        "who controls the receiving accounts"], "checklist": [
        "Where did each victim payment go, and where did it move next?", "Which accounts behave like mules?",
        "Who controls the numbers, handles, websites used on victims?", "How many victims, total loss, time span?",
        "Who benefits finally (cash-out points)?"]},
    "corporate_financial": {"label": "Corporate / financial crime (embezzlement, shell companies, tax, money laundering)",
        "hints": ["directors, shareholders, signatories, auditors", "registered addresses and shared contact details",
                  "related-party transactions, round-tripping", "invoices without delivery, backdated documents",
                  "loans, advances, write-offs"], "checklist": [
        "Which companies share directors, addresses, phones, emails?", "Do funds move in circles or through layers?",
        "Are there related-party transactions not disclosed?", "Which documents look fabricated or backdated?",
        "Who are the ultimate beneficiaries?"]},
    "cyber_crime": {"label": "Cyber crime (hacking, phishing, sextortion, data theft)", "hints": [
        "IP addresses, devices, domains, hosting", "handles, emails, phishing messages", "login times and locations",
        "crypto wallets, payment trails", "malware, tools, leaked data"], "checklist": [
        "Which devices / IPs / handles link to which person?", "Timeline of the intrusion or extortion",
        "Shared infrastructure across incidents?", "Where did ransom / payments go?"]},
    "narcotics": {"label": "Narcotics", "hints": [
        "consignments, quantities, prices, code words", "suppliers, carriers, buyers", "stash locations, routes, vehicles",
        "cash collection points, payments"], "checklist": [
        "Supply chain: source → carriers → distributors → buyers", "Code words and what they mean",
        "Stash houses, routes, vehicles", "Money flow back up the chain"]},
    "trafficking": {"label": "Human trafficking / kidnapping", "hints": [
        "victims, recruiters, transporters, harbourers", "travel, transport, routes, hotels",
        "documents (IDs, passports, fake job offers)", "payments for victims, ransom"], "checklist": [
        "Recruitment → transport → harbouring chain", "Where victims were held and when",
        "Who paid and who received", "Other victims linked to the same people?"]},
    "missing_person": {"label": "Missing person", "hints": [
        "last seen time, place, with whom", "phone activity before going missing", "travel, vehicles, transactions",
        "relationships, disputes, threats"], "checklist": [
        "Last confirmed sighting / call / transaction", "Who was in contact in the last 72 hours?",
        "Any movement after the last sighting?", "Unaccounted periods for persons of interest"]},
}

def save_case_context(ctx):
    DB.case.update_one({"_id": "context"}, {"$set": {**ctx, "updated_at": now()}}, upsert=True)

def case_ctx():
    return DB.case.find_one({"_id": "context"}) or {}

def case_profile():
    c = case_ctx()
    prof = dict(CASE_PROFILES.get(c.get("case_type") or "general", CASE_PROFILES["general"]))
    extra = c.get("ontology_extra") or {}
    ents = dict(ENTITY_TYPES, **{e["name"]: e.get("description", "") for e in extra.get("entity_types", [])})
    rels = {g: list(v) for g, v in RELATION_GROUPS.items()}
    for r in extra.get("relation_types", []):
        rels.setdefault(r.get("group") or "other", [])
        if r["name"] not in rels[r.get("group") or "other"]:
            rels[r.get("group") or "other"].append(r["name"])
    prof.update(entity_types=ents, relation_groups=rels, watch_for=extra.get("watch_for", []))
    return prof

def relation_group(rtype):
    for g, types_ in case_profile()["relation_groups"].items():
        if rtype in types_:
            return g
    return "other"

def all_relation_types():
    return [t for v in case_profile()["relation_groups"].values() for t in v]

def suggest_ontology():
    """Gemini proposes extra entity / relation types + things to watch for, from the case brief. Investigator approves."""
    c = case_ctx()
    res = gemini([f"Case type: {c.get('case_type')}\nCase: {c.get('title')}\n{c.get('summary')}\nOffence: {c.get('offence')}\n\n"
                  f"Existing entity types: {list(ENTITY_TYPES)}\nExisting relation types: {RELATION_GROUPS}\n\n"
                  "Propose ONLY additional, case-specific types that are missing (max 8 each) and specific things analysts "
                  "should watch for in the evidence. Return JSON {\"entity_types\": [{\"name\", \"description\"}], "
                  "\"relation_types\": [{\"name\": \"UPPER_SNAKE\", \"group\": one of "
                  f"{list(RELATION_GROUPS)}, \"description\"}}], \"watch_for\": [str]}}"], model=GEMINI_REASON_MODEL)
    return res or {"entity_types": [], "relation_types": [], "watch_for": []}

def incident_window():
    c = case_ctx()
    s, e = to_ts(c.get("incident_start")), to_ts(c.get("incident_end"))
    if s is not None and e is None:
        e = s + pd.Timedelta(hours=2)
    return s, e

def to_ts(t):
    """Any time string → naive pandas Timestamp (UTC-less) or None."""
    if t is None or (isinstance(t, float) and np.isnan(t)):
        return None
    ts = pd.to_datetime(str(t), errors="coerce", dayfirst=not re.match(r"^\d{4}-", str(t)))
    if pd.isna(ts):
        return None
    return ts.tz_convert(CASE_TIMEZONE).tz_localize(None) if ts.tzinfo else ts   # all times = case-local wall clock

def to_iso(t):          # (overrides the simple version in cell 4)
    ts = to_ts(t)
    return ts.isoformat() if ts is not None else None

def case_brief():
    c = case_ctx()
    roster = [f"- {p['_id']}: {p.get('name') or 'UNIDENTIFIED'} | role={p.get('role')} | phones={p.get('phones', [])}"
              for p in DB.persons.find({"merged_into": None}, {"name": 1, "role": 1, "phones": 1}).limit(80)]
    orgs = [f"- {n['_id']}: {n['label']}" for n in DB.nodes.find({"type": {"$in": ["organization", "account"]}}).sort("degree", -1).limit(30)]
    prof = case_profile()
    return (f"CASE TYPE: {prof['label']}\nCASE: {c.get('title', '')}\nSUMMARY: {c.get('summary', '')}\n"
            f"OFFENCE: {c.get('offence', '')}\nTIMEFRAME: {c.get('timeframe', '')}\n"
            f"INCIDENT WINDOW: {c.get('incident_start') or '?'} → {c.get('incident_end') or '?'} at {c.get('incident_location') or '?'}\n"
            f"KEY LOCATIONS: {c.get('key_locations', [])}\nOBJECTIVES: {c.get('objectives', [])}\n"
            f"FOCUS FOR THIS CASE TYPE: {prof['hints'] + prof['watch_for']}\n"
            "KNOWN PEOPLE:\n" + "\n".join(roster) + ("\nKEY ORGANISATIONS / ACCOUNTS:\n" + "\n".join(orgs) if orgs else ""))
# %%
# @title 6. Identity store: persons, phones, aliases, merging
import phonenumbers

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
        DB.persons.update_many({"_id": {"$in": pids}}, {"$set": {"dirty": True}})

def person(pid):
    p = DB.persons.find_one({"_id": pid})
    while p and p.get("merged_into"):
        p = DB.persons.find_one({"_id": p["merged_into"]})
    return p

def display_name(pid):
    p = person(pid)
    if not p:
        return str(pid)
    return p.get("name") or f"Unidentified {p['_id']}"

def add_alias(pid, alias):
    if alias and str(alias).strip():
        DB.persons.update_one({"_id": pid}, {"$addToSet": {"aliases": str(alias).strip(),
                                                           "aliases_norm": norm_name(alias)}})

def find_person(name=None, phone=None):
    if phone:
        ph = DB.phones.find_one({"_id": phone})
        if ph and ph.get("person_id"):
            return person(ph["person_id"])["_id"]
    n = norm_name(name)
    if n:
        p = DB.persons.find_one({"aliases_norm": n, "merged_into": None})
        if p:
            return p["_id"]
    return None

def create_person(name=None, role="unknown", description=None, status=None, evidence_id=None):
    pid = next_id("P")
    DB.persons.insert_one({"_id": pid, "name": name, "aliases": [], "aliases_norm": [], "phones": [],
                           "role": role or "unknown", "is_suspect": role == "suspect",
                           "status": status or ("identified" if name else "unidentified"),
                           "identified_by": None, "description": [description] if description else [],
                           "evidence": [evidence_id] if evidence_id else [], "merged_into": None,
                           "dirty": True, "created_at": now()})
    if name:
        add_alias(pid, name)
    return pid

def link_phone(number, evidence_id=None, pid=None, force=False):
    if not number:
        return
    DB.phones.update_one({"_id": number}, {"$setOnInsert": {"person_id": None, "first_seen": now()},
                                           **({"$addToSet": {"evidence": evidence_id}} if evidence_id else {})},
                         upsert=True)
    if pid:
        cur = DB.phones.find_one({"_id": number})["person_id"]
        if cur and cur != pid and not force:
            print(f"  ⚠ {number} already linked to {display_name(cur)}; not re-assigning to {display_name(pid)}")
            return
        if cur and cur != pid:
            DB.persons.update_one({"_id": cur}, {"$pull": {"phones": number}})
            touch(cur)
        DB.phones.update_one({"_id": number}, {"$set": {"person_id": pid}})
        DB.persons.update_one({"_id": pid}, {"$addToSet": {"phones": number}})
        touch(pid)

def get_or_create_person(name=None, phone=None, role=None, description=None, evidence_id=None):
    name = name.strip() if name and str(name).strip() else None
    pid = find_person(name, phone)
    if pid is None:
        pid = create_person(name, role, description, evidence_id=evidence_id)
    else:
        p = DB.persons.find_one({"_id": pid})
        upd = {}
        if name and not p.get("name"):
            upd.update(name=name, status="identified")
        if role and role != "unknown" and p.get("role") in (None, "unknown"):
            upd.update(role=role, is_suspect=role == "suspect")
        if upd:
            DB.persons.update_one({"_id": pid}, {"$set": upd})
        if description:
            DB.persons.update_one({"_id": pid}, {"$addToSet": {"description": description}})
        if evidence_id:
            DB.persons.update_one({"_id": pid}, {"$addToSet": {"evidence": evidence_id}})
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
    k, d = DB.persons.find_one({"_id": keep}), DB.persons.find_one({"_id": drop})
    for coll, field in [("faces", "person_id"), ("sightings", "person_id"), ("voices", "person_id"),
                        ("phones", "person_id"), ("identifiers", "person_id"), ("assertions", "src"),
                        ("assertions", "dst"), ("assertions", "about"), ("assertions", "claimed_by"),
                        ("messages", "sender"), ("accounts", "holder")]:
        DB[coll].update_many({field: drop}, {"$set": {field: keep}})
    for coll, field in [("assertions", "participants"), ("messages", "recipients")]:
        DB[coll].update_many({field: drop}, {"$set": {f"{field}.$": keep}})
    DB.voices.update_many({"votes.person_id": drop}, {"$set": {"votes.$[v].person_id": keep}},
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
    DB.persons.update_one({"_id": keep}, upd)
    DB.persons.update_one({"_id": drop}, {"$set": {"merged_into": keep, "status": "merged"}})
    DB.nodes.delete_one({"_id": drop})
    print(f"  merged {drop} → {keep} ({display_name(keep)})")
    return keep

def auto_merge_by_name():
    groups = defaultdict(list)
    for p in DB.persons.find({"merged_into": None, "name": {"$ne": None}}):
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
    a = DB.node_alias.find_one({"_id": nid})           # investigator / Gemini confirmed duplicates
    return a["to"] if a else nid

def canon_node(nid):
    if nid and str(nid).startswith("P"):
        p = person(nid)
        return p["_id"] if p else nid
    seen = set()
    while nid and nid not in seen:
        seen.add(nid)
        a = DB.node_alias.find_one({"_id": nid})
        if not a:
            break
        nid = a["to"]
    return nid

def link_identifier(itype, value, evidence_id=None, pid=None, source="regex"):
    """email / handle / device / ip / domain / account identifiers, optionally tied to a person."""
    if itype == "phone":
        return link_phone(normalize_phone(value), evidence_id, pid)
    nid = node_id(itype, value)
    if nid.endswith(":"):
        return None
    DB.identifiers.update_one({"_id": nid}, {"$setOnInsert": {"type": itype, "value": str(value).strip(), "person_id": None},
                                             "$addToSet": {"evidence": evidence_id, "sources": source}}, upsert=True)
    if pid:
        DB.identifiers.update_one({"_id": nid, "person_id": None}, {"$set": {"person_id": pid}})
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
        DB.assertions.insert_one({"evidence_id": eid, "kind": "identifier", "node": nid, "type": itype, "value": val,
                                  "by": by_person, "time": time_, "source": "regex"})
    return nids

def merge_nodes(keep, drop):
    """Non-person duplicates (organisations, locations, accounts...) — alias drop → keep."""
    if keep != drop:
        DB.node_alias.update_one({"_id": drop}, {"$set": {"to": keep, "at": now()}}, upsert=True)

# ---------- possible duplicates (fuzzy names) — Gemini opinion + investigator decision ----------
try:
    from rapidfuzz import fuzz
    _ratio = lambda a, b: fuzz.token_sort_ratio(a, b)
except ImportError:
    from difflib import SequenceMatcher
    _ratio = lambda a, b: 100 * SequenceMatcher(None, " ".join(sorted(a.split())), " ".join(sorted(b.split()))).ratio()

def find_duplicate_candidates():
    cands = []
    ppl = [(p["_id"], norm_name(p["name"])) for p in DB.persons.find({"merged_into": None, "name": {"$ne": None}})]
    for (a, na), (b, nb) in combinations(ppl, 2):
        sc = _ratio(na, nb)
        if sc >= NAME_FUZZY_THRESHOLD or (len(na) > 3 and (f" {na} " in f" {nb} " or f" {nb} " in f" {na} ")):
            cands.append(("person", a, b, sc))
    for t in ("organization", "location"):
        ns = [(n["_id"], n["_id"].split(":", 1)[1]) for n in DB.nodes.find({"type": t})]
        for (a, na), (b, nb) in combinations(ns, 2):
            sc = _ratio(na, nb)
            if sc >= NAME_FUZZY_THRESHOLD:
                cands.append((t, a, b, sc))
    new = 0
    for kind, a, b, sc in cands:
        key = "|".join(sorted([a, b]))
        if not DB.merge_candidates.find_one({"_id": key}):
            DB.merge_candidates.insert_one({"_id": key, "kind": kind, "a": a, "b": b, "score": round(sc, 1),
                                            "status": "pending", "created_at": now()})
            new += 1
    if new:
        adjudicate_duplicates()
    return new

def _brief_of(x):
    if x.startswith("P"):
        p = person(x) or {}
        return {"id": x, "name": p.get("name"), "aliases": p.get("aliases"), "phones": p.get("phones"), "role": p.get("role"),
                "description": (p.get("description") or [])[:3], "evidence": (p.get("evidence") or [])[:8]}
    n = DB.nodes.find_one({"_id": x}) or {}
    return {"id": x, "label": n.get("label"), "attrs": {k: v for k, v in (n.get("attrs") or {}).items() if k != "face"},
            "evidence": (n.get("evidence") or [])[:8]}

def adjudicate_duplicates():
    pend = list(DB.merge_candidates.find({"status": "pending", "gemini_verdict": None}))
    for i in range(0, len(pend), 25):
        part = [{"key": c["_id"], "a": _brief_of(c["a"]), "b": _brief_of(c["b"])} for c in pend[i:i + 25]]
        res = gemini([f"{case_brief()}\n\nFor each pair decide whether A and B are the same real-world entity. Similar names "
                      "alone are NOT enough — consider phones, roles, context. Return JSON {\"results\": [{\"key\", "
                      "\"verdict\": \"same|different|unsure\", \"reason\"}]}\n" + json.dumps(part, default=str)], model=GEMINI_REASON_MODEL)
        for r in res.get("results", []):
            DB.merge_candidates.update_one({"_id": r.get("key")}, {"$set": {"gemini_verdict": r.get("verdict"),
                                                                            "gemini_reason": r.get("reason")}})

def decide_duplicate(key, same):
    c = DB.merge_candidates.find_one({"_id": key})
    if not c:
        return
    if same:
        if c["kind"] == "person":
            a, b = sorted([c["a"], c["b"]], key=lambda s: int(s[1:]))
            merge_persons(a, b)
        else:
            merge_nodes(c["a"], c["b"])
    DB.merge_candidates.update_one({"_id": key}, {"$set": {"status": "merged" if same else "different",
                                                           "decided_by": "investigator", "decided_at": now()}})


# %%
# @title 7. Perception models: YOLO objects, faces (FaceNet), speech (Whisper), voices (ECAPA)
_MODELS = {}

def yolo():
    if "yolo" not in _MODELS:
        from ultralytics import YOLO
        _MODELS["yolo"] = YOLO(YOLO_MODEL)
    return _MODELS["yolo"]

def detect_objects(img):
    r = yolo()(img, verbose=False, conf=0.4)[0]
    return Counter(r.names[int(c)] for c in r.boxes.cls.tolist())

def face_models():
    if "mtcnn" not in _MODELS:
        from facenet_pytorch import MTCNN, InceptionResnetV1
        _MODELS["mtcnn"] = MTCNN(keep_all=True, device=DEVICE, min_face_size=40)
        _MODELS["facenet"] = InceptionResnetV1(pretrained="vggface2").eval().to(DEVICE)
    return _MODELS["mtcnn"], _MODELS["facenet"]

def detect_faces(img):
    mtcnn, net = face_models()
    boxes, probs = mtcnn.detect(img)
    if boxes is None:
        return []
    keep = [i for i, p in enumerate(probs) if p is not None and p >= FACE_MIN_PROB]
    if not keep:
        return []
    boxes, probs = boxes[keep], probs[keep]
    crops = mtcnn.extract(img, boxes, None)
    if crops.dim() == 3:
        crops = crops.unsqueeze(0)
    with torch.no_grad():
        embs = net(crops.to(DEVICE)).cpu().numpy()
    embs = embs / np.linalg.norm(embs, axis=1, keepdims=True)
    return list(zip(boxes, probs, embs))

def match_face(emb):
    best = {}
    for f in DB.faces.find({"person_id": {"$ne": None}}, {"person_id": 1, "embedding": 1}):
        s = float(np.dot(np.asarray(f["embedding"], dtype=np.float32), emb))
        best[f["person_id"]] = max(best.get(f["person_id"], -1.0), s)
    if not best:
        return None, 0.0
    pid, s = max(best.items(), key=lambda kv: kv[1])
    return (pid, s) if s >= FACE_MATCH_THRESHOLD else (None, s)

def save_face(eid, pid, img, box, prob, emb, t=None, sim=None, enrolled=False):
    w, h = img.size
    x1, y1, x2, y2 = [float(v) for v in box]
    m = 0.25 * (x2 - x1)
    crop = img.crop((max(0, x1 - m), max(0, y1 - m), min(w, x2 + m), min(h, y2 + m)))
    fid = next_id("F")
    path = FACES_DIR / f"{fid}_{pid}.jpg"
    crop.convert("RGB").save(path, quality=90)
    DB.faces.insert_one({"_id": fid, "person_id": pid, "evidence_id": eid, "crop_path": str(path),
                         "embedding": emb.astype(float).tolist(), "box": [x1, y1, x2, y2], "prob": float(prob),
                         "match_similarity": sim, "frame_time": t, "enrolled": enrolled})

def handle_faces(eid, img, t=None):
    pids = []
    for box, prob, emb in detect_faces(img):
        pid, sim = match_face(emb)
        if pid is None:
            pid = create_person(description=f"Unidentified face first seen in {eid}" +
                                (f" at {mmss(t)}" if t is not None else ""), evidence_id=eid)
            store, sim = True, None
        else:
            store = DB.faces.count_documents({"evidence_id": eid, "person_id": pid}) < MAX_FACE_CROPS_PER_PERSON_PER_EVIDENCE
            DB.persons.update_one({"_id": pid}, {"$addToSet": {"evidence": eid}})
        if store:
            save_face(eid, pid, img, box, prob, emb, t, sim)
        if t is not None:
            DB.sightings.insert_one({"evidence_id": eid, "person_id": pid, "t": float(t)})
        touch(pid)
        pids.append(pid)
    return pids

def enroll_face(pid, photo_path):
    img = Image.open(photo_path).convert("RGB")
    faces = detect_faces(img)
    if not faces:
        print(f"  no face found in {photo_path}")
        return
    box, prob, emb = max(faces, key=lambda f: (f[0][2] - f[0][0]) * (f[0][3] - f[0][1]))
    save_face(None, pid, img, box, prob, emb, enrolled=True)

def whisper():
    if "whisper" not in _MODELS:
        from faster_whisper import WhisperModel
        size = WHISPER_MODEL if DEVICE == "cuda" else "small"
        _MODELS["whisper"] = WhisperModel(size, device=DEVICE, compute_type="float16" if DEVICE == "cuda" else "int8")
    return _MODELS["whisper"]

def spk_model():
    if "spk" not in _MODELS:
        from speechbrain.inference.speaker import EncoderClassifier
        _MODELS["spk"] = EncoderClassifier.from_hparams(source="speechbrain/spkrec-ecapa-voxceleb",
                                                        savedir="/content/models/ecapa" if IN_COLAB else "models/ecapa",
                                                        run_opts={"device": DEVICE})
    return _MODELS["spk"]

def voice_embed(wave16k):
    with torch.no_grad():
        e = spk_model().encode_batch(torch.tensor(wave16k, dtype=torch.float32).unsqueeze(0)).squeeze().cpu().numpy()
    return e / np.linalg.norm(e)

def match_or_create_voice(emb, eid, clip):
    best, best_s = None, -1.0
    for v in DB.voices.find({}, {"centroid": 1, "n": 1}):
        s = float(np.dot(np.asarray(v["centroid"], dtype=np.float32), emb))
        if s > best_s:
            best, best_s = v, s
    if best is not None and best_s >= VOICE_MATCH_THRESHOLD:
        c = np.asarray(best["centroid"], dtype=np.float32) * best["n"] + emb
        c = c / np.linalg.norm(c)
        DB.voices.update_one({"_id": best["_id"]}, {"$set": {"centroid": c.astype(float).tolist()},
                                                    "$inc": {"n": 1}, "$addToSet": {"evidence": eid}})
        return best["_id"]
    vid = next_id("V")
    from scipy.io import wavfile
    sample = VOICES_DIR / f"{vid}.wav"
    wavfile.write(sample, 16000, (np.clip(clip[:16000 * 8], -1, 1) * 32767).astype(np.int16))
    DB.voices.insert_one({"_id": vid, "centroid": emb.astype(float).tolist(), "n": 1, "evidence": [eid],
                          "sample_path": str(sample), "person_id": None, "link_source": None, "votes": []})
    return vid

def perceive_speech(eid, path, label):
    """Transcribe + assign every utterance to a voice-print. Works for audio files and video audio tracks."""
    from faster_whisper import decode_audio
    try:
        segs, info = whisper().transcribe(str(path), language=LANGUAGE, vad_filter=True, beam_size=5)
        segs = [{"start": float(s.start), "end": float(s.end), "text": s.text.strip()} for s in segs]
        wave = decode_audio(str(path), sampling_rate=16000)
    except Exception as e:
        print(f"  no usable audio in {eid}: {str(e)[:100]}")
        return []
    out = []
    for s in segs:
        vid = None
        if s["end"] - s["start"] >= MIN_UTTERANCE_SEC:
            clip = wave[int(s["start"] * 16000): int(s["end"] * 16000)]
            if len(clip) >= 16000 * MIN_UTTERANCE_SEC * 0.8:
                vid = match_or_create_voice(voice_embed(clip), eid, clip)
        DB.utterances.insert_one({"evidence_id": eid, "voice_id": vid, **s})
        out.append({**s, "voice_id": vid})
    if out:
        DB.documents.insert_one({"evidence_id": eid, "label": f"{label} (lang={info.language})",
                                 "text": "\n".join(f"[{mmss(s['start'])}] {s['text']}" for s in out)})
    DB.evidence.update_one({"_id": eid}, {"$set": {"language": info.language}})
    return out

def collect_voice_face_votes(eid, utts):
    """Utterance spoken while exactly ONE known face is on screen → vote voice ↔ person."""
    sights = list(DB.sightings.find({"evidence_id": eid}))
    for u in utts:
        if not u["voice_id"]:
            continue
        lo, hi = u["start"] - VIDEO_FRAME_EVERY_SEC, u["end"] + VIDEO_FRAME_EVERY_SEC
        visible = {s["person_id"] for s in sights if lo <= s["t"] <= hi}
        if len(visible) == 1:
            DB.voices.update_one({"_id": u["voice_id"]},
                                 {"$push": {"votes": {"person_id": visible.pop(), "evidence_id": eid, "t": u["start"]}}})

def resolve_voice_links():
    for v in DB.voices.find({"link_source": {"$ne": "investigator"}}):
        votes = Counter(person(x["person_id"])["_id"] for x in v.get("votes", []) if person(x["person_id"]))
        if not votes:
            continue
        pid, n = votes.most_common(1)[0]
        if n >= VOICE_LINK_MIN_VOTES and n / sum(votes.values()) >= 0.6 and v.get("person_id") != pid:
            DB.voices.update_one({"_id": v["_id"]}, {"$set": {"person_id": pid, "link_source": "auto_face_match",
                                                              "link_votes": n}})
            touch(pid)
            print(f"  voice {v['_id']} ↔ {display_name(pid)} ({n} votes from video)")

def speaker_label(vid):
    if not vid:
        return "Unknown speaker"
    v = DB.voices.find_one({"_id": vid})
    if v and v.get("person_id"):
        p = person(v["person_id"])
        return f"{p['_id']} {p.get('name') or 'Unidentified'}"
    return f"Voice {vid}"

def labeled_transcript(eid):
    return "\n".join(f"[{mmss(u['start'])}] {speaker_label(u['voice_id'])}: {u['text']}"
                     for u in DB.utterances.find({"evidence_id": eid}).sort("start", 1))


# ---------- media time anchoring (so video offsets become real clock times) ----------
def video_metadata_time(path):
    try:
        r = subprocess.run(["ffprobe", "-v", "quiet", "-print_format", "json", "-show_format", str(path)],
                           capture_output=True, text=True, timeout=60)
        tags = (json.loads(r.stdout or "{}").get("format") or {}).get("tags") or {}
        return to_iso(tags.get("com.apple.quicktime.creationdate") or tags.get("creation_time"))
    except Exception:
        return None

def image_exif(img):
    out = {}
    try:
        ex = img.getexif()
        t = ex.get_ifd(0x8769).get(36867) or ex.get(306)
        if t:
            out["taken_at"] = to_iso(re.sub(r"^(\d{4}):(\d{2}):(\d{2})", r"\1-\2-\3", str(t)))
        gps = ex.get_ifd(0x8825)
        if gps and 2 in gps and 4 in gps:
            dms = lambda v: float(v[0]) + float(v[1]) / 60 + float(v[2]) / 3600
            out["gps"] = [round(dms(gps[2]) * (-1 if gps.get(1) == "S" else 1), 6),
                          round(dms(gps[4]) * (-1 if gps.get(3) == "W" else 1), 6)]
        if ex.get(272):
            out["camera"] = f"{ex.get(271, '')} {ex.get(272)}".strip()
    except Exception:
        pass
    return out

def evidence_start(eid):
    """Absolute start time of a recording/photo: investigator-entered > file metadata > unknown."""
    e = DB.evidence.find_one({"_id": eid}) or {}
    return to_ts(e.get("start_time"))

def abs_time(eid, offset_sec):
    st = evidence_start(eid)
    return (st + pd.Timedelta(seconds=float(offset_sec))).isoformat() if st is not None and offset_sec is not None else None

def offset_to_sec(off):
    if not off:
        return None
    parts = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", str(off))][-3:]
    sec = 0.0
    for p_ in parts:
        sec = sec * 60 + p_
    return sec
# %%
# @title 8. Ingest + perception per evidence type (documents, tables, CDRs, bank statements, chats, emails, audio, images, video)
import cv2
from email import policy as _email_policy
from email.parser import BytesParser
from email.utils import getaddresses, parsedate_to_datetime

KIND_BY_EXT = {
    "text": {".txt", ".md", ".pdf", ".json", ".log", ".html", ".htm", ".docx"},
    "table": {".csv", ".xlsx", ".xls", ".tsv"},
    "email": {".eml"},
    "audio": {".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac", ".amr", ".opus"},
    "image": {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"},
    "video": {".mp4", ".mov", ".avi", ".mkv", ".webm", ".3gp"},
}
KIND_LABELS = {"auto": "Auto-detect", "text": "Document", "table": "Other table", "calllog": "Call log / CDR",
               "transactions": "Bank / UPI statement", "chat": "Chat export (WhatsApp)", "email": "Email",
               "audio": "Audio", "image": "Image", "video": "Video"}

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
WA_LINE = re.compile(r"^‎?\[?(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap]\.?\s?[Mm]\.?)?)\]?"
                     r"\s*(?:-|–)?\s*([^:]{1,80}?):\s(.*)$")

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
        raw = pd.read_csv(p, dtype=str, header=None, sep=None, engine="python", on_bad_lines="skip")
    else:
        raw = pd.read_excel(p, dtype=str, header=None)
    keys = [k for spec in (CALL_COLS, TXN_COLS) for v in spec.values() for k in v]
    best, best_hits = 0, -1
    for i in range(min(40, len(raw))):
        cells = [str(x).strip().lower() for x in raw.iloc[i].tolist() if str(x) != "nan"]
        hits = sum(1 for c in cells if any(_has(c, k) for k in keys))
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
    f = INBOX_DIR / "_details.json"
    return json.loads(f.read_text()) if f.exists() else {}

def register_evidence(path, kind=None, note=None, **details):
    p = Path(path)
    det = {**inbox_details().get(p.name, {}), **{k: v for k, v in details.items() if v}}
    h = sha256_file(p)
    ex = DB.evidence.find_one({"sha256": h})
    if ex:
        print(f"  duplicate → {ex['_id']} ({p.name})")
        return ex["_id"]
    kind = kind or (det.get("kind") if det.get("kind") not in (None, "", "auto") else None) or sniff_kind(p)
    if not kind:
        print(f"  unsupported file type: {p.name}")
        return None
    eid = next_id("E")
    dest = EVIDENCE_DIR / f"{eid}_{p.name}"
    if p.resolve() != dest.resolve():
        shutil.copy2(p, dest)
    DB.evidence.insert_one({"_id": eid, "orig_name": p.name, "path": str(dest), "kind": kind, "sha256": h,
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
    DB.documents.insert_one({"evidence_id": eid, "label": "document", "text": text})
    store_identifiers(eid, text)

def perceive_table(eid, p):
    df_ = read_table(p)
    text = df_.to_csv(index=False)
    DB.documents.insert_one({"evidence_id": eid, "label": "table", "text": text})
    store_identifiers(eid, text)

def perceive_calllog(eid, p):
    df_ = read_table(p)
    m = map_columns(df_, CALL_COLS, ("b",), "call detail record")
    owner = (DB.evidence.find_one({"_id": eid}) or {}).get("owner_phone")      # entered in the upload form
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
        DB.calls.insert_many(docs)
    for n in {d["a"] for d in docs} | {d["b"] for d in docs}:
        link_phone(n, eid)
    for d in docs:                                         # IMEI → device used by the CDR subject's number
        if d.get("imei"):
            DB.assertions.update_one({"evidence_id": eid, "kind": "device_use", "phone": d["subject"], "imei": d["imei"]},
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
    e = DB.evidence.find_one({"_id": eid})
    df_ = read_table(p)
    m = map_columns(df_, TXN_COLS, ("time",), "bank / UPI statement")
    own = node_id("account", e["account_number"]) if e.get("account_number") else f"account:stmt_{eid}"
    holder = None
    if e.get("account_holder"):
        if e.get("holder_is_org"):
            holder = node_id("organization", e["account_holder"])
            DB.assertions.insert_one({"evidence_id": eid, "kind": "entity", "node": holder, "type": "organization",
                                      "value": e["account_holder"], "source": "statement"})
        else:
            holder = get_or_create_person(e["account_holder"], evidence_id=eid)
    DB.accounts.update_one({"_id": own}, {"$set": {"label": e.get("account_number") or f"Statement {eid}",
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
            DB.accounts.update_one({"_id": cp_node}, {"$setOnInsert": {"label": cp_acc or f"{cp_name} (counterparty)",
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
        DB.transactions.insert_many(docs)
    print(f"  {eid}: {len(docs)} transactions parsed for {own} (columns: {m})")

def perceive_chat(eid, p):
    text = read_text_file(p)
    msgs = []
    for line in text.splitlines():
        mm = WA_LINE.match(line)
        if mm:
            msgs.append({"date": mm[1], "time": mm[2], "sender": mm[3].strip().lstrip("~").strip(), "text": mm[4]})
        elif msgs:
            msgs[-1]["text"] += "\n" + line
    senders = {}
    for s_ in {m_["sender"] for m_ in msgs}:
        ph = normalize_phone(s_)
        senders[s_] = get_or_create_person(None if ph else s_, ph, evidence_id=eid)
    parts = sorted(set(senders.values()))
    group = node_id("group", Path(p).stem.replace("WhatsApp Chat with", "").strip()) if len(parts) > 2 else None
    docs, lines = [], []
    for m_ in msgs:
        sp = senders[m_["sender"]]
        t = to_iso(f"{m_['date']} {m_['time']}")
        rec = [group] if group else [x for x in parts if x != sp]
        docs.append({"evidence_id": eid, "channel": "chat", "time": t, "sender": sp, "recipients": rec,
                     "group": group, "text": m_["text"][:4000]})
        lines.append(f"[{t}] {sp} {display_name(sp)}: {m_['text']}")
        store_identifiers(eid, m_["text"], by_person=sp, time_=t)
    if docs:
        DB.messages.insert_many(docs)
    DB.documents.insert_one({"evidence_id": eid, "label": "chat export", "text": "\n".join(lines)})
    print(f"  {eid}: {len(docs)} chat messages, participants {[display_name(x) for x in parts]}")

def _email_party(name, addr, eid):
    addr = (addr or "").strip().lower()
    nid = node_id("email", addr) if addr else None
    ident = DB.identifiers.find_one({"_id": nid}) if nid else None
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
    DB.messages.insert_one({"evidence_id": eid, "channel": "email", "time": t, "sender": sender, "recipients": rec,
                            "subject": msg["subject"], "text": text[:20000]})
    DB.documents.insert_one({"evidence_id": eid, "label": "email",
                             "text": f"From: {msg['from']}\nTo: {msg['to']}\nCc: {msg['cc']}\nDate: {msg['date']}\n"
                                     f"Subject: {msg['subject']}\n\n{text}"})
    store_identifiers(eid, text, by_person=sender, time_=t)
    att_dir = CASE_DIR / "attachments"
    att_dir.mkdir(exist_ok=True)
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

def store_objects(eid, objects, frames=None):
    for name, n in objects.items():
        DB.assertions.insert_one({"evidence_id": eid, "kind": "object_detection", "value": name, "count": n,
                                  "frames": frames, "source": "yolo"})

def perceive_image(eid, p):
    img = Image.open(p)
    ex = image_exif(img)
    upd = {"exif": ex}
    if ex.get("taken_at") and not evidence_start(eid):
        upd.update(start_time=ex["taken_at"], time_source="exif")
    DB.evidence.update_one({"_id": eid}, {"$set": upd})
    if ex.get("gps"):
        DB.assertions.insert_one({"evidence_id": eid, "kind": "entity", "node": node_id("location", f"GPS {ex['gps'][0]},{ex['gps'][1]}"),
                                  "type": "location", "value": f"GPS {ex['gps'][0]},{ex['gps'][1]}", "detail": "photo EXIF GPS",
                                  "source": "exif"})
    img = img.convert("RGB")
    store_objects(eid, detect_objects(img))
    pids = handle_faces(eid, img)
    print(f"  {eid}: {len(pids)} faces → {[display_name(x) for x in pids]} | time {evidence_start(eid)}")

def perceive_video(eid, p):
    if not evidence_start(eid):
        t0 = video_metadata_time(p)
        if t0:
            DB.evidence.update_one({"_id": eid}, {"$set": {"start_time": t0, "time_source": "file_metadata"}})
    cap = cv2.VideoCapture(str(p))
    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    step = max(1, int(round(fps * VIDEO_FRAME_EVERY_SEC)))
    objects, i, frames = Counter(), 0, 0
    while True:
        if not cap.grab():
            break
        if i % step == 0:
            ok, frame = cap.retrieve()
            if ok:
                img = Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
                objects.update(set(detect_objects(img)))     # frames in which each object class appears
                handle_faces(eid, img, t=i / fps)
                frames += 1
        i += 1
    cap.release()
    store_objects(eid, objects, frames)
    utts = perceive_speech(eid, p, "video audio transcript")
    collect_voice_face_votes(eid, utts)
    store_identifiers(eid, "\n".join(u["text"] for u in utts))
    people = sorted({s["person_id"] for s in DB.sightings.find({"evidence_id": eid})})
    print(f"  {eid}: {frames} frames, people {people}, {len(utts)} utterances | start {evidence_start(eid)}")

PERCEIVE = {"text": perceive_text, "table": perceive_table, "calllog": perceive_calllog,
            "transactions": perceive_transactions, "chat": perceive_chat, "email": perceive_email,
            "audio": perceive_audio, "image": perceive_image, "video": perceive_video}

def perceive_pending():
    while True:                                   # loops again for e-mail attachments registered on the way
        pending = list(DB.evidence.find({"stage": "registered", "error": None}))
        if not pending:
            break
        for e in pending:
            print(f"▶ perceiving {e['_id']} ({e['kind']}) {e['orig_name']}")
            try:
                PERCEIVE[e["kind"]](e["_id"], e["path"])
                DB.evidence.update_one({"_id": e["_id"]}, {"$set": {"stage": "perceived", "error": None}})
            except Exception as ex:
                DB.evidence.update_one({"_id": e["_id"]}, {"$set": {"error": repr(ex)[:500]}})
                print(f"  ✖ failed: {ex!r}")
    resolve_voice_links()
    save_case()

def retry_failed():
    DB.evidence.update_many({"error": {"$ne": None}, "stage": "registered"}, {"$set": {"error": None}})
    perceive_pending()

def ingest(paths=None):
    """Register files (default: everything in the inbox) and run local perception."""
    require_case()
    paths = paths or sorted(p for p in INBOX_DIR.iterdir() if p.is_file() and not p.name.startswith(("_", ".")))
    for p in paths:
        register_evidence(p)
    perceive_pending()
    find_duplicate_candidates()
    labelling_status()

def labelling_status():
    faces = DB.persons.count_documents({"status": "unidentified", "merged_into": None})
    voices = DB.voices.count_documents({"person_id": None})
    phones = DB.phones.count_documents({"person_id": None})
    dups = DB.merge_candidates.count_documents({"status": "pending"})
    print(f"\n🔎 Needs investigator: {faces} unnamed faces (blocking) · {dups} possible duplicates · "
          f"{voices} unlinked voices · {phones} unowned numbers")
# %% [markdown]
# ## 🗂️ Open an investigation · add known people · add evidence
# Everything below is entered in the forms — nothing to edit in the code.

# %%
# @title 9. Open or create an investigation
import ipywidgets as W
from IPython.display import display, HTML

def _uploaded_files(fu):
    """FileUpload value → [(name, bytes)] for ipywidgets 7 and 8."""
    v = fu.value
    if isinstance(v, dict):
        return [(k, bytes(x["content"])) for k, x in v.items()]
    return [(x["name"], bytes(x["content"])) for x in v]

def _reset_upload(fu):
    try:
        fu.value = ()
    except Exception:
        try:
            fu.value.clear(); fu._counter = 0
        except Exception:
            pass

def case_ui():
    lay, sty = W.Layout(width="720px"), {"description_width": "150px"}
    T = lambda d, ph="": W.Text(description=d, placeholder=ph, layout=lay, style=sty)
    TA = lambda d, ph="", h="60px": W.Textarea(description=d, placeholder=ph, layout=W.Layout(width="720px", height=h), style=sty)
    inv = W.Text(description="Investigator ID", placeholder="your ID / badge number", continuous_update=False, layout=lay, style=sty)
    pick = W.Dropdown(description="Investigation", options=[("➕ New investigation", None)], layout=lay, style=sty)
    ctype = W.Dropdown(description="Case type", options=[(v["label"], k) for k, v in CASE_PROFILES.items()], value="general",
                       layout=lay, style=sty)
    title = T("Case title")
    summary = TA("What it is about", "What happened, what is being investigated, what the evidence relates to", "110px")
    offence = T("Offence / sections")
    timeframe = T("Overall timeframe", "e.g. 2026-10-01 to 2026-10-15")
    inc_s = T("Incident start", "e.g. 2026-10-12 21:30  (leave empty if not one incident)")
    inc_e = T("Incident end", "e.g. 2026-10-12 23:00")
    inc_l = T("Incident location", "e.g. Sector 5 market, Gurugram")
    thr = W.FloatText(description="Amount threshold", value=50000, layout=W.Layout(width="320px"), style=sty)
    locs = TA("Key locations", "one per line")
    objs = TA("Objectives", "one per line")
    btn, out = W.Button(description="Open investigation", button_style="success", icon="folder-open"), W.Output()
    sug_btn, sug_box = W.Button(description="Suggest case-specific types (Gemini)", icon="magic"), W.VBox()
    fields = (title, summary, offence, timeframe, inc_s, inc_e, inc_l, locs, objs)

    def load(_=None):
        if inv.value.strip():
            cases = list_investigations(inv.value.strip())
            pick.options = [("➕ New investigation", None)] + [(f"{c.get('title')}  ·  {c['case_id']}", c["case_id"]) for c in cases]
    def fill(change):
        for f in fields:
            f.value = ""
        ctype.value, thr.value = "general", 50000
        if change["new"] and inv.value.strip():
            if LOCAL_MONGO:      # local Mongo: restore this case's snapshot from Drive first
                open_investigation(inv.value.strip(), change["new"])
            c = mongo[db_name_for(inv.value.strip(), change["new"])].case.find_one({"_id": "context"}) or {}
            for w_, k in ((title, "title"), (summary, "summary"), (offence, "offence"), (timeframe, "timeframe"),
                          (inc_s, "incident_start"), (inc_e, "incident_end"), (inc_l, "incident_location")):
                w_.value = c.get(k) or ""
            locs.value, objs.value = "\n".join(c.get("key_locations", [])), "\n".join(c.get("objectives", []))
            ctype.value = c.get("case_type") or "general"
            thr.value = float(c.get("amount_threshold") or 50000)
    def go(_):
        with out:
            out.clear_output()
            if not inv.value.strip() or not title.value.strip():
                print("Investigator ID and case title are required."); return
            for w_ in (inc_s, inc_e):
                if w_.value.strip() and to_ts(w_.value) is None:
                    print(f"⚠ cannot read the date/time '{w_.value}' — use e.g. 2026-10-12 21:30"); return
            cid = pick.value or new_case_id(title.value)
            open_investigation(inv.value.strip(), cid, title.value.strip())
            save_case_context({"title": title.value.strip(), "summary": summary.value.strip(), "offence": offence.value.strip(),
                               "case_type": ctype.value, "timeframe": timeframe.value.strip(),
                               "incident_start": to_iso(inc_s.value) if inc_s.value.strip() else None,
                               "incident_end": to_iso(inc_e.value) if inc_e.value.strip() else None,
                               "incident_location": inc_l.value.strip() or None, "amount_threshold": float(thr.value or 0),
                               "key_locations": [x.strip() for x in locs.value.splitlines() if x.strip()],
                               "objectives": [x.strip() for x in objs.value.splitlines() if x.strip()]})
            save_case()
            print("✅ Case context saved. Optionally click ‘Suggest case-specific types’, then continue with the next cells.")
            load()
            pick.value = cid
    def suggest(_):
        with out:
            require_case()
            print("Asking Gemini for case-specific types…")
            res = suggest_ontology()
            items = [("entity_types", e, f"Entity: {e.get('name')} — {e.get('description', '')}") for e in res.get("entity_types", [])] + \
                    [("relation_types", r, f"Relation: {r.get('name')} ({r.get('group')}) — {r.get('description', '')}") for r in res.get("relation_types", [])] + \
                    [("watch_for", w_, f"Watch for: {w_}") for w_ in res.get("watch_for", [])]
            boxes = [(k, it, W.Checkbox(value=True, description=lbl[:140], indent=False, layout=W.Layout(width="720px"))) for k, it, lbl in items]
            ok = W.Button(description="Approve ticked", button_style="success")
            def approve(_b):
                extra = case_ctx().get("ontology_extra") or {"entity_types": [], "relation_types": [], "watch_for": []}
                for k, it, cb in boxes:
                    if cb.value and it not in extra.setdefault(k, []):
                        extra[k].append(it)
                save_case_context({"ontology_extra": extra})
                with out:
                    print(f"Saved {sum(cb.value for *_, cb in boxes)} case-specific types / watch-points.")
            ok.on_click(approve)
            sug_box.children = [W.HTML("<b>Gemini suggestions — untick anything you don't want</b>")] + [cb for *_, cb in boxes] + [ok]
    inv.observe(load, names="value"); pick.observe(fill, names="value"); btn.on_click(go); sug_btn.on_click(suggest)
    display(W.VBox([W.HTML("<b>1) Enter your investigator ID → 2) pick an investigation or ‘New’ → 3) fill / check the case context</b>"),
                    inv, pick, ctype, *fields[:4], W.HTML("<i>Incident window — used for presence, silence, gap and timeline checks</i>"),
                    inc_s, inc_e, inc_l, thr, locs, objs, W.HBox([btn, sug_btn]), out, sug_box]))

case_ui()

# %%
# @title 10. Known people (suspects, victims, witnesses…) — optional photo for face matching
def known_people_ui():
    require_case()
    sty = {"description_width": "90px"}
    name, phone = W.Text(description="Name", style=sty), W.Text(description="Phone", placeholder="optional", style=sty)
    role, notes = W.Dropdown(description="Role", options=ROLES, value="suspect", style=sty), W.Text(description="Notes", style=sty)
    photo = W.FileUpload(accept="image/*", multiple=False, description="Photo (optional)")
    btn, out, table = W.Button(description="Add person", button_style="success", icon="user-plus"), W.Output(), W.Output()

    def show():
        with table:
            table.clear_output()
            rows_ = [{"id": p["_id"], "name": p.get("name"), "role": p.get("role"), "phones": ", ".join(p.get("phones", [])),
                      "face photos": DB.faces.count_documents({"person_id": p["_id"]})}
                     for p in DB.persons.find({"merged_into": None, "identified_by": "case_context"})]
            display(pd.DataFrame(rows_) if rows_ else HTML("<i>No known people added yet.</i>"))
    def add(_):
        with out:
            out.clear_output()
            if not name.value.strip():
                print("Name is required."); return
            pid = get_or_create_person(name.value.strip(), normalize_phone(phone.value), role.value, notes.value.strip() or None)
            DB.persons.update_one({"_id": pid}, {"$set": {"identified_by": "case_context", "role": role.value,
                                                          "is_suspect": role.value == "suspect"}})
            for fname, data in _uploaded_files(photo):
                path = CASE_DIR / "known_photos" / f"{pid}_{fname}"
                path.write_bytes(data)
                enroll_face(pid, path)
            if phone.value.strip() and not normalize_phone(phone.value):
                print(f"⚠ '{phone.value}' is not a valid phone number — not saved.")
            print(f"Added {pid} {name.value.strip()}")
            for f in (name, phone, notes):
                f.value = ""
            _reset_upload(photo)
            save_case(); show()
    btn.on_click(add)
    display(W.VBox([W.HBox([name, phone]), W.HBox([role, notes]), W.HBox([photo, btn]), out, table]))
    show()

known_people_ui()

# %%
# @title 11. Add evidence files (upload here, or copy them into the inbox folder on Drive) + per-file details
def evidence_upload_ui():
    require_case()
    up = W.FileUpload(multiple=True, description="Choose files")
    btn, out = W.Button(description="Add to inbox", button_style="success", icon="upload"), W.Output()
    details = W.VBox()

    def file_row(p, det):
        detected = sniff_kind(p) or "text"
        kind = W.Dropdown(options=[(f"{v}{' (detected)' if k == detected else ''}", k) for k, v in KIND_LABELS.items()],
                          value=det.get("kind") or "auto", layout=W.Layout(width="230px"))
        note = W.Text(value=det.get("note", ""), placeholder="what is this file? (optional)", layout=W.Layout(width="260px"))
        start = W.Text(value=det.get("start_time", ""), placeholder="recorded at, e.g. 2026-10-12 21:35", layout=W.Layout(width="250px"))
        owner = W.Text(value=det.get("owner_phone", ""), placeholder="CDR subject phone", layout=W.Layout(width="190px"))
        holder = W.Text(value=det.get("account_holder", ""), placeholder="account holder name", layout=W.Layout(width="200px"))
        accno = W.Text(value=det.get("account_number", ""), placeholder="account no. / UPI id", layout=W.Layout(width="190px"))
        is_org = W.Checkbox(value=bool(det.get("holder_is_org")), description="holder is a company", indent=False)
        extra = W.HBox()
        def refresh(_=None):
            k = detected if kind.value == "auto" else kind.value
            extra.children = ([start] if k in ("audio", "video", "image") else []) + ([owner] if k == "calllog" else []) + \
                             ([holder, accno, is_org] if k == "transactions" else [])
        kind.observe(refresh, names="value")
        refresh()
        row = W.VBox([W.HBox([W.HTML(f"<code>{html.escape(p.name)}</code>", layout=W.Layout(width="260px")), kind, note]), extra],
                     layout=W.Layout(border="1px solid #efefef", padding="4px", margin="2px 0"))
        values = lambda: {"kind": kind.value, "note": note.value.strip(), "start_time": start.value.strip(),
                          "owner_phone": owner.value.strip(), "account_holder": holder.value.strip(),
                          "account_number": accno.value.strip(), "holder_is_org": is_org.value}
        return row, values

    def details_form():
        det, rows_ = inbox_details(), []
        for p in sorted(INBOX_DIR.iterdir()):
            if p.name.startswith(("_", ".")) or not p.is_file() or DB.evidence.find_one({"orig_name": p.name}):
                continue
            row, values = file_row(p, det.get(p.name, {}))
            rows_.append((p.name, row, values))
        save = W.Button(description="Save details", icon="save", button_style="info")
        def _save(_):
            d = inbox_details()
            for n, _row, values in rows_:
                v = values()
                if v["start_time"] and to_ts(v["start_time"]) is None:
                    with out:
                        print(f"⚠ {n}: cannot read time '{v['start_time']}'")
                    return
                d[n] = v
            (INBOX_DIR / "_details.json").write_text(json.dumps(d, indent=1))
            with out:
                print("Details saved — now run the next cell (STEP 1).")
        save.on_click(_save)
        details.children = [W.HTML(f"<b>New files in inbox ({len(rows_)})</b> — set the type if auto-detect is wrong; "
                                   "recording time turns video/audio offsets into real clock times; "
                                   "statements need the account holder")] + [r for _, r, _v in rows_] + ([save] if rows_ else [])
    def add(_):
        with out:
            for fname, data in _uploaded_files(up):
                (INBOX_DIR / Path(fname).name).write_bytes(data)
                print("added", fname)
            _reset_upload(up)
            details_form()
    btn.on_click(add)
    print("Inbox folder on Drive:", INBOX_DIR, "(large videos: copy them there directly, then re-run this cell)")
    display(W.VBox([W.HBox([up, btn]), out, details]))
    details_form()

evidence_upload_ui()
# %%
# @title 12. STEP 1 — Ingest + perception (Whisper, voices, YOLO, faces, call logs)
ingest()

# %%
# @title 13. STEP 2 — Investigator labelling (faces → required before understanding)
import ipywidgets as W
from IPython.display import display, HTML

def label_person(pid, name, phone=None, role=None):
    name = (name or "").strip()
    if name:
        existing = find_person(name=name)
        if existing and existing != pid:
            pid = merge_persons(existing, pid)
        else:
            DB.persons.update_one({"_id": pid}, {"$set": {"name": name, "status": "identified"}})
            add_alias(pid, name)
    DB.persons.update_one({"_id": pid}, {"$set": {"identified_by": "investigator"}})
    if phone:
        link_phone(normalize_phone(phone) or phone.strip(), None, pid, force=True)
    if role:
        DB.persons.update_one({"_id": pid}, {"$set": {"role": role, "is_suspect": role == "suspect"}})
    touch(pid)
    return pid

def mark_unidentifiable(pid):
    DB.persons.update_one({"_id": pid}, {"$set": {"status": "unknown_confirmed", "identified_by": "investigator"}})

def label_voice(vid, name=None, pid=None):
    pid = pid or find_person(name=name) or create_person(name)
    DB.voices.update_one({"_id": vid}, {"$set": {"person_id": pid, "link_source": "investigator"}})
    touch(pid)

def label_phone(number, name):
    pid = find_person(name=name) or create_person(name)
    link_phone(number, None, pid, force=True)

def labelling_ui():
    require_case()
    find_duplicate_candidates()
    rows_ = [W.HTML("<h3>Unnamed faces (required)</h3>")]
    for p in DB.persons.find({"status": "unidentified", "merged_into": None}):
        crops = list(DB.faces.find({"person_id": p["_id"]}).limit(4))
        if not crops:
            continue
        imgs = [W.Image(value=Path(c["crop_path"]).read_bytes(), format="jpeg", width=110) for c in crops]
        ev = sorted({c["evidence_id"] for c in crops if c["evidence_id"]})
        name, phone = W.Text(placeholder="Name"), W.Text(placeholder="Phone (optional)")
        role, out = W.Dropdown(options=ROLES, value="unknown"), W.Output()
        save, skip = W.Button(description="Save", button_style="success"), W.Button(description="Can't identify")
        def _save(_, pid=p["_id"], name=name, phone=phone, role=role, out=out):
            with out:
                print("saved →", label_person(pid, name.value, phone.value, role.value))
        def _skip(_, pid=p["_id"], out=out):
            with out:
                mark_unidentifiable(pid); print("marked unidentifiable")
        save.on_click(_save); skip.on_click(_skip)
        rows_.append(W.VBox([W.HTML(f"<b>{html.escape(p['_id'])}</b> seen in {html.escape(', '.join(ev))}"),
                             W.HBox(imgs), W.HBox([name, phone, role, save, skip]), out]))

    rows_.append(W.HTML("<h3>Unlinked voices (optional)</h3>"))
    people = [(f"{x['_id']} {x.get('name') or 'Unidentified'}", x["_id"]) for x in DB.persons.find({"merged_into": None})]
    for v in DB.voices.find({"person_id": None}):
        quotes = [u["text"] for u in DB.utterances.find({"voice_id": v["_id"]}).limit(2)]
        pick, name, out = W.Dropdown(options=[("— pick person —", None)] + people), W.Text(placeholder="or new name"), W.Output()
        btn = W.Button(description="Link voice", button_style="info")
        def _lv(_, vid=v["_id"], pick=pick, name=name, out=out):
            with out:
                if pick.value or name.value.strip():
                    label_voice(vid, name.value.strip() or None, pick.value); print("linked")
        btn.on_click(_lv)
        rows_.append(W.VBox([W.HTML(f"<b>{v['_id']}</b> ({v['n']} utterances) — “{html.escape(' / '.join(quotes))[:200]}”"),
                             W.Audio(value=Path(v["sample_path"]).read_bytes(), format="wav", autoplay=False),
                             W.HBox([pick, name, btn]), out]))

    rows_.append(W.HTML("<h3>Possible duplicates — same person / company / place? (recommended)</h3>"))
    for c in DB.merge_candidates.find({"status": "pending"}).sort("score", -1).limit(60):
        a, b = _brief_of(c["a"]), _brief_of(c["b"])
        la = html.escape(f"{c['a']} {a.get('name') or a.get('label')} {a.get('phones') or ''}")
        lb = html.escape(f"{c['b']} {b.get('name') or b.get('label')} {b.get('phones') or ''}")
        gv = html.escape(f"Gemini: {c.get('gemini_verdict') or '—'} {c.get('gemini_reason') or ''}")[:220]
        same, diff, out = W.Button(description="Same → merge", button_style="warning"), W.Button(description="Different"), W.Output()
        def _same(_, key=c["_id"], out=out):
            with out:
                decide_duplicate(key, True); print("merged")
        def _diff(_, key=c["_id"], out=out):
            with out:
                decide_duplicate(key, False); print("kept separate")
        same.on_click(_same); diff.on_click(_diff)
        rows_.append(W.VBox([W.HTML(f"<b>{c['kind']}</b> ({c['score']}%): {la} ⟷ {lb}<br><small>{gv}</small>"),
                             W.HBox([same, diff, out])]))

    rows_.append(W.HTML("<h3>Frequently called unknown numbers (optional)</h3>"))
    freq = Counter()
    for c in DB.calls.find({}, {"a": 1, "b": 1}):
        freq[c["a"]] += 1; freq[c["b"]] += 1
    for ph in DB.phones.find({"person_id": None}):
        if freq[ph["_id"]] < 3:
            continue
        name, out, btn = W.Text(placeholder="Owner name"), W.Output(), W.Button(description="Save")
        def _lp(_, num=ph["_id"], name=name, out=out):
            with out:
                if name.value.strip():
                    label_phone(num, name.value.strip()); print("saved")
        btn.on_click(_lp)
        rows_.append(W.HBox([W.HTML(f"<code>{html.escape(ph['_id'])}</code> · {freq[ph['_id']]} calls"), name, btn, out]))
    display(W.VBox(rows_))

labelling_ui()

# %%
# @title 14. STEP 3 — Understanding with Gemini (runs after labelling)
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
    e = DB.evidence.find_one({"_id": eid}) or {}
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
            DB.persons.update_one({"_id": pid}, {"$addToSet": {"evidence": eid}})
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
        DB.assertions.insert_one({"evidence_id": eid, "kind": "entity", "node": nid, "type": etype, "value": value,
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
        DB.evidence.update_one({"_id": eid}, {"$set": {"summary": data["summary"]}})
    refmap = resolve_refs(eid, data)
    single_face = list(set(faces_in_evidence))[0] if len(set(faces_in_evidence)) == 1 else None
    rtypes = set(all_relation_types())
    for i, ev in enumerate(data.get("events") or []):
        parts = [x for x in (_ref(refmap, p) for p in ev.get("participants") or []) if x]
        DB.assertions.insert_one({"evidence_id": eid, "kind": "event", "node": f"event:{eid}:{i}",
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
        DB.assertions.insert_one({"evidence_id": eid, "kind": "relation", "src": s, "dst": d, "type": rtype,
                                  "group": relation_group(rtype), "time": to_iso(r.get("time")),
                                  "amount": r.get("amount"), "currency": r.get("currency"), "detail": r.get("detail"),
                                  "quote": r.get("quote"), "confidence": float(r.get("confidence") or 0.5), "source": "gemini"})
        if rtype in OWNERSHIP_LINKS and s.startswith("P"):                     # ownership → identity links
            if d.startswith("phone:"):
                link_phone(d[6:], eid, s)
            elif rtype == "HOLDS_ACCOUNT" and d.startswith("account:"):
                DB.accounts.update_one({"_id": d, "holder": None}, {"$set": {"holder": s}})
                DB.identifiers.update_one({"_id": d, "person_id": None}, {"$set": {"person_id": s}})
            else:
                DB.identifiers.update_one({"_id": d, "person_id": None}, {"$set": {"person_id": s}})
        touch(s, d)
    for f in data.get("facts") or []:
        about = _ref(refmap, f.get("about")) or single_face
        DB.assertions.insert_one({"evidence_id": eid, "kind": "fact", "about": about, "category": f.get("category"),
                                  "claimed_by": _ref(refmap, f.get("claimed_by")), "statement": f.get("statement"),
                                  "time": to_iso(f.get("time")), "confidence": float(f.get("confidence") or 0.5),
                                  "source": "gemini"})
        touch(about)

def people_in(eid):
    ids = {f["person_id"] for f in DB.faces.find({"evidence_id": eid})} | \
          {s["person_id"] for s in DB.sightings.find({"evidence_id": eid})}
    ids = {person(i)["_id"] for i in ids if person(i)}
    return sorted(ids)

def people_block(eid):
    lines = []
    for pid in people_in(eid):
        p = person(pid)
        times = sorted({mmss(s["t"]) for s in DB.sightings.find({"evidence_id": eid, "person_id": pid})})
        lines.append(f"- {pid}: {p.get('name') or 'UNIDENTIFIED (keep as ' + pid + ')'} role={p.get('role')}"
                     + (f" visible at {', '.join(times[:20])}" if times else ""))
    objs = [f"{a['value']}×{a['count']}" for a in DB.assertions.find({"evidence_id": eid, "kind": "object_detection"})]
    return ("FACES RECOGNISED IN THIS EVIDENCE (face-matching, use these ids):\n" + ("\n".join(lines) or "- none") +
            f"\nOBJECTS DETECTED (YOLO): {', '.join(objs) or 'none'}")

def _doc_text(eid):
    return "\n".join(d["text"] for d in DB.documents.find({"evidence_id": eid}))

def understand_text(eid, label="document"):
    for c in chunks(_doc_text(eid)):
        store_extraction(eid, gemini_extract(eid, f"TYPE: {label}\nCONTENT:\n{c}"))

def understand_calllog(eid):
    calls = pd.DataFrame(list(DB.calls.find({"evidence_id": eid})))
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
    DB.documents.insert_one({"evidence_id": eid, "label": "call-log summary", "text": summary})
    store_extraction(eid, gemini_extract(eid, "TYPE: call detail record summary (pairs, counts, durations, night calls 00-05h, "
                                              "cell towers, handsets). Cell tower addresses are approximate locations.\n" + summary))

def understand_transactions(eid):
    tx = pd.DataFrame(list(DB.transactions.find({"evidence_id": eid})))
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
    DB.documents.insert_one({"evidence_id": eid, "label": "statement summary", "text": summary})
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
    e = DB.evidence.find_one({"_id": eid})
    img = Image.open(e["path"])
    prompt = (people_block(eid) + f"\nEXIF: {e.get('exif') or {}}\nTYPE: photograph. Describe each person (appearance, clothing, "
              "action), ALL visible text (OCR), vehicle number plates, location clues (signboards, landmarks), time clues, "
              "documents, screens (chats, payment apps, transaction ids), objects of interest.")
    store_extraction(eid, gemini_extract(eid, prompt, [types.Part.from_bytes(data=jpeg_bytes(img), mime_type="image/jpeg")]),
                     people_in(eid))

def understand_video(eid):
    e = DB.evidence.find_one({"_id": eid})
    f = gclient.files.upload(file=e["path"])
    while f.state.name == "PROCESSING":
        time.sleep(5)
        f = gclient.files.get(name=f.name)
    if f.state.name != "ACTIVE":
        raise RuntimeError(f"video upload failed: {f.state}")
    prompt = (people_block(eid) + "\nSPEAKER-LABELLED TRANSCRIPT (voice-prints):\n" + (labeled_transcript(eid)[:15000] or "none") +
              "\nTYPE: video. Build a timeline (video_offset MM:SS) of what each person does, who speaks, ALL visible "
              "text, vehicle number plates, location clues, objects of interest.")
    try:
        store_extraction(eid, gemini_extract(eid, prompt, [f]), people_in(eid))
    finally:
        gclient.files.delete(name=f.name)

UNDERSTAND = {"text": understand_text, "table": lambda e: understand_text(e, "table"), "calllog": understand_calllog,
              "transactions": understand_transactions, "chat": lambda e: understand_text(e, "chat export (WhatsApp)"),
              "email": lambda e: understand_text(e, "email"), "audio": understand_audio,
              "image": understand_image, "video": understand_video}

def blocking_faces(eid):
    return [pid for pid in people_in(eid) if person(pid).get("status") == "unidentified"]

def understand_pending(force=False):
    require_case()
    for e in list(DB.evidence.find({"stage": "perceived"})):
        block = blocking_faces(e["_id"]) if e["kind"] in ("image", "video") else []
        if block and not force:
            print(f"⏸ {e['_id']} waiting for face labels: {block}")
            continue
        print(f"▶ understanding {e['_id']} ({e['kind']})")
        try:
            DB.assertions.delete_many({"evidence_id": e["_id"], "source": "gemini"})   # idempotent re-runs
            DB.documents.delete_many({"evidence_id": e["_id"], "label": {"$in": ["call-log summary", "statement summary"]}})
            UNDERSTAND[e["kind"]](e["_id"])
            DB.evidence.update_one({"_id": e["_id"]}, {"$set": {"stage": "understood", "error": None}})
        except Exception as ex:
            DB.evidence.update_one({"_id": e["_id"]}, {"$set": {"error": repr(ex)[:500]}})
            print(f"  ✖ failed: {ex!r}")
    auto_merge_by_name()
    save_case()

understand_pending()
# %%
# @title 15. STEP 4 — Build the knowledge graph in MongoDB (nodes + evidence-backed edges)
import networkx as nx

def _edge_key(src, typ, dst, directed):
    a, b = (src, dst) if directed else tuple(sorted([src, dst]))
    return f"{a}|{typ}|{b}"

class EdgeAcc:
    """Accumulates edges; the same (src, type, dst) from many evidence items becomes ONE edge with count/evidence/times."""
    def __init__(self):
        self.e = {}
    def add(self, src, typ, dst, evidence, time_=None, detail=None, quote=None, confidence=0.7,
            source="gemini", directed=None, amount=None, **extra):
        if not src or not dst or src == dst:
            return None
        directed = (typ not in UNDIRECTED) if directed is None else directed
        k = _edge_key(src, typ, dst, directed)
        x = self.e.setdefault(k, {"_id": k, "src": src if directed else min(src, dst), "dst": dst if directed else max(src, dst),
                                  "type": typ, "group": relation_group(typ), "directed": directed, "count": 0,
                                  "evidence": set(), "times": [], "details": [], "quotes": [], "confidence": 0.0,
                                  "sources": set(), "amount_total": 0.0})
        x["count"] += 1
        x["evidence"].update(evidence if isinstance(evidence, (list, set, tuple)) else [evidence])
        x["evidence"].discard(None)
        if time_:
            x["times"].append(time_)
        if detail and len(x["details"]) < 10 and detail not in x["details"]:
            x["details"].append(detail)
        if quote and len(x["quotes"]) < 5 and quote not in x["quotes"]:
            x["quotes"].append(quote)
        if amount:
            try:
                x["amount_total"] += float(amount)
            except (TypeError, ValueError):
                pass
        x["confidence"] = max(x["confidence"], confidence)
        x["sources"].add(source)
        x.update(extra)
        return k
    def docs(self):
        out = []
        for x in self.e.values():
            x = dict(x)
            x["evidence"], x["sources"] = sorted(x["evidence"]), sorted(x["sources"])
            ts = sorted(t for t in x["times"] if t)
            x["first_time"], x["last_time"] = (ts[0], ts[-1]) if ts else (None, None)
            x["times"] = ts[:200]
            x["confidence"] = round(min(0.99, x["confidence"] + 0.1 * (len(x["evidence"]) - 1)), 2)   # corroboration
            out.append(x)
        return out

def build_graph():
    require_case()
    nodes, acc = {}, EdgeAcc()

    def node(nid, ntype, label, evidence=None, **attrs):
        nid = canon_node(nid)
        n = nodes.setdefault(nid, {"_id": nid, "type": ntype, "label": label, "evidence": set(), "attrs": {}})
        n["attrs"].update({k: v for k, v in attrs.items() if v not in (None, "", [], {})})
        if evidence:
            n["evidence"].update(evidence if isinstance(evidence, (list, set, tuple)) else [evidence])
            n["evidence"].discard(None)
        return nid

    def ensure(nid, evidence=None):
        """Make sure an id used by an edge exists as a node (person, phone, identifier, entity)."""
        nid = canon_node(nid)
        if not nid:
            return None
        if nid in nodes:
            if evidence:
                nodes[nid]["evidence"].add(evidence)
            return nid
        if nid.startswith("P"):
            return nid if person(nid) else None
        t, _, v = nid.partition(":")
        if t == "event":
            return None
        if t == "phone":
            owner = find_person(phone=v)
            return owner if owner else node(nid, "phone", v, evidence)
        return node(nid, t if t in ENTITY_TYPES or t in case_profile()["entity_types"] else "object", v, evidence)

    # 1) people
    for p in DB.persons.find({"merged_into": None}):
        face = DB.faces.find_one({"person_id": p["_id"]})
        node(p["_id"], "person", p.get("name") or f"Unidentified {p['_id']}", p.get("evidence", []), role=p.get("role"),
             is_suspect=p.get("is_suspect"), status=p.get("status"), phones=p.get("phones", []), aliases=p.get("aliases", []),
             identified_by=p.get("identified_by"), face=face["crop_path"] if face else None,
             voices=[v["_id"] for v in DB.voices.find({"person_id": p["_id"]})])

    # 2) identifiers (email / handle / device / ip / domain / UPI) and who uses them
    for i in DB.identifiers.find():
        nid = node(i["_id"], i["type"], i["value"], i.get("evidence", []))
        owner = canon_node(i.get("person_id")) if i.get("person_id") else None
        if owner and owner in nodes:
            rel = {"email": "USES_EMAIL", "handle": "USES_HANDLE", "device": "USES_DEVICE", "account": "HOLDS_ACCOUNT"}.get(i["type"], "ACCESSED")
            acc.add(owner, rel, nid, i.get("evidence", []), source="identity", confidence=0.9)

    # 3) bank / UPI accounts and holders
    for a in DB.accounts.find():
        nid = node(a["_id"], "account", a.get("label") or a["_id"], a.get("evidence", []), holder_name=a.get("holder_name"), kind=a.get("kind"))
        holder = a.get("holder") or (find_person(name=a["holder_name"]) if a.get("holder_name") else None)
        if holder:
            h = ensure(holder) if not str(holder).startswith("organization:") else node(holder, "organization", a.get("holder_name") or holder)
            acc.add(h, "HOLDS_ACCOUNT", nid, a.get("evidence", []), source="statement", confidence=0.9)

    # 4) calls (CDR) + cell-tower presence + handsets
    pair_calls = defaultdict(list)
    for c in DB.calls.find():
        a, b = ensure(f"phone:{c['a']}", c["evidence_id"]), ensure(f"phone:{c['b']}", c["evidence_id"])
        pair_calls[tuple(sorted([a, b]))].append(c)
        if c.get("cell") and c.get("subject"):
            subj = ensure(f"phone:{c['subject']}")
            loc = node(node_id("location", c["cell"]), "location", c["cell"], c["evidence_id"], kind="cell tower")
            acc.add(subj, "PRESENT_AT", loc, c["evidence_id"], c.get("time"), detail="cell tower (approximate)",
                    source="cdr_tower", confidence=0.5)
    for (a, b), cs in pair_calls.items():
        night = sum(1 for c in cs if c.get("time") and 0 <= pd.Timestamp(c["time"]).hour < 5)
        for c in cs:
            k = acc.add(a, "CALLED", b, c["evidence_id"], c.get("time"), source="call_log", confidence=0.95)
        if k:
            acc.e[k].update(total_duration=float(sum(c.get("duration") or 0 for c in cs)), night_calls=night)
    for d in DB.assertions.find({"kind": "device_use"}):
        dev = node(node_id("device", "IMEI " + d["imei"]), "device", "IMEI " + d["imei"], d["evidence_id"])
        acc.add(ensure(f"phone:{d['phone']}"), "USES_DEVICE", dev, d["evidence_id"], d.get("first"), source="cdr",
                confidence=0.95, detail=f"{d.get('first')} → {d.get('last')}")

    # 5) chats / emails
    for m in DB.messages.find():
        rel = "EMAILED" if m["channel"] == "email" else "MESSAGED"
        s = ensure(m.get("sender"), m["evidence_id"])
        for r in m.get("recipients") or []:
            r = ensure(r, m["evidence_id"]) if not str(r).startswith("group:") else \
                node(r, "group", r.split(":", 1)[1], m["evidence_id"])
            if str(r).startswith("group:"):
                acc.add(s, "MEMBER_OF", r, m["evidence_id"], m.get("time"), source=m["channel"], confidence=0.95)
            else:
                acc.add(s, rel, r, m["evidence_id"], m.get("time"), detail=m.get("subject"), source=m["channel"], confidence=0.95)

    # 6) money
    for t in DB.transactions.find({"src": {"$ne": None}, "dst": {"$ne": None}}):
        acc.add(ensure(t["src"]), "TRANSFERRED_TO", ensure(t["dst"]), t["evidence_id"], t["time"], amount=t["amount"],
                detail=f"{t['amount']:,.0f} {t.get('mode') or ''} {t.get('ref') or ''}".strip(), source="statement", confidence=0.95)

    # 7) faces seen together + spoke-in
    for eid in DB.evidence.distinct("_id", {"kind": {"$in": ["image", "video"]}}):
        for a, b in combinations(people_in(eid), 2):
            acc.add(a, "SEEN_WITH", b, eid, evidence_start(eid) and evidence_start(eid).isoformat(), source="face_match",
                    confidence=0.85, detail=f"both faces in {eid}")
    for u in DB.utterances.aggregate([{"$match": {"voice_id": {"$ne": None}}},
                                      {"$group": {"_id": {"v": "$voice_id", "e": "$evidence_id"}, "n": {"$sum": 1}}}]):
        v = DB.voices.find_one({"_id": u["_id"]["v"]})
        if v and v.get("person_id") and person(v["person_id"]):
            pid = person(v["person_id"])["_id"]
            nodes[pid]["evidence"].add(u["_id"]["e"])
            nodes[pid]["attrs"].setdefault("spoke_in", []).append(u["_id"]["e"])

    # 8) identifiers mentioned in text (regex) — and by whom
    for a in DB.assertions.find({"kind": "identifier"}):
        nid = ensure(a["node"], a["evidence_id"])
        if a.get("by") and nid and not nid.startswith("P"):
            acc.add(ensure(a["by"]), "MENTIONED", nid, a["evidence_id"], a.get("time"), source="regex", confidence=0.6)

    # 9) Gemini / EXIF entities, relations, events, facts
    for a in DB.assertions.find({"kind": "entity"}):
        nid = node(a["node"], a["type"], a["value"], a["evidence_id"], **(a.get("attributes") or {}))
        if a.get("detail"):
            d = nodes[nid]["attrs"].setdefault("details", [])
            if len(d) < 10 and a["detail"] not in d:
                d.append(a["detail"])
        addr = (a.get("attributes") or {}).get("registered_address") or (a.get("attributes") or {}).get("address")
        if a["type"] == "organization" and addr:
            acc.add(nid, "REGISTERED_AT", node(node_id("location", addr), "location", addr, a["evidence_id"]),
                    a["evidence_id"], source=a.get("source", "gemini"), confidence=0.8)
    for a in DB.assertions.find({"kind": {"$in": ["relation", "event"]}}):
        eid = a["evidence_id"]
        if a["kind"] == "relation":
            s, d = ensure(a["src"], eid), ensure(a["dst"], eid)
            if s and d:
                acc.add(s, a["type"], d, eid, a.get("time"), a.get("detail"), a.get("quote"), a.get("confidence", 0.5),
                        amount=a.get("amount"))
        else:
            label = (a.get("time") or a.get("video_offset") or "?")[:16] + " · " + (a.get("description") or "")[:60]
            ev = node(a["node"], "event", label, eid, time=a.get("time"), end_time=a.get("end_time"),
                      precision=a.get("time_precision"), video_offset=a.get("video_offset"), description=a.get("description"))
            loc = ensure(a.get("location"), eid) if a.get("location") else None
            if loc:
                acc.add(ev, "OCCURRED_AT", loc, eid, a.get("time"), confidence=0.8)
            for p in a.get("participants") or []:
                p = ensure(p, eid)
                if p:
                    acc.add(p, "PARTICIPATED_IN", ev, eid, a.get("time"), quote=a.get("quote"), confidence=0.8)
                    if loc:
                        acc.add(p, "PRESENT_AT", loc, eid, a.get("time"), detail=a.get("description"), confidence=0.75)
    for a in DB.assertions.find({"kind": "fact", "about": {"$ne": None}}):
        ensure(a["about"], a["evidence_id"])

    # 10) person seen (face) in a photo/video whose location is known → PRESENT_AT
    for eid in DB.evidence.distinct("_id", {"kind": {"$in": ["image", "video"]}}):
        locs = [canon_node(a["node"]) for a in DB.assertions.find({"evidence_id": eid, "kind": "entity", "type": "location"})]
        for pid in people_in(eid):
            ts = sorted(s["t"] for s in DB.sightings.find({"evidence_id": eid, "person_id": pid}))
            t = abs_time(eid, ts[0] if ts else 0)
            for loc in locs:
                if loc in nodes:
                    acc.add(pid, "PRESENT_AT", loc, eid, t, detail=f"face matched in {eid}", source="face+location", confidence=0.7)

    # persist: preserve notes; nodes no longer present are removed
    old = {n["_id"]: n for n in DB.nodes.find({}, {"note": 1, "note_hash": 1})}
    old_v = {e["_id"]: e for e in DB.edges.find({"verdict": {"$ne": None}}, {"verdict": 1, "verdict_reason": 1, "evidence": 1})}
    edge_docs = acc.docs()
    for e in edge_docs:                       # keep Gemini verdicts when the edge's evidence did not change
        o = old_v.get(e["_id"])
        if o and o.get("evidence") == e["evidence"]:
            e["verdict"], e["verdict_reason"] = o["verdict"], o.get("verdict_reason")
    deg = Counter()
    for e in edge_docs:
        deg[e["src"]] += 1
        deg[e["dst"]] += 1
    DB.edges.delete_many({})
    if edge_docs:
        DB.edges.insert_many(edge_docs)
    DB.nodes.delete_many({"_id": {"$nin": list(nodes)}})
    for nid, n in nodes.items():
        n["evidence"], n["degree"] = sorted(n["evidence"]), deg[nid]
        n["note"], n["note_hash"] = old.get(nid, {}).get("note"), old.get(nid, {}).get("note_hash")
        DB.nodes.replace_one({"_id": nid}, n, upsert=True)
    print(f"Graph: {len(nodes)} nodes, {len(edge_docs)} edges · by group: "
          f"{dict(Counter(e['group'] for e in edge_docs))}")

def graph_nx(directed=True):
    G = nx.MultiDiGraph() if directed else nx.Graph()
    for n in DB.nodes.find():
        G.add_node(n["_id"], **{k: v for k, v in n.items() if k != "_id"})
    for e in DB.edges.find():
        if directed:
            G.add_edge(e["src"], e["dst"], key=e["type"], **{k: v for k, v in e.items() if k not in ("src", "dst")})
        else:
            w = G.get_edge_data(e["src"], e["dst"], {}).get("weight", 0)
            G.add_edge(e["src"], e["dst"], weight=w + e["count"])
    return G

build_graph()
# %%
# @title 16. STEP 5 — Pattern library (rule-based detectors over the whole graph, timeline and money flows)
SEV = {"high": 3, "medium": 2, "low": 1}
DETECTORS = []

def detector(group):
    def deco(f):
        DETECTORS.append((f.__name__, group, f))
        return f
    return deco

class Ctx:
    """Loads everything once so ~37 detectors can run quickly."""
    def __init__(self):
        self.nodes = {n["_id"]: n for n in DB.nodes.find()}
        self.edges = list(DB.edges.find())
        self.etypes = defaultdict(set)
        self.G = nx.Graph()
        for e in self.edges:
            self.etypes[(e["src"], e["dst"])].add(e["type"])
            self.etypes[(e["dst"], e["src"])].add(e["type"])
            if e["src"].startswith("event:") or e["dst"].startswith("event:"):
                continue
            w = self.G.get_edge_data(e["src"], e["dst"], {}).get("weight", 0)
            self.G.add_edge(e["src"], e["dst"], weight=w + e["count"])
        self.people = [k for k, v in self.nodes.items() if v["type"] == "person"]
        self.suspects = [k for k in self.people if self.nodes[k]["attrs"].get("is_suspect")]
        self.focus = self.suspects or sorted(self.people, key=lambda k: -self.nodes[k].get("degree", 0))[:10]
        self.inc_s, self.inc_e = incident_window()
        c = case_ctx()
        self.T = float(c.get("amount_threshold") or 50000)
        self.inc_loc = node_id("location", c["incident_location"]) if c.get("incident_location") else None
        self.inc_loc_label = c.get("incident_location")
        self._ep = {}
        rows = []
        for cl in DB.calls.find():
            rows.append({"t": to_ts(cl.get("time")), "a": self.ep(cl["a"]), "b": self.ep(cl["b"]), "channel": "call",
                         "evidence": cl["evidence_id"]})
        for m in DB.messages.find():
            for r in m.get("recipients") or []:
                if r and not str(r).startswith("group:") and m.get("sender"):
                    rows.append({"t": to_ts(m.get("time")), "a": canon_node(m["sender"]), "b": canon_node(r),
                                 "channel": m["channel"], "evidence": m["evidence_id"]})
        self.comms = pd.DataFrame(rows, columns=["t", "a", "b", "channel", "evidence"])
        self.comms["t"] = pd.to_datetime(self.comms["t"], errors="coerce")
        if len(self.comms):
            self.comms["pair"] = self.comms.apply(lambda r: tuple(sorted([str(r["a"]), str(r["b"])])), axis=1)
        self.calls = pd.DataFrame(list(DB.calls.find()))
        if len(self.calls):
            self.calls["t"] = pd.to_datetime(self.calls["time"].map(to_ts), errors="coerce")
            for col in ("subject", "imei", "cell"):
                if col not in self.calls:
                    self.calls[col] = None
        tx = pd.DataFrame(list(DB.transactions.find()))
        if len(tx):
            tx["t"] = pd.to_datetime(tx["time"].map(to_ts), errors="coerce")
            tx["day"] = tx["t"].dt.date
            tx = tx.drop_duplicates(subset=["src", "dst", "amount", "day"])   # same transfer seen in both statements
        self.tx = tx
        pres = []
        for e in self.edges:
            if e["type"] == "PRESENT_AT":
                for t in e["times"] or [None]:
                    pres.append({"t": to_ts(t), "who": e["src"], "loc": e["dst"], "evidence": e["evidence"],
                                 "tower": "cdr_tower" in e["sources"]})
        self.presence = pd.DataFrame(pres, columns=["t", "who", "loc", "evidence", "tower"])
        self.presence["t"] = pd.to_datetime(self.presence["t"], errors="coerce")
        self.presence["tower"] = self.presence["tower"].astype(bool)
        self.events = list(DB.assertions.find({"kind": "event"}))
        self.holder = {}
        for e in self.edges:
            if e["type"] == "HOLDS_ACCOUNT":
                self.holder[e["dst"]] = e["src"]
    def ep(self, phone):
        if phone not in self._ep:
            self._ep[phone] = find_person(phone=phone) or f"phone:{phone}"
        return self._ep[phone]
    def nm(self, x):
        if x is None:
            return "?"
        n = self.nodes.get(x)
        return f"{n['label']}" if n else (display_name(x) if str(x).startswith("P") else str(x))
    def in_incident(self, t, before=pd.Timedelta(0), after=pd.Timedelta(0)):
        return self.inc_s is not None and t is not None and not pd.isna(t) and self.inc_s - before <= t <= self.inc_e + after
    def phones_of(self, pid):
        return set((person(pid) or {}).get("phones", []))

def P(description, severity="medium", nodes=(), evidence=(), time=None, score=None):
    ev = sorted({e for x in evidence for e in (x if isinstance(x, (list, tuple, set)) else [x]) if e})
    return {"description": description, "severity": severity, "nodes": list(dict.fromkeys(nodes)), "evidence": ev,
            "time": time.isoformat() if hasattr(time, "isoformat") else time, "score": score}

# ---------------- network ----------------
@detector("network")
def hubs_brokers(c):
    if c.G.number_of_edges() < 3:
        return []
    k = min(200, c.G.number_of_nodes()) if c.G.number_of_nodes() > 300 else None
    bc = nx.betweenness_centrality(c.G, k=k, weight=None)
    out = []
    for n, s in sorted(bc.items(), key=lambda kv: -kv[1])[:8]:
        if s > 0.05 and c.nodes.get(n, {}).get("type") in ("person", "organization", "phone", "account"):
            out.append(P(f"{c.nm(n)} is a broker — bridges otherwise separate parts of the network (betweenness {s:.2f}, "
                         f"{c.G.degree(n)} direct links)", "high" if s > 0.25 else "medium", [n], c.nodes[n]["evidence"][:10], score=s))
    return out

@detector("network")
def groups_cells(c):
    if c.G.number_of_edges() < 3:
        return []
    out = []
    for i, com in enumerate(nx.algorithms.community.greedy_modularity_communities(c.G, weight="weight")):
        members = [x for x in com if c.nodes.get(x, {}).get("type") in ("person", "organization")]
        if len(members) >= 2:
            sus = [x for x in members if x in c.suspects]
            out.append(P(f"Group {i + 1}: {', '.join(c.nm(x) for x in members[:15])} interact mostly with each other"
                         + (f" (includes suspects {', '.join(c.nm(x) for x in sus)})" if sus else ""),
                         "medium" if sus else "low", members, score=len(members)))
    return out

@detector("network")
def suspect_link_paths(c):
    out = []
    for a, b in combinations(c.focus[:15], 2):
        if a in c.G and b in c.G and not c.G.has_edge(a, b) and nx.has_path(c.G, a, b):
            path = nx.shortest_path(c.G, a, b)
            if len(path) - 1 <= 4:
                hops = " → ".join(f"{c.nm(u)} [{'/'.join(sorted(c.etypes[(u, v)]))}]" for u, v in zip(path, path[1:])) + f" → {c.nm(b)}"
                out.append(P(f"Hidden link between {c.nm(a)} and {c.nm(b)} via {len(path) - 2} intermediary: {hops}",
                             "high" if len(path) <= 3 else "medium", path))
    return out

@detector("network")
def common_contacts(c):
    if not len(c.comms):
        return []
    nb = defaultdict(set)
    for a, b in zip(c.comms["a"], c.comms["b"]):
        nb[a].add(b); nb[b].add(a)
    out = []
    for a, b in combinations(c.focus[:20], 2):
        shared = (nb[a] & nb[b]) - {a, b}
        if shared:
            out.append(P(f"{c.nm(a)} and {c.nm(b)} share {len(shared)} common contact(s): {', '.join(c.nm(x) for x in list(shared)[:10])}",
                         "medium" if len(shared) >= 2 else "low", [a, b, *shared]))
    return out

@detector("network")
def new_links_near_incident(c):
    if c.inc_s is None or not len(c.comms):
        return []
    out = []
    first = c.comms.dropna(subset=["t"]).groupby("pair").agg(first=("t", "min"), n=("t", "size"), ev=("evidence", lambda x: list(set(x))))
    for (a, b), r in first.iterrows():
        if (a in c.focus or b in c.focus) and c.in_incident(r["first"], pd.Timedelta(hours=72), pd.Timedelta(hours=24)):
            out.append(P(f"First-ever contact between {c.nm(a)} and {c.nm(b)} at {r['first']} — just around the incident "
                         f"({r['n']} contacts in total)", "high", [a, b], r["ev"], r["first"]))
    return out

@detector("evidence_quality")
def isolated_suspects(c):
    return [P(f"Suspect {c.nm(s)} has no links in the evidence yet", "low", [s])
            for s in c.suspects if s not in c.G or c.G.degree(s) == 0]

# ---------------- communication ----------------
@detector("communication")
def contact_spikes(c):
    d = c.comms.dropna(subset=["t"]) if len(c.comms) else c.comms
    if not len(d):
        return []
    d = d.assign(day=d["t"].dt.date)
    out = []
    for pair, g in d.groupby("pair"):
        if len(g) < 5:
            continue
        daily = g.groupby("day").size()
        med = float(daily.median())
        for day, n in daily.items():
            if n >= max(3, 3 * med) and len(daily) > 1:
                near = c.inc_s is not None and abs((pd.Timestamp(day) - c.inc_s.normalize()).days) <= 1
                out.append(P(f"Contact spike: {n} calls/messages between {c.nm(pair[0])} and {c.nm(pair[1])} on {day} "
                             f"(usual {med:.0f}/day)" + (" — the day of / next to the incident" if near else ""),
                             "high" if near else "medium", list(pair), g[g.day == day]["evidence"].unique().tolist(), pd.Timestamp(day)))
    return out

@detector("communication")
def night_contacts(c):
    d = c.comms.dropna(subset=["t"]) if len(c.comms) else c.comms
    if not len(d):
        return []
    n = d[d["t"].dt.hour < 5].groupby("pair").agg(n=("t", "size"), ev=("evidence", lambda x: list(set(x))))
    return [P(f"{r['n']} late-night (00-05h) calls/messages between {c.nm(a)} and {c.nm(b)}", "medium", [a, b], r["ev"])
            for (a, b), r in n.iterrows() if r["n"] >= 3]

@detector("communication")
def contacts_around_events(c):
    d = c.comms.dropna(subset=["t"]) if len(c.comms) else c.comms
    if not len(d):
        return []
    out = []
    wins = [(to_ts(e.get("time")), e.get("participants") or [], (e.get("description") or "")[:80], e["evidence_id"])
            for e in c.events if e.get("time")]
    if c.inc_s is not None:
        wins.append((c.inc_s, c.focus, "the incident", None))
    for t0, parts, desc, ev in wins:
        if t0 is None or not parts:
            continue
        near = d[((d["t"] - t0).abs() <= pd.Timedelta(hours=3)) & (d["a"].isin(parts) | d["b"].isin(parts))]
        if len(near):
            who = sorted({x for x in near["a"].tolist() + near["b"].tolist()})
            out.append(P(f"{len(near)} calls/messages within ±3h of “{desc}” ({t0}) involving {', '.join(c.nm(x) for x in who[:10])}",
                         "high", who, near["evidence"].unique().tolist() + [ev], t0))
    return out

@detector("communication")
def burner_phones(c):
    if not len(c.calls):
        return []
    subjects = set(c.calls["subject"].dropna())
    rows = pd.concat([c.calls[["a", "b", "t", "evidence_id"]].rename(columns={"a": "num", "b": "other"}),
                      c.calls[["b", "a", "t", "evidence_id"]].rename(columns={"b": "num", "a": "other"})]).dropna(subset=["t"])
    out = []
    for num, g in rows.groupby("num"):
        if num in subjects or len(g) < 3:
            continue
        span = (g["t"].max() - g["t"].min()).days
        contacts = set(g["other"])
        if span <= BURNER_MAX_DAYS and len(contacts) <= 3:
            who = [c.ep(x) for x in contacts]
            out.append(P(f"Possible burner phone {num}: active only {span} day(s) ({g['t'].min():%Y-%m-%d} → {g['t'].max():%Y-%m-%d}), "
                         f"{len(g)} calls with just {len(contacts)} contact(s): {', '.join(c.nm(x) for x in who)}",
                         "high" if any(x in c.focus for x in who) else "medium", [c.ep(num), *who], g["evidence_id"].unique().tolist()))
    return out

@detector("communication")
def sim_or_handset_switch(c):
    out = []
    by_dev = defaultdict(set)
    for d in DB.assertions.find({"kind": "device_use"}):
        by_dev[d["imei"]].add(d["phone"])
    for imei, phones_ in by_dev.items():
        if len(phones_) >= 2:
            out.append(P(f"Same handset IMEI {imei} used with {len(phones_)} numbers: {', '.join(c.nm(c.ep(p_)) + ' ' + p_ for p_ in phones_)}",
                         "high", [c.ep(p_) for p_ in phones_]))
    if not len(c.calls):
        return out
    rows = pd.concat([c.calls[["a", "b", "t"]].rename(columns={"a": "num", "b": "other"}),
                      c.calls[["b", "a", "t"]].rename(columns={"b": "num", "a": "other"})]).dropna(subset=["t"])
    stats = {n: (g["t"].min(), g["t"].max(), set(g["other"])) for n, g in rows.groupby("num") if len(g) >= 5}
    nums = list(stats)[:500]
    for a, b in combinations(nums, 2):
        for x, y in ((a, b), (b, a)):
            fx, lx, cx = stats[x]
            fy, ly, cy = stats[y]
            if lx < fy <= lx + pd.Timedelta(days=SIM_SWITCH_MAX_GAP_DAYS):
                shared = (cx & cy) - {x, y}
                jac = len(shared) / max(1, len(cx | cy))
                if len(shared) >= 2 and jac >= 0.3:
                    out.append(P(f"Possible number switch: {x} stops {lx:%Y-%m-%d}, {y} starts {fy:%Y-%m-%d} with "
                                 f"{len(shared)} of the same contacts (overlap {jac:.0%})", "medium", [c.ep(x), c.ep(y)]))
    return out

@detector("communication")
def silence_during_incident(c):
    d = c.comms.dropna(subset=["t"]) if len(c.comms) else c.comms
    if c.inc_s is None or not len(d):
        return []
    hours = max(1.0, (c.inc_e - c.inc_s).total_seconds() / 3600)
    out = []
    for s in c.focus:
        mine = d[(d["a"] == s) | (d["b"] == s)]
        if not len(mine):
            continue
        inside = mine[(mine["t"] >= c.inc_s) & (mine["t"] <= c.inc_e)]
        around = mine[((mine["t"] >= c.inc_s - pd.Timedelta(days=7)) & (mine["t"] < c.inc_s)) |
                      ((mine["t"] > c.inc_e) & (mine["t"] <= c.inc_e + pd.Timedelta(days=7)))]
        expected = len(around) / (14 * 24) * hours
        if len(inside) == 0 and expected >= 1:
            out.append(P(f"{c.nm(s)}'s phone/chat went silent during the incident window (0 contacts, ~{expected:.1f} expected) — "
                         "switched off, different phone, or busy?", "high", [s], around["evidence"].unique().tolist(), c.inc_s))
    return out

# ---------------- place & time ----------------
def _is_incident_loc(c, loc):
    if not c.inc_loc:
        return False
    if loc == c.inc_loc:
        return True
    return _ratio(canon("location", c.inc_loc_label or ""), str(loc).split(":", 1)[-1]) >= 80

@detector("place_time")
def presence_in_incident_window(c):
    p = c.presence.dropna(subset=["t"]) if len(c.presence) else c.presence
    if c.inc_s is None or not len(p):
        return []
    out = []
    for _, r in p.iterrows():
        if c.in_incident(r["t"], pd.Timedelta(hours=1), pd.Timedelta(hours=1)):
            at_scene = _is_incident_loc(c, r["loc"])
            out.append(P(f"{c.nm(r['who'])} placed at {c.nm(r['loc'])} at {r['t']} — during the incident window"
                         + (" AT THE INCIDENT LOCATION" if at_scene else "") + (" (cell-tower, approximate)" if r["tower"] else ""),
                         "high" if at_scene else "medium", [r["who"], r["loc"]], r["evidence"], r["t"]))
    return out

@detector("place_time")
def co_location(c):
    p = c.presence.dropna(subset=["t"]) if len(c.presence) else c.presence
    if not len(p):
        return []
    p = p.assign(day=p["t"].dt.date)
    out = []
    for (loc, day), g in p.groupby(["loc", "day"]):
        who = sorted(set(g["who"]) & set(c.people))
        if len(who) >= 2:
            inc = c.inc_s is not None and day == c.inc_s.date()
            out.append(P(f"{', '.join(c.nm(x) for x in who)} were all at {c.nm(loc)} on {day}" + (" (incident day)" if inc else ""),
                         "high" if inc else "medium", [*who, loc], [e for ev in g["evidence"] for e in ev], pd.Timestamp(day)))
    return out

@detector("place_time")
def location_conflicts(c):
    p = c.presence.dropna(subset=["t"]) if len(c.presence) else c.presence
    out = []
    for who, g in (p.groupby("who") if len(p) else []):
        g = g[~g["tower"]].sort_values("t")
        rows = list(g.itertuples())
        for r1, r2 in zip(rows, rows[1:]):
            if r1.loc != r2.loc and abs(r2.t - r1.t) <= pd.Timedelta(minutes=30):
                out.append(P(f"{c.nm(who)} placed at {c.nm(r1.loc)} ({r1.t}) and {c.nm(r2.loc)} ({r2.t}) within 30 min — "
                             "conflicting evidence or impossible travel", "medium", [who, r1.loc, r2.loc], list(r1.evidence) + list(r2.evidence), r1.t))
    return out

@detector("place_time")
def recurring_places(c):
    p = c.presence if len(c.presence) else None
    if p is None:
        return []
    out = []
    for (who, loc), g in p.groupby(["who", "loc"]):
        ev = {e for x in g["evidence"] for e in x}
        if len(ev) >= 3:
            out.append(P(f"{c.nm(who)} repeatedly at {c.nm(loc)} ({len(ev)} evidence items)", "low", [who, loc], ev))
    return out

@detector("place_time")
def daily_routes(c):
    p = c.presence.dropna(subset=["t"]) if len(c.presence) else c.presence
    if not len(p):
        return []
    out = []
    for (who, day), g in p.assign(day=p["t"].dt.date).groupby(["who", "day"]):
        g = g.sort_values("t")
        route = [l for i, l in enumerate(g["loc"]) if i == 0 or l != g["loc"].iloc[i - 1]]
        if len(route) >= 3 and who in c.people:
            out.append(P(f"Route of {c.nm(who)} on {day}: " + " → ".join(f"{c.nm(l)}" for l in route),
                         "medium" if c.inc_s is not None and day == c.inc_s.date() else "low", [who, *route],
                         [e for ev in g["evidence"] for e in ev], pd.Timestamp(day)))
    return out

@detector("place_time")
def recurring_identifiers(c):
    out = []
    for nid, n in c.nodes.items():
        if n["type"] in ("vehicle", "phone", "email", "account", "handle", "device", "ip", "domain") and len(n["evidence"]) >= 2:
            linked = [x for x in c.G.neighbors(nid)] if nid in c.G else []
            sus = [x for x in linked if x in c.focus]
            out.append(P(f"{n['type'].title()} {n['label']} appears in {len(n['evidence'])} evidence items"
                         + (f", linked to {', '.join(c.nm(x) for x in sus)}" if sus else ""),
                         "high" if (sus and n["type"] == "vehicle") else "medium" if sus else "low", [nid, *sus], n["evidence"]))
    return out

@detector("place_time")
def vehicle_person_association(c):
    out = []
    for nid, n in c.nodes.items():
        if n["type"] != "vehicle":
            continue
        cnt = Counter(p_ for e in n["evidence"] for p_ in people_in(e))
        for pid, k in cnt.items():
            if not ({"OWNS", "DRIVES"} & c.etypes[(pid, nid)]):
                out.append(P(f"{c.nm(pid)} appears in {k} photo/video(s) together with vehicle {n['label']} (no ownership recorded)",
                             "medium" if pid in c.focus else "low", [pid, nid], n["evidence"]))
    return out

# ---------------- money ----------------
def _txn(c):
    return c.tx.dropna(subset=["t"]) if len(c.tx) else c.tx

@detector("financial")
def circular_flows(c):
    D = nx.DiGraph()
    for e in c.edges:
        if e["type"] in ("TRANSFERRED_TO", "PAID"):
            D.add_edge(e["src"], e["dst"], amount=e.get("amount_total") or 0, ev=e["evidence"])
    if D.number_of_edges() < 2:
        return []
    try:
        cyc_iter = nx.simple_cycles(D, length_bound=5)
    except TypeError:
        cyc_iter = (cy for cy in nx.simple_cycles(D) if len(cy) <= 5)
    out = []
    for cy in cyc_iter:
        if len(cy) < 2:
            continue
        legs = list(zip(cy, cy[1:] + cy[:1]))
        amt = " → ".join(f"{c.nm(u)} ({D[u][v]['amount']:,.0f})" for u, v in legs) + f" → {c.nm(cy[0])}"
        out.append(P(f"Circular money flow (round-tripping): {amt}", "high", cy, [e for u, v in legs for e in D[u][v]["ev"]]))
        if len(out) >= 30:
            break
    return out

@detector("financial")
def layering_chains(c):
    tx = _txn(c)
    if not len(tx):
        return []
    outs = {a: g.sort_values("t") for a, g in tx[tx["src"].notna() & tx["dst"].notna()].groupby("src")}
    def fwd(acct, t, amt):
        g = outs.get(acct)
        if g is None:
            return g
        return g[(g["t"] >= t) & (g["t"] <= t + pd.Timedelta(hours=LAYERING_WINDOW_HOURS)) &
                 (g["amount"] >= 0.7 * amt) & (g["amount"] <= 1.05 * amt)]
    seen, out = set(), []
    for _, r in tx[tx["dst"].notna() & tx["src"].notna()].iterrows():
        h1 = fwd(r["dst"], r["t"], r["amount"])
        if h1 is None or not len(h1):
            continue
        for _, r2 in h1.iterrows():
            h2 = fwd(r2["dst"], r2["t"], r2["amount"])
            if h2 is None or not len(h2):
                continue
            r3 = h2.iloc[0]
            path = (r["src"], r["dst"], r2["dst"], r3["dst"])
            if path in seen:
                continue
            seen.add(path)
            out.append(P(f"Layering: {r['amount']:,.0f} moved {c.nm(path[0])} → {c.nm(path[1])} → {c.nm(path[2])} → {c.nm(path[3])} "
                         f"within {(r3['t'] - r['t']).total_seconds() / 3600:.0f}h", "high", list(path),
                         [r["evidence_id"], r2["evidence_id"], r3["evidence_id"]], r["t"]))
            if len(out) >= 30:
                return out
    return out

@detector("financial")
def structuring(c):
    tx = _txn(c)
    if not len(tx):
        return []
    band = tx[(tx["amount"] >= 0.8 * c.T) & (tx["amount"] < c.T)]
    out = []
    for acct in set(band["own"].dropna()):
        g = band[band["own"] == acct].sort_values("t")
        for i in range(len(g)):
            w = g[(g["t"] >= g["t"].iloc[i]) & (g["t"] <= g["t"].iloc[i] + pd.Timedelta(days=7))]
            if len(w) >= 3:
                out.append(P(f"Structuring: {len(w)} transactions just under {c.T:,.0f} on {c.nm(acct)} within 7 days "
                             f"({', '.join(f'{a:,.0f}' for a in w['amount'][:8])})", "high", [acct, c.holder.get(acct)],
                             w["evidence_id"].unique().tolist(), w["t"].iloc[0]))
                break
    return out

@detector("financial")
def mule_accounts(c):
    tx = _txn(c)
    if not len(tx):
        return []
    out = []
    for acct, g in tx[tx["dst"].notna()].groupby("dst"):
        ins = g.sort_values("t")
        for i in range(len(ins)):
            w = ins[(ins["t"] >= ins["t"].iloc[i]) & (ins["t"] <= ins["t"].iloc[i] + pd.Timedelta(days=7))]
            srcs = set(w["src"].dropna())
            if len(srcs) >= MULE_MIN_SOURCES:
                outflow = tx[(tx["src"] == acct) & (tx["t"] >= w["t"].min()) & (tx["t"] <= w["t"].max() + pd.Timedelta(hours=72))]["amount"].sum()
                inflow = w["amount"].sum()
                passthru = outflow >= 0.8 * inflow
                out.append(P(f"{'Mule account' if passthru else 'Collection account'} {c.nm(acct)}: {len(srcs)} senders paid "
                             f"{inflow:,.0f} within 7 days" + (f", {outflow:,.0f} sent onward within 72h" if passthru else ""),
                             "high" if passthru else "medium", [acct, c.holder.get(acct), *list(srcs)[:10]],
                             w["evidence_id"].unique().tolist(), w["t"].min()))
                break
    return out

@detector("financial")
def fan_out(c):
    tx = _txn(c)
    if not len(tx):
        return []
    out = []
    for acct, g in tx[tx["src"].notna() & tx["dst"].notna()].groupby("src"):
        g = g.sort_values("t")
        for i in range(len(g)):
            w = g[(g["t"] >= g["t"].iloc[i]) & (g["t"] <= g["t"].iloc[i] + pd.Timedelta(hours=24))]
            if w["dst"].nunique() >= FANOUT_MIN_RECIPIENTS:
                out.append(P(f"Fan-out: {c.nm(acct)} paid {w['dst'].nunique()} different accounts within 24h ({w['amount'].sum():,.0f})",
                             "high", [acct, c.holder.get(acct), *w["dst"].unique()[:10]], w["evidence_id"].unique().tolist(), w["t"].iloc[0]))
                break
    return out

@detector("financial")
def round_amounts(c):
    tx = _txn(c)
    if not len(tx):
        return []
    out = []
    for acct, g in tx.groupby("own"):
        rnd = g[(g["amount"] >= 5000) & (g["amount"] % 1000 == 0)]
        if len(rnd) >= 5 and len(rnd) / len(g) >= 0.5:
            out.append(P(f"{len(rnd)} of {len(g)} transactions on {c.nm(acct)} are round amounts (≥5,000, multiples of 1,000)",
                         "medium", [acct, c.holder.get(acct)], g["evidence_id"].unique().tolist()))
    return out

@detector("financial")
def payments_near_events(c):
    tx = _txn(c)
    if not len(tx):
        return []
    wins = [(to_ts(e.get("time")), e.get("participants") or [], (e.get("description") or "")[:80]) for e in c.events if e.get("time")]
    if c.inc_s is not None:
        wins.append((c.inc_s, c.focus, "the incident"))
    out = []
    for t0, parts, desc in wins:
        if t0 is None:
            continue
        accts = {a for a, h in c.holder.items() if h in parts}
        near = tx[((tx["t"] - t0).abs() <= pd.Timedelta(hours=72)) & (tx["src"].isin(accts) | tx["dst"].isin(accts))]
        if len(near):
            out.append(P(f"{len(near)} payments ({near['amount'].sum():,.0f}) by/to people involved, within ±72h of “{desc}” ({t0})",
                         "high", [*parts, *accts], near["evidence_id"].unique().tolist(), t0))
    return out

@detector("financial")
def large_inflows_and_cash_out(c):
    tx = _txn(c)
    if not len(tx):
        return []
    out = []
    for acct, g in tx[tx["direction"] == "in"].groupby("own"):
        med = g["amount"].median()
        for _, r in g[g["amount"] >= max(c.T, 10 * med)].iterrows():
            cash = tx[(tx["own"] == acct) & (tx["direction"] == "out") & (tx["mode"].isin(["ATM", "CASH"])) &
                      (tx["t"] >= r["t"]) & (tx["t"] <= r["t"] + pd.Timedelta(hours=48))]
            cashed = cash["amount"].sum()
            out.append(P(f"Large inflow {r['amount']:,.0f} into {c.nm(acct)} on {r['t']} (usual {med:,.0f})"
                         + (f" — {cashed:,.0f} withdrawn in cash within 48h" if cashed >= 0.5 * r["amount"] else ""),
                         "high" if cashed >= 0.5 * r["amount"] else "medium", [acct, c.holder.get(acct), r["src"]],
                         [r["evidence_id"], *cash["evidence_id"].tolist()], r["t"]))
    return out

# ---------------- corporate ----------------
@detector("corporate")
def shell_company_indicators(c):
    orgs = [k for k, v in c.nodes.items() if v["type"] == "organization"]
    shared = defaultdict(set)
    for o in orgs:
        for nb in (c.G.neighbors(o) if o in c.G else []):
            types_ = c.etypes[(o, nb)]
            if c.nodes.get(nb, {}).get("type") in ("location", "phone", "email", "domain") or \
               types_ & {"DIRECTOR_OF", "PROMOTER_OF", "SIGNATORY_OF", "SHAREHOLDER_OF"}:
                shared[nb].add(o)
    out = []
    for attr, os_ in shared.items():
        if len(os_) >= 2:
            out.append(P(f"{len(os_)} companies share {c.nodes.get(attr, {}).get('type', 'person')} {c.nm(attr)}: "
                         f"{', '.join(c.nm(o) for o in os_)} — shell / front-company indicator",
                         "high" if len(os_) >= 3 else "medium", [attr, *os_]))
    return out

@detector("corporate")
def multi_company_roles(c):
    out = []
    for p_ in c.people:
        roles = [(nb, c.etypes[(p_, nb)] & {"DIRECTOR_OF", "SHAREHOLDER_OF", "PROMOTER_OF", "SIGNATORY_OF"})
                 for nb in (c.G.neighbors(p_) if p_ in c.G else []) if c.nodes.get(nb, {}).get("type") == "organization"]
        roles = [(o, r) for o, r in roles if r]
        if len(roles) >= 2:
            out.append(P(f"{c.nm(p_)} holds roles in {len(roles)} companies: " + "; ".join(f"{'/'.join(r)} {c.nm(o)}" for o, r in roles),
                         "medium", [p_, *[o for o, _ in roles]]))
    return out

@detector("corporate")
def related_party_transfers(c):
    tx = _txn(c)
    if not len(tx):
        return []
    rel_types = {"FAMILY_OF", "SPOUSE_OF", "DIRECTOR_OF", "SHAREHOLDER_OF", "EMPLOYEE_OF", "PROMOTER_OF", "ASSOCIATE_OF",
                 "FRIEND_OF", "SIGNATORY_OF", "SUBSIDIARY_OF"}
    out = []
    for (s, d), g in tx[tx["src"].notna() & tx["dst"].notna()].groupby(["src", "dst"]):
        hs, hd = c.holder.get(s), c.holder.get(d)
        if hs and hd and (hs == hd or c.etypes[(hs, hd)] & rel_types):
            why = "same holder" if hs == hd else "/".join(sorted(c.etypes[(hs, hd)] & rel_types))
            out.append(P(f"Related-party transfers: {g['amount'].sum():,.0f} in {len(g)} txns {c.nm(hs)} → {c.nm(hd)} ({why})",
                         "high", [s, d, hs, hd], g["evidence_id"].unique().tolist(), g["t"].min()))
    return out

@detector("corporate")
def document_anomalies(c):
    return [P(f"Document anomaly [{a['evidence_id']}]: {a['statement']}", "high", [canon_node(a.get("about"))] if a.get("about") else [],
              [a["evidence_id"]], a.get("time")) for a in DB.assertions.find({"kind": "fact", "category": "document_anomaly"})]

# ---------------- digital ----------------
@detector("digital")
def shared_digital_identity(c):
    out = []
    for nid, n in c.nodes.items():
        if n["type"] in ("device", "ip", "email", "handle", "account", "domain"):
            users = [x for x in (c.G.neighbors(nid) if nid in c.G else []) if x in c.people or str(x).startswith("phone:")]
            if len(users) >= 2:
                out.append(P(f"{n['type'].upper()} {n['label']} is shared by {', '.join(c.nm(u) for u in users)}",
                             "high", [nid, *users], n["evidence"]))
    return out

@detector("digital")
def created_together(c):
    items = [(k, to_ts(v["attrs"].get("created_at"))) for k, v in c.nodes.items()
             if v["type"] in ("account", "handle", "email", "domain", "organization") and v["attrs"].get("created_at")]
    items = [(k, t) for k, t in items if t is not None]
    out = []
    for (a, ta), (b, tb) in combinations(items, 2):
        if abs(ta - tb) <= pd.Timedelta(days=1):
            out.append(P(f"{c.nm(a)} and {c.nm(b)} were created within a day of each other ({ta:%Y-%m-%d})", "medium", [a, b], [], ta))
    return out

# ---------------- statements / evidence quality ----------------
@detector("statements")
def threats_and_admissions(c):
    return [P(f"{'Threat' if a['category'] == 'threat' else 'Admission'} [{a['evidence_id']}]: {a['statement']}", "high",
              [x for x in (canon_node(a.get("about")), canon_node(a.get("claimed_by"))) if x], [a["evidence_id"]], a.get("time"))
            for a in DB.assertions.find({"kind": "fact", "category": {"$in": ["threat", "admission"]}})]

@detector("evidence_quality")
def single_source_links(c):
    weak = [e for e in c.edges if e["sources"] == ["gemini"] and len(e["evidence"]) == 1 and e["confidence"] < 0.7]
    if not weak:
        return []
    return [P(f"{len(weak)} AI-derived links rest on a single piece of evidence with low confidence — corroborate before relying on them: "
              + "; ".join(f"{c.nm(e['src'])} {e['type']} {c.nm(e['dst'])} [{e['evidence'][0]}]" for e in weak[:15]), "low",
              [x for e in weak[:15] for x in (e["src"], e["dst"])], [e["evidence"][0] for e in weak[:15]])]

@detector("evidence_quality")
def unconfirmed_identities(c):
    out = []
    n_faces = DB.persons.count_documents({"status": "unidentified", "merged_into": None})
    auto_v = list(DB.voices.find({"link_source": "auto_face_match"}))
    pend = DB.merge_candidates.count_documents({"status": "pending"})
    if n_faces:
        out.append(P(f"{n_faces} faces are still unidentified", "low"))
    if auto_v:
        out.append(P(f"{len(auto_v)} voice ↔ person links were made automatically from video and are not investigator-confirmed: "
                     + ", ".join(f"{v['_id']}→{display_name(v['person_id'])}" for v in auto_v[:10]), "low",
                     [canon_node(v["person_id"]) for v in auto_v[:10]]))
    if pend:
        out.append(P(f"{pend} possible duplicate people/companies await a decision (labelling cell)", "low"))
    return out

def detect_patterns():
    require_case()
    c = Ctx()
    found = []
    for name, group, f in DETECTORS:
        try:
            res = f(c) or []
        except Exception as ex:
            print(f"  detector {name} failed: {ex!r}")
            continue
        for r in res:
            r["nodes"] = [x for x in r["nodes"] if x]
            found.append({"kind": name, "group": group, "source": "detector", **r})
    DB.patterns.delete_many({"source": "detector"})
    if found:
        DB.patterns.insert_many(found)
    print(f"Patterns: {len(found)} found by {len(DETECTORS)} detectors · " +
          ", ".join(f"{k}: {v}" for k, v in Counter(p_["group"] for p_ in found).most_common()))
    return found

detect_patterns()
# %%
# @title 17. STEP 6 — Unified evidence timeline (all sources, real clock times, gaps, key moments)
def _lbl(x):
    if x is None:
        return None
    return display_name(x) if str(x).startswith("P") else (DB.nodes.find_one({"_id": x}) or {}).get("label", x)

def build_timeline():
    require_case()
    items, ep = [], {}
    def who_of_phone(ph):
        if ph not in ep:
            ep[ph] = find_person(phone=ph) or f"phone:{ph}"
        return ep[ph]
    def add(t, kind, what, who=(), where=None, evidence=(), source="", t_end=None, precision="exact", offset=None, conf=0.8):
        ts = to_ts(t) if not isinstance(t, pd.Timestamp) else t
        items.append({"t": ts.isoformat() if ts is not None else None, "t_end": to_iso(t_end), "kind": kind,
                      "what": (what or "")[:300], "who": [canon_node(w) for w in who if w], "where": canon_node(where) if where else None,
                      "evidence": [e for e in evidence if e], "source": source, "precision": precision, "offset": offset,
                      "confidence": conf, "anchor": False})
    for a in DB.assertions.find({"kind": "event"}):
        add(a.get("time"), "event", a.get("description"), a.get("participants") or [], a.get("location"), [a["evidence_id"]],
            "gemini", a.get("end_time"), a.get("time_precision") or "approx", a.get("video_offset"))
    for a in DB.assertions.find({"kind": "fact", "time": {"$ne": None}}):
        add(a["time"], a.get("category") or "fact", a.get("statement"), [a.get("about"), a.get("claimed_by")], None,
            [a["evidence_id"]], "gemini", conf=a.get("confidence", 0.5))
    for c in DB.calls.find({"time": {"$ne": None}}):
        add(c["time"], "call", f"call {c['a']} → {c['b']}" + (f" ({c['duration']:.0f}s)" if c.get("duration") else ""),
            [who_of_phone(c["a"]), who_of_phone(c["b"])], node_id("location", c["cell"]) if c.get("cell") else None,
            [c["evidence_id"]], "call_log", precision="exact" if c.get("cell") is None else "exact (tower)")
    for m in DB.messages.find({"time": {"$ne": None}}):
        add(m["time"], m["channel"], (m.get("subject") + ": " if m.get("subject") else "") + (m.get("text") or "")[:200],
            [m.get("sender"), *[r for r in m.get("recipients") or [] if not str(r).startswith("group:")]], None,
            [m["evidence_id"]], m["channel"])
    holders = {e["dst"]: e["src"] for e in DB.edges.find({"type": "HOLDS_ACCOUNT"})}
    for t in DB.transactions.find():
        add(t["time"], "payment", f"{t['amount']:,.0f} {_lbl(t['src']) or 'cash'} → {_lbl(t['dst']) or 'cash'} {t.get('mode') or ''}",
            [holders.get(t["src"]), holders.get(t["dst"])], None, [t["evidence_id"]], "statement")
    for e in DB.evidence.find({"kind": {"$in": ["image", "video", "audio"]}}):
        st = evidence_start(e["_id"])
        locs = [a["node"] for a in DB.assertions.find({"evidence_id": e["_id"], "kind": "entity", "type": "location"})]
        if st is not None:
            add(st, "recording", f"{e['kind']} {e['orig_name']} recorded ({e.get('time_source')})", people_in(e["_id"]),
                locs[0] if locs else None, [e["_id"]], e.get("time_source") or "", precision="exact")
        for pid in people_in(e["_id"]):
            ts = sorted(s["t"] for s in DB.sightings.find({"evidence_id": e["_id"], "person_id": pid}))
            if ts:
                add(abs_time(e["_id"], ts[0]), "seen", f"{display_name(pid)} on camera {mmss(ts[0])}–{mmss(ts[-1])} in {e['_id']}",
                    [pid], locs[0] if locs else None, [e["_id"]], "face_match", abs_time(e["_id"], ts[-1]),
                    "exact" if st is not None else "relative", f"{mmss(ts[0])}")
        for u in DB.utterances.find({"evidence_id": e["_id"], "voice_id": {"$ne": None}}):
            v = DB.voices.find_one({"_id": u["voice_id"]})
            if v and v.get("person_id"):
                add(abs_time(e["_id"], u["start"]), "spoke", f"“{u['text'][:160]}”", [v["person_id"]], None, [e["_id"]],
                    f"voice ({v.get('link_source')})", precision="exact" if st is not None else "relative", offset=mmss(u["start"]))
    s_, e_ = incident_window()
    c = case_ctx()
    if s_ is not None:
        add(s_, "incident", f"INCIDENT START — {c.get('title')}", [], node_id("location", c["incident_location"]) if c.get("incident_location") else None,
            [], "case_context", e_)
    # key moments: incident, events with focus people inside the window, high-severity timed patterns
    focus = [p["_id"] for p in DB.persons.find({"is_suspect": True, "merged_into": None})]
    for it in items:
        t = to_ts(it["t"])
        in_win = s_ is not None and t is not None and s_ - pd.Timedelta(hours=6) <= t <= e_ + pd.Timedelta(hours=6)
        if it["kind"] == "incident" or (in_win and it["kind"] in ("event", "seen", "payment", "alibi", "claim") and set(it["who"]) & set(focus)):
            it["anchor"] = True
    for p_ in DB.patterns.find({"severity": "high", "time": {"$ne": None}}):
        add(p_["time"], "pattern", p_["description"], [n for n in p_.get("nodes", []) if str(n).startswith("P")], None,
            p_.get("evidence", []), "detector:" + p_["kind"])
        items[-1]["anchor"] = True
    # unaccounted gaps for suspects around the incident
    DB.patterns.delete_many({"source": "timeline"})
    gaps = []
    if s_ is not None:
        w0, w1 = s_ - pd.Timedelta(hours=24), e_ + pd.Timedelta(hours=24)
        for pid in focus:
            ts = sorted(t for t in (to_ts(it["t"]) for it in items if pid in it["who"] and it["kind"] not in ("gap", "pattern")) if t is not None and w0 <= t <= w1)
            pts = [w0] + ts + [w1]
            for a, b in zip(pts, pts[1:]):
                if (b - a) >= pd.Timedelta(hours=TIMELINE_GAP_HOURS):
                    overlaps = a <= e_ and b >= s_
                    gaps.append({"t": a.isoformat(), "t_end": b.isoformat(), "kind": "gap", "who": [pid],
                                 "what": f"No evidence of {display_name(pid)}'s activity for {(b - a).total_seconds() / 3600:.1f}h"
                                         + (" — overlaps the incident window" if overlaps else ""),
                                 "where": None, "evidence": [], "source": "timeline", "precision": "exact", "offset": None,
                                 "confidence": 1.0, "anchor": overlaps})
                    if overlaps:
                        DB.patterns.insert_one({"kind": "unaccounted_gap", "group": "timeline", "source": "timeline", "severity": "high",
                                                "description": gaps[-1]["what"] + f" ({a:%Y-%m-%d %H:%M} → {b:%Y-%m-%d %H:%M})",
                                                "nodes": [pid], "evidence": [], "time": a.isoformat()})
    DB.timeline.delete_many({})
    if items or gaps:
        DB.timeline.insert_many(items + gaps)
    print(f"Timeline: {len(items)} items ({sum(1 for i in items if i['t'])} with clock time), {len(gaps)} gaps, "
          f"{sum(1 for i in items + gaps if i['anchor'])} key moments")

def timeline_df():
    df_ = pd.DataFrame(list(DB.timeline.find({}, {"_id": 0})))
    if df_.empty:
        return df_
    df_["ts"] = pd.to_datetime(df_["t"], errors="coerce")
    df_["who_names"] = df_["who"].map(lambda w: ", ".join(_lbl(x) or "" for x in w))
    df_["where_name"] = df_["where"].map(_lbl)
    df_["evidence_s"] = df_["evidence"].map(lambda e: ", ".join(e))
    df_["when"] = df_["t"].fillna(df_["evidence_s"] + " @" + df_["offset"].fillna("?"))
    return df_.sort_values(["ts", "evidence_s"], na_position="last").reset_index(drop=True)

build_timeline()
# %%
# @title 18. STEP 7 — Verify edges · check statements & alibis · write notes · analyst review (Gemini)
def verify_edges(batch=60):
    """Gemini checks every AI-derived edge strictly against its own quotes/details → supported / weak / contradicted."""
    edges = list(DB.edges.find({"sources": "gemini", "verdict": None}))
    for i in range(0, len(edges), batch):
        part = [{"id": e["_id"], "src": _lbl(e["src"]), "type": e["type"], "dst": _lbl(e["dst"]), "evidence": e["evidence"],
                 "details": e["details"][:3], "quotes": e["quotes"][:3]} for e in edges[i:i + batch]]
        res = gemini([f"{case_brief()}\n\nVerify each knowledge-graph edge strictly against its own details/quotes. "
                      "verdict: supported | weak | contradicted. Return JSON {\"results\": [{\"id\", \"verdict\", \"reason\"}]}\n"
                      + json.dumps(part, ensure_ascii=False)], model=GEMINI_REASON_MODEL)
        for r in res.get("results", []):
            DB.edges.update_one({"_id": r.get("id")}, {"$set": {"verdict": r.get("verdict"), "verdict_reason": r.get("reason")}})

def _person_timeline(pid, around=None, hours=12, limit=60):
    q = {"who": pid}
    rows_ = list(DB.timeline.find(q, {"_id": 0}).sort("t", 1))
    if around is not None:
        rows_ = [r for r in rows_ if r["t"] and abs(to_ts(r["t"]) - around) <= pd.Timedelta(hours=hours)] or rows_
    return [f"{r['t'] or r.get('offset')} [{r['kind']}] {r['what'][:160]} @{_lbl(r['where']) or '-'} {r['evidence']}" for r in rows_[:limit]]

def analyze_statements():
    """Contradictions between people, alibi vs evidence, changing stories, uncorroborated claims."""
    claims = list(DB.assertions.find({"kind": "fact", "category": {"$in": ["claim", "alibi", "statement", "admission"]}}))
    DB.patterns.delete_many({"source": "statements"})
    if not claims:
        return []
    by = defaultdict(list)
    for a in claims:
        by[canon_node(a.get("claimed_by") or a.get("about")) or "unknown"].append(a)
    found = []
    for pid, cl in by.items():
        about_them = [a for a in claims if canon_node(a.get("about")) == pid and canon_node(a.get("claimed_by")) != pid]
        t0 = next((to_ts(a["time"]) for a in cl if a.get("time")), None)
        ctx = {"person": f"{pid} {_lbl(pid)}",
               "their_statements": [f"[{a['evidence_id']}] {a.get('time') or ''} ({a['category']}) {a['statement']}" for a in cl][:40],
               "what_others_say_about_them": [f"[{a['evidence_id']}] {_lbl(a.get('claimed_by'))}: {a['statement']}" for a in about_them][:30],
               "evidence_timeline": _person_timeline(pid, t0) if str(pid).startswith("P") else []}
        res = gemini([f"{case_brief()}\n\nCheck this person's statements against the evidence timeline and other people's statements. "
                      "Return JSON {\"findings\": [{\"type\": \"contradiction|alibi_conflict|story_change|uncorroborated|corroborated\", "
                      "\"description\", \"evidence\": [ids], \"severity\": \"high|medium|low\"}]}. Only findings the data supports.\n"
                      + json.dumps(ctx, ensure_ascii=False, default=str)], model=GEMINI_REASON_MODEL)
        for f in res.get("findings", []):
            found.append({"kind": f.get("type"), "group": "statements", "source": "statements", "severity": f.get("severity", "medium"),
                          "description": f"{_lbl(pid)}: {f.get('description')}", "nodes": [pid], "evidence": f.get("evidence", []),
                          "time": None})
    if found:
        DB.patterns.insert_many(found)
    print(f"Statements: {len(found)} findings across {len(by)} people")
    return found

def node_context(nid):
    n = DB.nodes.find_one({"_id": nid})
    edges = list(DB.edges.find({"$or": [{"src": nid}, {"dst": nid}]}))
    lines = [f"NODE {nid} [{n['type']}] {n['label']} attrs={json.dumps({k: v for k, v in n['attrs'].items() if k != 'face'}, default=str)[:800]}"]
    for e in sorted(edges, key=lambda e: -e["count"])[:70]:
        lines.append(f"- {_lbl(e['src'])} -{e['type']}-> {_lbl(e['dst'])} x{e['count']}"
                     + (f" amount={e['amount_total']:,.0f}" if e.get("amount_total") else "")
                     + f" conf={e['confidence']} verdict={e.get('verdict')} time={e.get('first_time')}..{e.get('last_time')} "
                       f"ev={e['evidence'][:8]} details={e['details'][:2]} quotes={e['quotes'][:2]}")
    lines += [f"- FACT [{f['evidence_id']}] {f.get('time') or ''} ({f.get('category')}) {f['statement']}"
              for f in DB.assertions.find({"kind": "fact", "$or": [{"about": nid}, {"claimed_by": nid}]}).limit(60)]
    lines += [f"- PATTERN ({p_['severity']}) {p_['description']}" for p_ in DB.patterns.find({"nodes": nid}).limit(30)]
    if nid.startswith("P"):
        lines += ["- TIMELINE " + t for t in _person_timeline(nid, limit=50)]
        for v in DB.voices.find({"person_id": nid}):
            q = [f"[{u['evidence_id']} {mmss(u['start'])}] {u['text']}" for u in DB.utterances.find({"voice_id": v["_id"]}).limit(15)]
            lines.append(f"- VOICE {v['_id']} ({v.get('link_source')}) said: " + " | ".join(q))
    return "\n".join(lines)

NOTE_TYPES = ["person", "organization", "account", "vehicle", "location", "phone", "device", "email", "handle", "ip", "domain", "weapon", "drug"]

def build_notes(min_degree=1):
    for n in DB.nodes.find({"type": {"$in": NOTE_TYPES}, "degree": {"$gte": min_degree}}):
        if n["type"] != "person" and n.get("degree", 0) < 2 and len(n.get("evidence", [])) < 2:
            continue                                         # only notable non-person nodes
        ctx = node_context(n["_id"])
        h = hashlib.sha1(ctx.encode()).hexdigest()
        if n.get("note_hash") == h:
            continue                                         # unchanged since last build → keep note
        note = gemini([f"{case_brief()}\n\nWrite concise investigator notes (markdown) for this graph node: identity & identifiers, "
                       "role in the case, timeline of involvement, connections (strongest first, with amounts/counts), patterns "
                       "flagged, statements vs evidence, key evidence. Cite evidence ids like [E3] for every claim. End with "
                       f"'Open questions'. Do not speculate beyond the data.\n\n{ctx}"], model=GEMINI_REASON_MODEL, as_json=False)
        DB.nodes.update_one({"_id": n["_id"]}, {"$set": {"note": note, "note_hash": h}})
        print("  note ✓", n["_id"], n["label"])
    DB.persons.update_many({}, {"$set": {"dirty": False}})

def synthesize_patterns_and_gaps():
    prof = case_profile()
    pats = sorted(DB.patterns.find({"source": {"$ne": "analyst"}}, {"_id": 0}), key=lambda p_: -SEV.get(p_.get("severity"), 1))
    roster = [f"{n['_id']} {n['label']} [{n['type']}] deg={n['degree']} ev={n['evidence'][:8]} status={n['attrs'].get('status')}"
              for n in DB.nodes.find({"type": {"$ne": "event"}}).sort("degree", -1).limit(150)]
    edges = [f"{_lbl(e['src'])} -{e['type']}-> {_lbl(e['dst'])} x{e['count']}" + (f" {e['amount_total']:,.0f}" if e.get("amount_total") else "")
             + f" {e.get('first_time')} ev={e['evidence'][:5]} verdict={e.get('verdict')}" for e in DB.edges.find().sort("count", -1).limit(300)]
    tl = timeline_df()
    key = tl[tl["anchor"]] if not tl.empty else tl
    tl_txt = key[["when", "kind", "who_names", "what", "evidence_s"]].head(150).to_csv(index=False) if len(key) else "none"
    det_gaps = [f"{DB.persons.count_documents({'status': 'unidentified', 'merged_into': None})} faces still unidentified",
                f"{DB.voices.count_documents({'person_id': None})} voices not linked to anyone",
                f"unowned numbers: {[p['_id'] for p in DB.phones.find({'person_id': None}).limit(15)]}",
                f"suspects without phone: {[p['name'] for p in DB.persons.find({'is_suspect': True, 'phones': []})]}",
                f"suspects without face: {[p['name'] for p in DB.persons.find({'is_suspect': True}) if not DB.faces.find_one({'person_id': p['_id']})]}",
                f"evidence with no recording time (timeline cannot place it): {[e['_id'] for e in DB.evidence.find({'kind': {'$in': ['video', 'audio', 'image']}, 'start_time': None})]}",
                f"failed evidence: {[e['_id'] for e in DB.evidence.find({'error': {'$ne': None}})]}"]
    res = gemini([f"{case_brief()}\n\nCASE-TYPE CHECKLIST: {prof['checklist']}\n\nNODES:\n" + "\n".join(roster) + "\n\nEDGES:\n" + "\n".join(edges) +
                  f"\n\nKEY MOMENTS (timeline):\n{tl_txt}\n\nDETECTED PATTERNS (most severe first):\n" +
                  "\n".join(f"- ({p_['severity']}/{p_['group']}) {p_['description']} {p_.get('evidence', [])}" for p_ in pats[:200]) +
                  "\n\nDATA GAPS:\n" + "\n".join(det_gaps) +
                  "\n\nAs lead analyst return JSON {\"checklist\": [{\"question\", \"answer\", \"evidence\": [ids], \"confidence\": \"high|medium|low\"}],"
                  " \"patterns\": [{\"description\", \"nodes\": [ids], \"evidence\": [ids], \"significance\", \"severity\": \"high|medium|low\"}],"
                  " \"hypotheses\": [{\"hypothesis\", \"supporting\": [ids], \"against\": [ids], \"test\": \"what would confirm/refute it\"}],"
                  " \"gaps\": [{\"missing\", \"why_it_matters\", \"how_to_get_it\", \"priority\": \"high|medium|low\"}],"
                  " \"case_summary\": \"markdown summary with [E#] citations\"}. Only claims supported by the data; "
                  "patterns must ADD to the detected ones (combinations, motives, sequences), not repeat them."],
                 model=GEMINI_REASON_MODEL)
    DB.patterns.delete_many({"source": "analyst"})
    for p_ in res.get("patterns", []):
        DB.patterns.insert_one({**p_, "kind": "analyst", "group": "analyst", "source": "analyst", "severity": p_.get("severity", "medium")})
    DB.gaps.delete_many({})
    if res.get("gaps"):
        DB.gaps.insert_many([{**g, "created_at": now()} for g in res["gaps"]])
    save_case_context({"case_summary": res.get("case_summary"), "checklist": res.get("checklist", []),
                       "hypotheses": res.get("hypotheses", []), "summary_at": now()})
    return res

verify_edges()
analyze_statements()
build_notes()
analysis = synthesize_patterns_and_gaps()
save_case()
print("Done: verified edges, statement checks, notes, analyst review stored in MongoDB.")
# %% [markdown]
# ## 📊 Outputs: knowledge graph · evidence timeline · patterns · gaps · notes
# Each view has filters — re-draw as often as you like (nothing is recomputed).

# %%
# @title 19. Knowledge graph (interactive, with filters)
from pyvis.network import Network

# 8 categorical slots in fixed order + shape as secondary encoding; labels always visible
NODE_STYLE = {
    "suspect":        ("#ec4647", "star"),
    "person":         ("#257de0", "dot"),
    "unidentified":   ("#f2a600", "triangle"),
    "organization":   ("#6a4ce2", "hexagon"),
    "money":          ("#008a17", "square"),
    "contact id":     ("#00b894", "diamond"),
    "place / vehicle": ("#f47230", "triangleDown"),
    "event":          ("#ee7fac", "box"),
    "other":          ("#9c9c9c", "ellipse"),
}
TYPE_BUCKET = {"organization": "organization", "account": "money", "phone": "contact id", "email": "contact id",
               "handle": "contact id", "group": "contact id", "location": "place / vehicle", "vehicle": "place / vehicle",
               "event": "event"}

def style_for(n):
    if n["type"] == "person":
        if n["attrs"].get("is_suspect"):
            return NODE_STYLE["suspect"]
        return NODE_STYLE["person"] if n["attrs"].get("status") == "identified" else NODE_STYLE["unidentified"]
    color, shape = NODE_STYLE[TYPE_BUCKET.get(n["type"], "other")]
    return color, ("square" if n["type"] == "vehicle" else shape)

def show_graph(groups=None, hide_types=(), min_confidence=0.0, focus=None, depth=2, include_events=False,
               hide_weak=False, height="780px"):
    require_case()
    edges = [e for e in DB.edges.find({"confidence": {"$gte": min_confidence}})
             if (groups is None or e["group"] in groups) and not (hide_weak and e.get("verdict") in ("weak", "contradicted"))]
    nodes = {n["_id"]: n for n in DB.nodes.find()
             if n["type"] not in hide_types and (include_events or n["type"] != "event")}
    edges = [e for e in edges if e["src"] in nodes and e["dst"] in nodes]
    if focus:
        G = nx.Graph([(e["src"], e["dst"]) for e in edges])
        keep = set(nx.ego_graph(G, focus, radius=depth)) if focus in G else {focus}
        nodes = {k: v for k, v in nodes.items() if k in keep}
        edges = [e for e in edges if e["src"] in keep and e["dst"] in keep]
    linked = {x for e in edges for x in (e["src"], e["dst"])}
    net = Network(height=height, width="100%", directed=True, notebook=True, cdn_resources="in_line", bgcolor="#ffffff")
    net.barnes_hut(spring_length=150)
    for nid, n in nodes.items():
        if nid not in linked and n["type"] != "person":
            continue
        color, shape = style_for(n)
        pats = [p_["description"] for p_ in DB.patterns.find({"nodes": nid, "severity": "high"}).limit(5)]
        tip = (f"{n['type']} · {nid}\nevidence: {', '.join(n['evidence'][:12])}\n"
               + ("\nHIGH-SEVERITY PATTERNS:\n- " + "\n- ".join(p_[:160] for p_ in pats) + "\n" if pats else "")
               + "\n" + (n.get("note") or "")[:900])
        net.add_node(nid, label=html.escape(str(n["label"]))[:40], title=html.escape(tip), color=color, shape=shape,
                     size=12 + min(30, 3 * n.get("degree", 0)), font={"color": "#191919"},
                     borderWidth=4 if pats else 1)
    for e in edges:
        dashed = e.get("verdict") in ("weak", "contradicted")
        tip = (f"{e['type']} ({e['group']}) ×{e['count']}" + (f" · amount {e['amount_total']:,.0f}" if e.get("amount_total") else "")
               + f" · confidence {e['confidence']} · {e.get('verdict') or 'unverified'}\n"
               f"{e.get('first_time') or ''} → {e.get('last_time') or ''}\nsources: {', '.join(e['sources'])}\n"
               f"evidence: {', '.join(e['evidence'][:12])}\n" + "\n".join(e["details"][:3]) + ("\n“" + e["quotes"][0][:200] + "”" if e["quotes"] else ""))
        lbl = e["type"] + (f" {e['amount_total']:,.0f}" if e.get("amount_total") else "") + (f" ×{e['count']}" if e["count"] > 1 else "")
        net.add_edge(e["src"], e["dst"], label=lbl, title=html.escape(tip), width=1 + min(6, e["count"] ** 0.5),
                     dashes=dashed, arrows="to" if e["directed"] else "", color="#9c9c9c", font={"size": 9, "color": "#666666"})
    path = OUT_DIR / "knowledge_graph.html"
    net.save_graph(str(path))
    legend = " · ".join(f"<span style='color:{c}'>■</span> {k} ({s})" for k, (c, s) in NODE_STYLE.items())
    display(HTML(f"<div style='font:13px sans-serif;color:#191919'>{legend}<br>thick border = has high-severity pattern · "
                 f"dashed edge = weak/contradicted · edge label = relation, amount, count · hover for evidence & notes</div>"))
    display(HTML(path.read_text()))
    print(f"{len(nodes)} nodes · {len(edges)} edges · saved: {path}")

def graph_ui():
    require_case()
    grp = W.SelectMultiple(options=list(RELATION_GROUPS), value=tuple(RELATION_GROUPS), description="Relations", rows=10)
    hide = W.SelectMultiple(options=sorted(ENTITY_TYPES), value=(), description="Hide types", rows=10)
    conf = W.FloatSlider(value=0.0, min=0, max=0.95, step=0.05, description="Min confidence")
    people = [("— whole graph —", None)] + [(f"{n['label']} ({n['_id']})", n["_id"]) for n in DB.nodes.find().sort("degree", -1).limit(300)]
    focus, depth = W.Dropdown(options=people, description="Focus on"), W.IntSlider(value=2, min=1, max=4, description="Hops")
    ev, weak = W.Checkbox(value=False, description="Show events"), W.Checkbox(value=False, description="Hide weak / contradicted")
    btn, out = W.Button(description="Draw graph", button_style="primary", icon="project-diagram"), W.Output()
    def draw(_=None):
        with out:
            out.clear_output()
            show_graph(set(grp.value), set(hide.value), conf.value, focus.value, depth.value, ev.value, weak.value)
    btn.on_click(draw)
    display(W.VBox([W.HBox([grp, hide]), W.HBox([conf, focus, depth]), W.HBox([ev, weak, btn]), out]))
    draw()

graph_ui()
# %%
# @title 20. Evidence timeline (filters · key moments · unaccounted gaps · incident window)
import plotly.graph_objects as go

def show_timeline(people=None, kinds=None, start=None, end=None, only_anchors=False, max_points=4000):
    require_case()
    tl = timeline_df()
    if tl.empty:
        print("No timeline entries yet."); return
    sel = tl.copy()
    if people:
        sel = sel[sel["who"].map(lambda w: bool(set(w) & set(people)))]
    if kinds:
        sel = sel[sel["kind"].isin(kinds)]
    if start:
        sel = sel[sel["ts"].isna() | (sel["ts"] >= to_ts(start))]
    if end:
        sel = sel[sel["ts"].isna() | (sel["ts"] <= to_ts(end))]
    if only_anchors:
        sel = sel[sel["anchor"]]
    display(sel[["when", "kind", "who_names", "what", "where_name", "evidence_s", "precision", "source"]]
            .rename(columns={"who_names": "who", "where_name": "where", "evidence_s": "evidence"}).head(500))
    dated = sel.dropna(subset=["ts"]).copy()
    if dated.empty:
        print("(nothing with a clock time in this selection — add recording times in the upload form)"); return
    dated["lane"] = dated["who"].map(lambda w: [_lbl(x) for x in w] or ["(no person)"])
    dated = dated.explode("lane").head(max_points)
    lanes = list(dict.fromkeys(dated.sort_values("ts")["lane"]))
    fig = go.Figure()
    s_, e_ = incident_window()
    if s_ is not None:
        fig.add_vrect(x0=s_, x1=e_, fillcolor="#efefef", line_width=0, layer="below")
        fig.add_trace(go.Scatter(x=[None], y=[None], mode="markers", marker=dict(size=12, color="#efefef", symbol="square"),
                                 name="Incident window"))
    gaps = dated[dated["kind"] == "gap"]
    for _, g in gaps.iterrows():
        fig.add_trace(go.Scatter(x=[g["ts"], pd.Timestamp(g["t_end"])], y=[g["lane"], g["lane"]], mode="lines",
                                 line=dict(color="#f2a600", width=6), name="Unaccounted gap", legendgroup="gap",
                                 showlegend=bool(_ == gaps.index[0]), hovertext=g["what"], hoverinfo="text"))
    pts = dated[dated["kind"] != "gap"]
    symbols = {"event": "circle", "seen": "square", "spoke": "diamond", "call": "triangle-up", "chat": "triangle-down",
               "email": "triangle-down", "payment": "star", "recording": "hexagon", "incident": "x", "pattern": "cross"}
    for anchor, name, color in ((False, "Evidence item", "#257de0"), (True, "Key moment", "#ec4647")):
        d = pts[pts["anchor"] == anchor]
        if len(d):
            fig.add_trace(go.Scatter(x=d["ts"], y=d["lane"], mode="markers", name=name,
                                     marker=dict(size=11 if anchor else 9, color=color, line=dict(width=2, color="#ffffff"),
                                                 symbol=[symbols.get(k, "circle") for k in d["kind"]]),
                                     hovertext=[f"{k} · {w}<br>{html.escape(t[:150])}<br>{ev}" for k, w, t, ev in
                                                zip(d["kind"], d["when"], d["what"], d["evidence_s"])], hoverinfo="text"))
    fig.update_layout(title="Evidence timeline by person (symbol = item kind: ● event ■ seen ◆ spoke ▲ call ▼ chat/email ★ payment)",
                      plot_bgcolor="#ffffff", paper_bgcolor="#ffffff", font_color="#191919", height=220 + 38 * len(lanes),
                      xaxis=dict(gridcolor="#efefef", title=None), yaxis=dict(gridcolor="#efefef", title=None,
                                                                              categoryorder="array", categoryarray=lanes[::-1]),
                      legend=dict(orientation="h", y=1.02, x=0))
    fig.show()
    sel.drop(columns=["ts"]).to_csv(OUT_DIR / "timeline.csv", index=False)

def timeline_ui():
    require_case()
    tl = timeline_df()
    kinds = sorted(tl["kind"].dropna().unique()) if not tl.empty else []
    people = [(f"{p.get('name') or 'Unidentified'} ({p['_id']})", p["_id"]) for p in DB.persons.find({"merged_into": None})]
    pw = W.SelectMultiple(options=people, description="People", rows=8)
    kw = W.SelectMultiple(options=kinds, value=tuple(k for k in kinds if k not in ("call",)), description="Kinds", rows=8)
    s_, e_ = incident_window()
    st = W.Text(description="From", value=(s_ - pd.Timedelta(days=2)).isoformat() if s_ is not None else "")
    en = W.Text(description="To", value=(e_ + pd.Timedelta(days=2)).isoformat() if e_ is not None else "")
    an = W.Checkbox(value=False, description="Key moments only")
    btn, out = W.Button(description="Show timeline", button_style="primary", icon="clock"), W.Output()
    def draw(_=None):
        with out:
            out.clear_output()
            show_timeline(list(pw.value) or None, list(kw.value) or None, st.value or None, en.value or None, an.value)
    btn.on_click(draw)
    display(W.VBox([W.HTML("<i>Calls are hidden by default (select ‘call’ in Kinds to add them)</i>"),
                    W.HBox([pw, kw]), W.HBox([st, en, an, btn]), out]))
    draw()

timeline_ui()
# %%
# @title 21. Patterns (by area, most severe first) · statement checks · missing information
pd.set_option("display.max_colwidth", 260)
GROUP_ORDER = ["analyst", "statements", "timeline", "financial", "corporate", "communication", "place_time", "network",
               "digital", "evidence_quality"]
pats = pd.DataFrame(list(DB.patterns.find({}, {"_id": 0})))
if pats.empty:
    print("No patterns yet.")
else:
    pats["sev"] = pats["severity"].map(SEV).fillna(1)
    pats["level"] = pats["severity"].str.upper()
    for g in sorted(pats["group"].unique(), key=lambda x: GROUP_ORDER.index(x) if x in GROUP_ORDER else 99):
        d = pats[pats["group"] == g].sort_values("sev", ascending=False)
        display(HTML(f"<h4>{html.escape(g.replace('_', ' ').title())} — {len(d)} finding(s)</h4>"))
        display(d[["level", "kind", "description", "evidence"]].head(60))
print("\nMISSING INFORMATION / NEXT STEPS")
display(pd.DataFrame(list(DB.gaps.find({}, {"_id": 0}))))
# %%
# @title 22. Notes: case summary · checklist answers · hypotheses · per-node notes
from IPython.display import Markdown
c = case_ctx()
display(Markdown("## Case summary\n" + (c.get("case_summary") or "_not built yet_")))
if c.get("checklist"):
    display(Markdown("## Case-type checklist\n" + "\n".join(
        f"- **{q.get('question')}** — {q.get('answer')} _(confidence {q.get('confidence')}, {', '.join(q.get('evidence', []))})_"
        for q in c["checklist"])))
if c.get("hypotheses"):
    display(Markdown("## Hypotheses to test\n" + "\n".join(
        f"- **{h.get('hypothesis')}** · for: {h.get('supporting')} · against: {h.get('against')} · test: {h.get('test')}"
        for h in c["hypotheses"])))
for n in DB.nodes.find({"note": {"$ne": None}}).sort("degree", -1):
    display(Markdown(f"---\n### {n['label']} ({n['_id']}, {n['type']})\n{n['note']}"))
# %%
# @title 23. Export report (markdown + timeline CSV + JSON snapshot on Drive)
def export_report():
    require_case()
    c = case_ctx()
    parts = [f"# {c.get('title')}\n\n**Case type:** {case_profile()['label']}  \n**Incident:** {c.get('incident_start') or '?'} → "
             f"{c.get('incident_end') or '?'} at {c.get('incident_location') or '?'}\n\n{c.get('summary')}\n\n"
             f"## Case summary\n{c.get('case_summary') or ''}\n"]
    if c.get("checklist"):
        parts.append("## Checklist\n" + "\n".join(f"- **{q.get('question')}** — {q.get('answer')} ({', '.join(q.get('evidence', []))})"
                                                for q in c["checklist"]))
    parts.append("\n## Evidence register (chain of custody)\n| id | file | type | sha256 | added | recorded | stage |\n|---|---|---|---|---|---|---|")
    parts += [f"| {e['_id']} | {e['orig_name']} | {e['kind']} | `{e['sha256'][:16]}…` | {e['added_at']} | {e.get('start_time') or ''} | {e['stage']} |"
              for e in DB.evidence.find()]
    parts.append("\n## Patterns (most severe first)")
    for p_ in sorted(DB.patterns.find(), key=lambda p_: -SEV.get(p_.get("severity"), 1)):
        parts.append(f"- **[{(p_.get('severity') or '').upper()}] {p_.get('group')}/{p_.get('kind')}**: {p_.get('description')} {p_.get('evidence', '')}")
    parts.append("\n## Key moments (timeline)")
    tl = timeline_df()
    if not tl.empty:
        parts += [f"- {r['when']} · {r['kind']} · {r['who_names']} · {r['what']} {r['evidence_s']}" for _, r in tl[tl["anchor"]].iterrows()]
        tl.drop(columns=["ts"]).to_csv(OUT_DIR / "timeline_full.csv", index=False)
    parts.append("\n## Gaps / next steps")
    parts += [f"- [{g.get('priority')}] **{g.get('missing')}** — {g.get('why_it_matters')} → {g.get('how_to_get_it')}" for g in DB.gaps.find()]
    parts.append("\n## Notes")
    parts += [f"\n### {n['label']} ({n['_id']})\n{n['note']}" for n in DB.nodes.find({"note": {"$ne": None}}).sort("degree", -1)]
    path = OUT_DIR / "case_report.md"
    path.write_text("\n".join(parts))
    export_case()
    print("Report:", path, "| timeline:", OUT_DIR / "timeline_full.csv", "| DB snapshot:", OUT_DIR / "db_snapshot.json")

export_report()
# %% [markdown]
# ## ➕ Add evidence later (iterative reconstruction)
# 1. Add new files with the form in cell 11 (or copy them into the inbox folder) and fill their details.
# 2. Run the cell below → only **new** evidence is processed.
# 3. If it reports unnamed faces or possible duplicates, run cell 13 (labelling), then run the last cell.
#
# The graph, money flows, patterns, timeline, statement checks, notes (only nodes whose information changed are rewritten) and gaps are rebuilt from the whole database.
#
# **Switch investigation:** pick another one in the form in cell 9 (or ‘New investigation’) and run the cells below it again — each case is its own MongoDB database.
# %%
# @title 24. Add new evidence → perception
ingest()
# %%
# @title 25. After labelling → understand + rebuild all knowledge
def rebuild_knowledge():
    understand_pending()
    build_graph()
    find_duplicate_candidates()
    verify_edges()
    detect_patterns()
    build_timeline()
    analyze_statements()
    build_notes()
    synthesize_patterns_and_gaps()
    export_report()

rebuild_knowledge()
graph_ui()
