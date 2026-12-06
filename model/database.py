
import os
import json
import uuid
import time
import logging
import datetime as dt
import subprocess
import base64

from pathlib import Path
from pymongo import MongoClient, ReturnDocument, ASCENDING
from bson import json_util

import config
from config import MONGO_URI, slug


# ==================================================
# PATH CONFIGURATION
# ==================================================

ROOT = Path(
    getattr(
        config,
        "ROOT",
        getattr(config, "BASE_DIR", Path(__file__).resolve().parent)
    )
)

OUT_DIR = Path(
    getattr(config, "OUT_DIR", None) or ROOT / "outputs"
)

ROOT.mkdir(parents=True, exist_ok=True)
OUT_DIR.mkdir(parents=True, exist_ok=True)


# ==================================================
# MONGODB CONNECTION
# ==================================================

if not MONGO_URI or MONGO_URI.startswith("YOUR_"):
    raise ValueError(
        "MONGO_URI is missing. Set your MongoDB Atlas connection string."
    )

mongo = MongoClient(
    MONGO_URI,
    serverSelectionTimeoutMS=15000
)

mongo.admin.command("ping")

REGISTRY = mongo["evidence_registry"]["investigations"]


# ==================================================
# COLLECTIONS
# ==================================================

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


# ==================================================
# ACTIVE INVESTIGATION STATE
# ==================================================

INVESTIGATOR_ID = None
CASE_ID = None

DB = None
DB_NAME = None

CASE_DIR = None
INBOX_DIR = None
EVIDENCE_DIR = None
FACES_DIR = None
VOICES_DIR = None


# ==================================================
# CASE-SAFE ID HANDLING
# ==================================================

def _case_prefix(case_id):
    """Create a stable internal namespace for a case."""

    encoded = base64.urlsafe_b64encode(
        str(case_id).encode("utf-8")
    ).decode("ascii").rstrip("=")

    return f"__case_{encoded}__"


def _encode_id(value, case_id):
    """
    Convert a logical MongoDB _id into a case-specific
    physical MongoDB _id.

    Existing modules continue seeing their original IDs.
    """

    prefix = _case_prefix(case_id)

    raw = json_util.dumps(value)

    encoded = base64.urlsafe_b64encode(
        raw.encode("utf-8")
    ).decode("ascii").rstrip("=")

    return prefix + encoded


def _decode_id(value, case_id):
    """Convert an internal MongoDB _id back to its logical ID."""

    if not isinstance(value, str):
        return value

    prefix = _case_prefix(case_id)

    if not value.startswith(prefix):
        return value

    encoded = value[len(prefix):]

    padding = "=" * (-len(encoded) % 4)

    raw = base64.urlsafe_b64decode(
        encoded + padding
    ).decode("utf-8")

    return json_util.loads(raw)


def _transform_filter(value, case_id):
    """
    Transform _id filters recursively.

    Supports:
    - Direct _id matches
    - $in / $nin
    - $or / $and
    - Nested MongoDB query conditions
    """

    if isinstance(value, list):
        return [
            _transform_filter(item, case_id)
            for item in value
        ]

    if not isinstance(value, dict):
        return value

    result = {}

    for key, item in value.items():

        if key == "_id":

            if isinstance(item, dict):

                transformed = {}

                for operator, operand in item.items():

                    if operator in ("$in", "$nin", "$all"):
                        transformed[operator] = [
                            _encode_id(x, case_id)
                            for x in operand
                        ]

                    elif operator in ("$eq", "$ne"):
                        transformed[operator] = (
                            _encode_id(operand, case_id)
                        )

                    else:
                        transformed[operator] = operand

                result[key] = transformed

            else:
                result[key] = _encode_id(item, case_id)

        elif key.startswith("$"):
            result[key] = _transform_filter(item, case_id)

        else:
            result[key] = item

    return result


def _decode_document(document, case_id):
    """Restore the original logical _id in returned documents."""

    if document is None:
        return None

    document = dict(document)

    if "_id" in document:
        document["_id"] = _decode_id(
            document["_id"],
            case_id
        )

    return document


