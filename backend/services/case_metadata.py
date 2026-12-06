import re
from datetime import datetime, timezone
from typing import Literal

from fastapi import HTTPException, status
from pydantic import BaseModel, ConfigDict, Field, field_validator
from pymongo import ReturnDocument
from pymongo.collection import Collection


class ActivityEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=128)
    case_id: str | None = Field(default=None, max_length=128)
    actor: str = Field(min_length=1, max_length=200)
    action: str = Field(min_length=1, max_length=500)
    target: str = Field(min_length=1, max_length=500)
    timestamp: str = Field(min_length=1, max_length=64)
    kind: Literal["upload", "analysis", "correlation", "verification", "case"]


class GraphPosition(BaseModel):
    model_config = ConfigDict(extra="forbid")

    x: float = Field(allow_inf_nan=False)
    y: float = Field(allow_inf_nan=False)


class CaseMetadataPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=200)
    location: str | None = Field(default=None, max_length=200)
    status: Literal["Active", "Under Review", "Urgent", "Closed"] | None = None
    lead_investigator: str | None = Field(default=None, max_length=200)
    activities: list[ActivityEntry] | None = None
    graph_positions: dict[str, GraphPosition] | None = None
    face_evidence_map: dict[str, str] | None = None
    correlation_review: dict[str, Literal["confirmed", "rejected"]] | None = None
    insight_review: dict[str, Literal["verified", "dismissed"]] | None = None
    evidence_notes: dict[str, str] | None = None

    @field_validator("face_evidence_map")
    @classmethod
    def validate_face_evidence_map(
        cls, value: dict[str, str] | None
    ) -> dict[str, str] | None:
        if value is not None and any(
            not re.fullmatch(r"F[0-9]+", face_id)
            or not re.fullmatch(r"E[0-9]+", evidence_id)
            for face_id, evidence_id in value.items()
        ):
            raise ValueError("face_evidence_map must map F# IDs to E# IDs")
        return value

    @field_validator("evidence_notes")
    @classmethod
    def validate_evidence_notes(
        cls, value: dict[str, str] | None
    ) -> dict[str, str] | None:
        if value is not None and any(
            not re.fullmatch(r"E[0-9]+", evidence_id)
            for evidence_id in value
        ):
            raise ValueError("evidence_notes keys must be E# IDs")
        if value is not None and any(len(note) > 4000 for note in value.values()):
            raise ValueError("evidence notes must be 4000 characters or fewer")
        return value


class CaseMetadata(CaseMetadataPatch):
    investigator_id: str
    case_id: str
    created_at: str
    updated_at: str
    archived_at: str | None = None


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def create_case_metadata(
    collection: Collection,
    investigator_id: str,
    case_id: str,
    fields: CaseMetadataPatch,
) -> CaseMetadata:
    now = _utc_now()
    document = {
        "investigator_id": investigator_id,
        "case_id": case_id,
        **fields.model_dump(mode="json", exclude_unset=True),
        "created_at": now,
        "updated_at": now,
        "archived_at": None,
    }
    collection.insert_one(document)
    document.pop("_id", None)
    return CaseMetadata.model_validate(document)


def read_case_metadata(
    collection: Collection, investigator_id: str, case_id: str
) -> CaseMetadata:
    document = collection.find_one(
        {"investigator_id": investigator_id, "case_id": case_id}
    )
    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Case metadata not found",
        )
    document.pop("_id", None)
    return CaseMetadata.model_validate(document)


def patch_case_metadata(
    collection: Collection,
    investigator_id: str,
    case_id: str,
    fields: CaseMetadataPatch,
) -> CaseMetadata:
    patch = fields.model_dump(mode="json", exclude_unset=True)
    if not patch:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="At least one metadata field is required",
        )

    document = collection.find_one_and_update(
        {"investigator_id": investigator_id, "case_id": case_id},
        {"$set": {**patch, "updated_at": _utc_now()}},
        return_document=ReturnDocument.AFTER,
    )
    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Case metadata not found",
        )
    document.pop("_id", None)
    return CaseMetadata.model_validate(document)


def soft_archive_case_metadata(
    collection: Collection, investigator_id: str, case_id: str
) -> CaseMetadata:
    now = _utc_now()
    document = collection.find_one_and_update(
        {"investigator_id": investigator_id, "case_id": case_id},
        {"$set": {"archived_at": now, "updated_at": now}},
        return_document=ReturnDocument.AFTER,
    )
    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Case metadata not found",
        )
    document.pop("_id", None)
    return CaseMetadata.model_validate(document)
