import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, status
from pymongo.collection import Collection
from pymongo.errors import PyMongoError

from ..services.auth import AuthenticatedUser, require_authenticated_user
from ..services.case_metadata import (
    CaseMetadata,
    CaseMetadataPatch,
    patch_case_metadata,
    read_case_metadata,
)
from ..services.mongo import get_case_metadata_collection

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/cases", tags=["case metadata"])


@router.get("/{case_id}/metadata", response_model=CaseMetadata)
def get_metadata(
    case_id: Annotated[str, Path(min_length=1, max_length=128)],
    user: Annotated[AuthenticatedUser, Depends(require_authenticated_user)],
    collection: Annotated[Collection, Depends(get_case_metadata_collection)],
) -> CaseMetadata:
    try:
        return read_case_metadata(collection, user.subject, case_id)
    except PyMongoError:
        logger.exception("Could not read case metadata")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Application metadata storage is unavailable",
        )


@router.patch("/{case_id}/metadata", response_model=CaseMetadata)
def update_metadata(
    case_id: Annotated[str, Path(min_length=1, max_length=128)],
    fields: CaseMetadataPatch,
    user: Annotated[AuthenticatedUser, Depends(require_authenticated_user)],
    collection: Annotated[Collection, Depends(get_case_metadata_collection)],
) -> CaseMetadata:
    try:
        return patch_case_metadata(collection, user.subject, case_id, fields)
    except PyMongoError:
        logger.exception("Could not update case metadata")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Application metadata storage is unavailable",
        )