def _prepare_document(document, investigator, case_id):
    """Attach case metadata and namespace the document ID."""

    document = dict(document)

    document["investigator_id"] = investigator
    document["case_id"] = case_id

    if "_id" in document:
        document["_id"] = _encode_id(
            document["_id"],
            case_id
        )

    return document


def _prepare_update(update, investigator, case_id):
    """Add case metadata automatically when an upsert inserts."""

    if isinstance(update, list):
        raise NotImplementedError(
            "Aggregation-pipeline updates are not supported "
            "by the case adapter."
        )

    update = dict(update)

    set_on_insert = dict(
        update.get("$setOnInsert", {})
    )

    set_on_insert["investigator_id"] = investigator
    set_on_insert["case_id"] = case_id

    update["$setOnInsert"] = set_on_insert

    return update


# ==================================================
# CURSOR ADAPTER
# ==================================================

class CaseCursor:

    def __init__(self, cursor, case_id):
        self.cursor = cursor
        self.case_id = case_id

    def __iter__(self):
        for document in self.cursor:
            yield _decode_document(
                document,
                self.case_id
            )

    def __next__(self):
        return _decode_document(
            next(self.cursor),
            self.case_id
        )

    def __getattr__(self, name):
        result = getattr(self.cursor, name)

        if callable(result):

            def wrapper(*args, **kwargs):
                returned = result(*args, **kwargs)

                if returned is self.cursor:
                    return self

                return returned

            return wrapper

        return result


# ==================================================
# CASE-AWARE COLLECTION ADAPTER
# ==================================================

class CaseCollection:

    def __init__(self, collection, investigator, case_id):
        self.collection = collection
        self.investigator = investigator
        self.case_id = case_id

    def _scope(self, query=None):

        query = _transform_filter(
            query or {},
            self.case_id
        )

        query["case_id"] = self.case_id

        return query

    def find(self, filter=None, *args, **kwargs):

        cursor = self.collection.find(
            self._scope(filter),
            *args,
            **kwargs
        )

        return CaseCursor(cursor, self.case_id)

    def find_one(self, filter=None, *args, **kwargs):

        result = self.collection.find_one(
            self._scope(filter),
            *args,
            **kwargs
        )

        return _decode_document(
            result,
            self.case_id
        )

    def insert_one(self, document, **kwargs):

        document = _prepare_document(
            document,
            self.investigator,
            self.case_id
        )

        return self.collection.insert_one(
            document,
            **kwargs
        )

    def insert_many(self, documents, **kwargs):

        documents = [
            _prepare_document(
                document,
                self.investigator,
                self.case_id
            )
            for document in documents
        ]

        return self.collection.insert_many(
            documents,
            **kwargs
        )

    def update_one(
        self,
        filter,
        update,
        upsert=False,
        **kwargs
    ):

        return self.collection.update_one(
            self._scope(filter),
            _prepare_update(
                update,
                self.investigator,
                self.case_id
            ),
            upsert=upsert,
            **kwargs
        )

    def update_many(
        self,
        filter,
        update,
        upsert=False,
        **kwargs
    ):

        return self.collection.update_many(
            self._scope(filter),
            _prepare_update(
                update,
                self.investigator,
                self.case_id
            ),
            upsert=upsert,
            **kwargs
        )

    def replace_one(
        self,
        filter,
        replacement,
        upsert=False,
        **kwargs
    ):

        replacement = _prepare_document(
            replacement,
            self.investigator,
            self.case_id
        )

        return self.collection.replace_one(
            self._scope(filter),
            replacement,
            upsert=upsert,
            **kwargs
        )

    def delete_one(self, filter, **kwargs):

        return self.collection.delete_one(
            self._scope(filter),
            **kwargs
        )

    def delete_many(self, filter, **kwargs):

        return self.collection.delete_many(
            self._scope(filter),
            **kwargs
        )

    def distinct(self, key, filter=None, **kwargs):

        values = self.collection.distinct(
            key,
            self._scope(filter),
            **kwargs
        )

        if key == "_id":
            return [
                _decode_id(value, self.case_id)
                for value in values
            ]

        return values

    def count_documents(self, filter, **kwargs):

        return self.collection.count_documents(
            self._scope(filter),
            **kwargs
        )

    def aggregate(self, pipeline, **kwargs):
        """
        Automatically restrict aggregation to the active case.

        $out and $merge are blocked because they can write
        outside the normal case-aware collection interface.
        """

        pipeline = list(pipeline)

        if any(
            "$out" in stage or "$merge" in stage
            for stage in pipeline
        ):
            raise NotImplementedError(
                "$out and $merge are disabled in the case adapter."
            )

        match = {
            "$match": {
                "case_id": self.case_id
            }
        }

        if pipeline and "$geoNear" in pipeline[0]:
            raise NotImplementedError(
                "Case filtering with $geoNear needs a custom pipeline."
            )

        if pipeline and "$match" in pipeline[0]:

            first_match = pipeline[0]["$match"]

            pipeline[0] = {
                "$match": {
                    "$and": [
                        first_match,
                        {"case_id": self.case_id}
                    ]
                }
            }

        else:
            pipeline.insert(0, match)

        return self.collection.aggregate(
            pipeline,
            **kwargs
        )

    def find_one_and_update(
        self,
        filter,
        update,
        **kwargs
    ):

        if kwargs.get("upsert"):
            update = _prepare_update(
                update,
                self.investigator,
                self.case_id
            )

        result = self.collection.find_one_and_update(
            self._scope(filter),
            update,
            **kwargs
        )

        return _decode_document(
            result,
            self.case_id
        )

    def find_one_and_delete(self, filter, **kwargs):

        result = self.collection.find_one_and_delete(
            self._scope(filter),
            **kwargs
        )

        return _decode_document(
            result,
            self.case_id
        )

    def find_one_and_replace(
        self,
        filter,
        replacement,
        **kwargs
    ):

        replacement = _prepare_document(
            replacement,
            self.investigator,
            self.case_id
        )

        result = self.collection.find_one_and_replace(
            self._scope(filter),
            replacement,
            **kwargs
        )

        return _decode_document(
            result,
            self.case_id
        )

    def create_index(self, keys, **kwargs):

        return self.collection.create_index(
            keys,
            **kwargs
        )

    def __getattr__(self, name):
        return getattr(self.collection, name)


