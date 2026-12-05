
import os
import json
import uuid
import time
import logging
import datetime as dt
import subprocess

from pathlib import Path
from pymongo import MongoClient, ReturnDocument, ASCENDING
from bson import json_util

from config import MONGO_URI, slug


# --------------------------------------------------
# PATH CONFIGURATION
# --------------------------------------------------

# Use ROOT from config.py if available; otherwise use BASE_DIR.
import config

ROOT = Path(
    getattr(config, "ROOT", getattr(config, "BASE_DIR", Path(__file__).resolve().parent))
)

OUT_DIR = Path(
    getattr(config, "OUT_DIR", None) or ROOT / "outputs"
)

ROOT.mkdir(parents=True, exist_ok=True)
OUT_DIR.mkdir(parents=True, exist_ok=True)


# --------------------------------------------------
# MONGODB CONFIGURATION
# --------------------------------------------------

# Atlas connection is required.
if not MONGO_URI or MONGO_URI.startswith("YOUR_"):
    raise ValueError(
        "MONGO_URI is missing. Set your MongoDB Atlas connection string."
    )

LOCAL_MONGO = False
MONGO_URI_EFFECTIVE = MONGO_URI

# Connect to MongoDB
mongo = MongoClient(
    MONGO_URI_EFFECTIVE,
    serverSelectionTimeoutMS=15000
)

# Verify connection
mongo.admin.command("ping")


# Investigation registry
REGISTRY = mongo["evidence_registry"]["investigations"]


# --------------------------------------------------
# COLLECTIONS
# --------------------------------------------------

COLLECTIONS = [
    "case",
    "counters",
    "evidence",
    "persons",
    "phones",
    "identifiers",
    "faces",
    "sightings",
    "voices",
    "utterances",
    "calls",
    "messages",
    "transactions",
    "accounts",
    "documents",
    "assertions",
    "node_alias",
    "merge_candidates",
    "nodes",
    "edges",
    "patterns",
    "gaps",
    "timeline"
]


# --------------------------------------------------
# ACTIVE INVESTIGATION STATE
# --------------------------------------------------

INVESTIGATOR_ID = None
CASE_ID = None
DB = None
DB_NAME = None

CASE_DIR = None
INBOX_DIR = None
EVIDENCE_DIR = None
FACES_DIR = None
VOICES_DIR = None


# --------------------------------------------------
# CASE EXPORT / IMPORT
# --------------------------------------------------

def export_case(path=None):
    """
    Snapshot every collection of the current investigation.

    This preserves the original snapshot functionality.
    """

    require_case()

    path = Path(path or OUT_DIR / "db_snapshot.json")
    path.parent.mkdir(parents=True, exist_ok=True)

    snap = {
        collection: list(DB[collection].find())
        for collection in COLLECTIONS
    }

    path.write_text(
        json_util.dumps(snap),
        encoding="utf-8"
    )

    return path


def import_case(path=None):
    """
    Restore an investigation from a JSON snapshot.
    """

    require_case()

    path = Path(path or OUT_DIR / "db_snapshot.json")

    if not path.exists():
        return False

    snap = json_util.loads(
        path.read_text(encoding="utf-8")
    )

    for collection, docs in snap.items():

        DB[collection].delete_many({})

        if docs:
            DB[collection].insert_many(docs)

    return True


# --------------------------------------------------
# INVESTIGATION DATABASE MANAGEMENT
# --------------------------------------------------

def db_name_for(investigator, case_id):
    """
    Generate a separate MongoDB database name
    for each investigator and investigation.
    """

    return (
        f"inv_{slug(investigator, 18)}_"
        f"{slug(case_id, 24)}"
    )


def new_case_id(title):
    """
    Generate a unique investigation ID.
    """

    return (
        f"{dt.date.today():%Y%m%d}_"
        f"{slug(title, 12)}_"
        f"{uuid.uuid4().hex[:4]}"
    )


def require_case():
    """
    Ensure an investigation is currently open.
    """

    if DB is None:
        raise RuntimeError(
            "No investigation open. "
            "Use open_investigation() to open or create one."
        )


