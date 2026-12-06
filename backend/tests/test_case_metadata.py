import copy
import unittest

from fastapi import HTTPException
from pydantic import ValidationError

from backend.services.case_metadata import (
    CaseMetadataPatch,
    create_case_metadata,
    patch_case_metadata,
    read_case_metadata,
    soft_archive_case_metadata,
)


class FakeCollection:
    def __init__(self, document: dict | None = None) -> None:
        self.document = copy.deepcopy(document)
        self.last_filter = None

    def find_one(self, filter_: dict) -> dict | None:
        self.last_filter = filter_
        if self.document and all(self.document.get(key) == value for key, value in filter_.items()):
            return copy.deepcopy(self.document)
        return None

    def insert_one(self, document: dict) -> None:
        document["_id"] = "generated-mongo-id"
        self.document = copy.deepcopy(document)

    def find_one_and_update(
        self, filter_: dict, update: dict, return_document: object
    ) -> dict | None:
        self.last_filter = filter_
        if not self.document or any(
            self.document.get(key) != value for key, value in filter_.items()
        ):
            return None
        self.document.update(update["$set"])
        return copy.deepcopy(self.document)


def metadata_document() -> dict:
    return {
        "investigator_id": "user_123",
        "case_id": "case_123",
        "title": "Initial title",
        "location": "Delhi",
        "status": "Active",
        "lead_investigator": "Analyst",
        "activities": [],
        "graph_positions": {},
        "face_evidence_map": {},
        "correlation_review": {},
        "insight_review": {},
        "evidence_notes": {},
        "created_at": "2026-12-01T00:00:00+00:00",
        "updated_at": "2026-12-01T00:00:00+00:00",
        "archived_at": None,
    }


class CaseMetadataTests(unittest.TestCase):
    def test_create_omits_mongo_internal_id_from_response(self) -> None:
        collection = FakeCollection()

        created = create_case_metadata(
            collection,
            "user_123",
            "case_123",
            CaseMetadataPatch(title="New case"),
        )

        self.assertEqual(created.title, "New case")
        self.assertEqual(collection.document["_id"], "generated-mongo-id")
        self.assertNotIn("_id", created.model_dump())

    def test_patch_is_scoped_to_owner_and_case(self) -> None:
        collection = FakeCollection(metadata_document())

        updated = patch_case_metadata(
            collection,
            "user_123",
            "case_123",
            CaseMetadataPatch(title="Updated title"),
        )

        self.assertEqual(updated.title, "Updated title")
        self.assertEqual(
            collection.last_filter,
            {"investigator_id": "user_123", "case_id": "case_123"},
        )
        self.assertEqual(collection.document["investigator_id"], "user_123")

    def test_other_owner_cannot_read_case_metadata(self) -> None:
        collection = FakeCollection(metadata_document())

        with self.assertRaises(HTTPException) as raised:
            read_case_metadata(collection, "user_other", "case_123")

        self.assertEqual(raised.exception.status_code, 404)

    def test_face_evidence_map_rejects_noncanonical_ids(self) -> None:
        with self.assertRaises(ValidationError):
            CaseMetadataPatch(face_evidence_map={"face-1": "evidence-1"})

    def test_soft_archive_retains_metadata_record(self) -> None:
        collection = FakeCollection(metadata_document())

        archived = soft_archive_case_metadata(collection, "user_123", "case_123")

        self.assertIsNotNone(archived.archived_at)
        self.assertIsNotNone(collection.document)
        self.assertEqual(collection.document["case_id"], "case_123")


if __name__ == "__main__":
    unittest.main()