# ==================================================
# CASE-AWARE DATABASE ADAPTER
# ==================================================

class CaseDatabase:

    def __init__(self, database, investigator, case_id):

        self.database = database
        self.investigator = investigator
        self.case_id = case_id

        self._collections = {}

    def __getitem__(self, collection_name):

        if collection_name not in self._collections:

            self._collections[collection_name] = CaseCollection(
                self.database[collection_name],
                self.investigator,
                self.case_id
            )

        return self._collections[collection_name]

    def __getattr__(self, name):

        if name.startswith("_"):
            raise AttributeError(name)

        return self[name]


# ==================================================
# DATABASE NAME
# ==================================================

def db_name_for(investigator, case_id=None):
    """
    One database per investigator.

    All cases belonging to that investigator share
    the same MongoDB database.
    """

    return f"investigator_{slug(investigator, 40)}"


# ==================================================
# CASE ID GENERATION
# ==================================================

def new_case_id(title):

    return (
        f"{dt.date.today():%Y%m%d}_"
        f"{slug(title, 12)}_"
        f"{uuid.uuid4().hex[:4]}"
    )


# ==================================================
# ACTIVE CASE VALIDATION
# ==================================================

def require_case():

    if DB is None or CASE_ID is None:
        raise RuntimeError(
            "No investigation open. "
            "Use open_investigation() first."
        )


# ==================================================
# CASE EXPORT
# ==================================================

def export_case(path=None):

    require_case()

    path = Path(
        path or OUT_DIR / "db_snapshot.json"
    )

    path.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    snapshot = {}

    for collection in COLLECTIONS:

        snapshot[collection] = list(
            DB[collection].find({})
        )

    path.write_text(
        json_util.dumps(snapshot),
        encoding="utf-8"
    )

    return path


# ==================================================
# CASE IMPORT
# ==================================================