def open_investigation(investigator, case_id, title=None):
    """
    Switch every later step to this investigation.

    Each investigation gets:
    - Its own MongoDB database
    - Its own case directory
    - Its own evidence inbox
    - Its own evidence, face and voice folders
    """

    global INVESTIGATOR_ID
    global CASE_ID
    global DB
    global DB_NAME
    global CASE_DIR
    global INBOX_DIR
    global EVIDENCE_DIR
    global FACES_DIR
    global VOICES_DIR
    global OUT_DIR

    INVESTIGATOR_ID = investigator
    CASE_ID = case_id

    CASE_DIR = (
        ROOT
        / slug(investigator)
        / slug(case_id, 40)
    )

    INBOX_DIR = CASE_DIR / "inbox"
    EVIDENCE_DIR = CASE_DIR / "evidence"
    FACES_DIR = CASE_DIR / "faces"
    VOICES_DIR = CASE_DIR / "voices"
    OUT_DIR = CASE_DIR / "outputs"

    # Create investigation directories.
    for directory in (
        INBOX_DIR,
        EVIDENCE_DIR,
        FACES_DIR,
        VOICES_DIR,
        OUT_DIR,
        CASE_DIR / "known_photos"
    ):
        directory.mkdir(parents=True, exist_ok=True)

    # Select the investigation-specific database.
    DB_NAME = db_name_for(investigator, case_id)

    DB = mongo[DB_NAME]
   

    # --------------------------------------------------
    # DATABASE INDEXES
    # --------------------------------------------------

    DB.evidence.create_index(
        "sha256",
        unique=True
    )

    DB.persons.create_index(
        "aliases_norm"
    )

    DB.faces.create_index([
        ("person_id", ASCENDING),
        ("evidence_id", ASCENDING)
    ])

    DB.sightings.create_index(
        "evidence_id"
    )

    DB.utterances.create_index(
        "evidence_id"
    )

    DB.assertions.create_index(
        "evidence_id"
    )

    DB.calls.create_index([
        ("a", ASCENDING),
        ("b", ASCENDING)
    ])

    DB.messages.create_index(
        "evidence_id"
    )

    DB.transactions.create_index([
        ("src", ASCENDING),
        ("dst", ASCENDING)
    ])

    DB.identifiers.create_index(
        "person_id"
    )

    DB.timeline.create_index(
        "t"
    )

    # --------------------------------------------------
    # CASE METADATA
    # --------------------------------------------------

    meta = {
        "investigator": investigator,
        "case_id": case_id,
        "db": DB_NAME
    }

    case_file = CASE_DIR / "case.json"

    prev = (
        json.loads(case_file.read_text(encoding="utf-8"))
        if case_file.exists()
        else {}
    )

    meta["title"] = (
        title
        or prev.get("title")
        or case_id
    )

    meta["created_at"] = (
        prev.get("created_at")
        or now()
    )

    case_file.write_text(
        json.dumps(meta, indent=1),
        encoding="utf-8"
    )

    # Update the central investigation registry.
    REGISTRY.update_one(
        {"_id": DB_NAME},
        {"$set": meta},
        upsert=True
    )

    print(
        f"Investigation open: {meta['title']} "
        f"(case {case_id}, database {DB_NAME})"
    )

    print("Evidence inbox:", INBOX_DIR)


# --------------------------------------------------
# LIST INVESTIGATIONS
# --------------------------------------------------

def list_investigations(investigator):
    """
    Get investigations from:
    1. MongoDB registry
    2. Existing case folders

    This preserves the original fallback that allows
    cases to be found after local MongoDB restarts.
    """

    found = {
        record["case_id"]: record
        for record in REGISTRY.find({
            "investigator": investigator
        })
    }

    investigator_dir = ROOT / slug(investigator)

    if investigator_dir.exists():

        for case_file in investigator_dir.glob("*/case.json"):

            meta = json.loads(
                case_file.read_text(encoding="utf-8")
            )

            if meta.get("investigator") == investigator:
                found.setdefault(
                    meta["case_id"],
                    meta
                )

    return sorted(
        found.values(),
        key=lambda record: str(
            record.get("created_at")
        ),
        reverse=True
    )


# --------------------------------------------------
# DATABASE UTILITIES
# --------------------------------------------------
def now():
    """Return the current timezone-aware UTC timestamp."""

    return dt.datetime.now(
        dt.timezone.utc
    ).isoformat(timespec="seconds")


def next_id(prefix):
    """
    Generate sequential IDs using MongoDB counters.
    """

    require_case()

    counter = DB.counters.find_one_and_update(
        {"_id": prefix},
        {"$inc": {"n": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER
    )

    return f"{prefix}{counter['n']}"


def save_case():
    if DB is not None:
        export_case()


# --------------------------------------------------
# CONNECTION STATUS
# --------------------------------------------------

print("MongoDB connected successfully.")