def import_case(path=None):

    require_case()

    path = Path(
        path or OUT_DIR / "db_snapshot.json"
    )

    if not path.exists():
        return False

    snapshot = json_util.loads(
        path.read_text(encoding="utf-8")
    )

    for collection, documents in snapshot.items():

        if collection not in COLLECTIONS:
            continue

        DB[collection].delete_many({})

        if documents:
            DB[collection].insert_many(documents)

    return True


# ==================================================
# OPEN INVESTIGATION
# ==================================================

def open_investigation(investigator, case_id, title=None):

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

    investigator = str(investigator).strip()
    case_id = str(case_id).strip()

    if not investigator or not case_id:
        raise ValueError(
            "investigator and case_id are required."
        )

    INVESTIGATOR_ID = investigator
    CASE_ID = case_id

    # Local folders remain separate for every case.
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

    for directory in (
        INBOX_DIR,
        EVIDENCE_DIR,
        FACES_DIR,
        VOICES_DIR,
        OUT_DIR,
        CASE_DIR / "known_photos"
    ):
        directory.mkdir(
            parents=True,
            exist_ok=True
        )

    # One shared MongoDB database per investigator.
    DB_NAME = db_name_for(investigator)

    raw_database = mongo[DB_NAME]

    # Existing modules continue using db.DB.
    DB = CaseDatabase(
        raw_database,
        investigator,
        case_id
    )

    # --------------------------------------------------
    # DATABASE INDEXES
    # --------------------------------------------------

    # SHA256 must be unique only within an individual case.
    
    # SHA256 must be unique only within a case,
    # and only when a valid SHA256 string exists.
    index_name = "case_id_1_sha256_1"
    expected_filter = {"sha256": {"$type": "string"}}

    existing_index = DB.evidence.index_information().get(index_name)

    if (
        existing_index
        and existing_index.get("partialFilterExpression") != expected_filter
    ):
        DB.evidence.drop_index(index_name)

    DB.evidence.create_index(
        [
            ("case_id", ASCENDING),
            ("sha256", ASCENDING)
        ],
        unique=True,
        partialFilterExpression=expected_filter
    )


    DB.persons.create_index("aliases_norm")

    DB.faces.create_index([
        ("person_id", ASCENDING),
        ("evidence_id", ASCENDING)
    ])

    DB.sightings.create_index("evidence_id")
    DB.utterances.create_index("evidence_id")
    DB.assertions.create_index("evidence_id")

    DB.calls.create_index([
        ("a", ASCENDING),
        ("b", ASCENDING)
    ])

    DB.messages.create_index("evidence_id")

    DB.transactions.create_index([
        ("src", ASCENDING),
        ("dst", ASCENDING)
    ])

    DB.identifiers.create_index("person_id")
    DB.timeline.create_index("t")

    # --------------------------------------------------
    # CASE METADATA
    # --------------------------------------------------

    case_file = CASE_DIR / "case.json"

    previous = (
        json.loads(
            case_file.read_text(encoding="utf-8")
        )
        if case_file.exists()
        else {}
    )

    meta = {
        "investigator": investigator,
        "investigator_id": investigator,
        "case_id": case_id,
        "db": DB_NAME,
        "title": title or previous.get("title") or case_id,
        "created_at": previous.get("created_at") or now()
    }

    case_file.write_text(
        json.dumps(meta, indent=2),
        encoding="utf-8"
    )

    # Every investigator/case combination has its own registry entry.
    registry_id = (
        f"{slug(investigator, 40)}::{slug(case_id, 40)}"
    )

    REGISTRY.update_one(
        {"_id": registry_id},
        {
            "$set": meta,
            "$setOnInsert": {
                "registry_id": registry_id
            }
        },
        upsert=True
    )

    print(
        f"Investigation open: {meta['title']} "
        f"(case {case_id}, database {DB_NAME})"
    )

    print("Evidence inbox:", INBOX_DIR)


# ==================================================
# LIST INVESTIGATIONS
# ==================================================

def list_investigations(investigator):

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


# ==================================================
# DATABASE UTILITIES
# ==================================================

def now():

    return dt.datetime.now(
        dt.timezone.utc
    ).isoformat(timespec="seconds")


def next_id(prefix):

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


# ==================================================
# CONNECTION STATUS
# ==================================================

print("MongoDB connected successfully.")
