import asyncio
import logging
import os
from pathlib import Path
from typing import Annotated

import httpx

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from dotenv import load_dotenv

from .routes.metadata import router as metadata_router
from .services.auth import AuthenticatedUser, require_authenticated_user

load_dotenv(Path(__file__).resolve().parent / ".env")
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

# --------------------------------------------------
# LOGGING
# --------------------------------------------------

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s"
)

logger = logging.getLogger(__name__)


# --------------------------------------------------
# APPLICATION
# --------------------------------------------------

app = FastAPI(
    title="TraceX API",
    description="AI-powered Evidence Intelligence Pipeline",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.getenv("FRONTEND_ORIGINS", "http://localhost:5173").split(",")
        if origin.strip()
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(metadata_router)


# --------------------------------------------------
# MODEL SERVICE
# --------------------------------------------------

MODEL_SERVICE_URL = os.getenv(
    "MODEL_SERVICE_URL",
    "http://127.0.0.1:8001"
).rstrip("/")


# --------------------------------------------------
# REQUEST MODEL
# --------------------------------------------------

class InvestigationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    case_id: str = Field(min_length=1, max_length=128)
    title: str | None = Field(default=None, max_length=200)


model_operation_lock = asyncio.Lock()
active_investigation: tuple[str, str] | None = None


# --------------------------------------------------
# HEALTH CHECKS
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "message": "TraceX Backend is running!",
        "status": "online"
    }


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.get("/model-health")
async def check_model_connection():
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{MODEL_SERVICE_URL}/health"
            )
            response.raise_for_status()

            return {
                "backend": "healthy",
                "model": response.json(),
                "connection": "successful"
            }

    except httpx.HTTPError:
        raise HTTPException(
            status_code=503,
            detail="Could not connect to AI model service"
        )


# --------------------------------------------------
# INVESTIGATION MANAGEMENT
# --------------------------------------------------

@app.post("/investigations/open")
async def open_investigation(
    request: InvestigationRequest,
    user: Annotated[AuthenticatedUser, Depends(require_authenticated_user)],
):
    global active_investigation

    if not request.case_id.strip():
        raise HTTPException(status_code=400, detail="Case ID is required")

    try:
        async with model_operation_lock:
            async with httpx.AsyncClient(timeout=30) as client:
                response = await client.post(
                    f"{MODEL_SERVICE_URL}/investigations/open",
                    json={
                        "investigator_id": user.subject,
                        "case_id": request.case_id,
                        "title": request.title,
                    },
                )

                response.raise_for_status()
                active_investigation = (user.subject, request.case_id)
                return {
                    "status": "success",
                    "investigator_id": user.subject,
                    "case_id": request.case_id,
                }

    except httpx.HTTPStatusError as ex:
        raise HTTPException(
            status_code=ex.response.status_code,
            detail="Model service rejected the investigation request",
        )

    except httpx.HTTPError:
        logger.exception("Model service connection failed")
        raise HTTPException(
            status_code=503,
            detail="Could not open investigation through model service"
        )


@app.get("/investigations")
async def get_investigations(
    user: Annotated[AuthenticatedUser, Depends(require_authenticated_user)],
):
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(
                f"{MODEL_SERVICE_URL}/investigations",
                params={"investigator_id": user.subject},
            )
            response.raise_for_status()

        payload = response.json()
        if not isinstance(payload, dict):
            raise HTTPException(
                status_code=502,
                detail="Model service returned an invalid investigation response",
            )
        records = payload.get("investigations", [])
        if not isinstance(records, list):
            raise HTTPException(
                status_code=502,
                detail="Model service returned an invalid investigation list",
            )
        return {
            "status": payload.get("status", "success"),
            "investigations": [
                {
                    "case_id": record.get("case_id"),
                    "title": record.get("title"),
                    "created_at": record.get("created_at"),
                }
                for record in records
                if isinstance(record, dict)
            ],
        }

    except httpx.HTTPStatusError as ex:
        raise HTTPException(
            status_code=ex.response.status_code,
            detail="Model service rejected the investigation list request",
        )

    except httpx.HTTPError:
        logger.exception("Model service connection failed")
        raise HTTPException(
            status_code=503,
            detail="Could not retrieve investigations",
        )


# --------------------------------------------------
# EVIDENCE UPLOAD
# --------------------------------------------------

@app.post("/upload")
async def upload_file(
    user: Annotated[AuthenticatedUser, Depends(require_authenticated_user)],
    file: UploadFile = File(...),
):
    if active_investigation is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Open an investigation before uploading evidence",
        )
    if active_investigation[0] != user.subject:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The active investigation belongs to another user",
        )

    if not file.filename:
        raise HTTPException(
            status_code=400,
            detail="Filename is required"
        )

    try:
        content = await file.read()

        if not content:
            raise HTTPException(
                status_code=400,
                detail="Uploaded file is empty"
            )

        async with model_operation_lock:
            if active_investigation is None or active_investigation[0] != user.subject:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Open your investigation before uploading evidence",
                )
            async with httpx.AsyncClient(timeout=300) as client:
                response = await client.post(
                    f"{MODEL_SERVICE_URL}/evidence/upload",
                    files={
                        "file": (
                            file.filename,
                            content,
                            file.content_type or "application/octet-stream",
                        )
                    },
                )

                response.raise_for_status()

                result = response.json()

                logger.info("Evidence forwarded successfully")

                return {
                    "message": "Evidence uploaded successfully",
                    "filename": file.filename,
                    "status": "processed",
                    "model_result": result,
                }

    except HTTPException:
        raise

    except httpx.HTTPStatusError as ex:
        raise HTTPException(
            status_code=ex.response.status_code,
            detail=ex.response.text
        )

    except httpx.HTTPError:
        logger.exception("Evidence forwarding failed")
        raise HTTPException(
            status_code=503,
            detail="Could not forward evidence to model service"
        )

    except Exception:
        logger.exception("Upload failed")
        raise HTTPException(
            status_code=500,
            detail="Evidence upload failed"
        )

    finally:
        await file.close()


# --------------------------------------------------
# INVESTIGATION REBUILD
# --------------------------------------------------

@app.post("/investigations/rebuild")
async def rebuild_investigation(
    user: Annotated[AuthenticatedUser, Depends(require_authenticated_user)],
):
    if active_investigation is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Open an investigation before rebuilding",
        )
    if active_investigation[0] != user.subject:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The active investigation belongs to another user",
        )

    try:
        async with model_operation_lock:
            if active_investigation is None or active_investigation[0] != user.subject:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Open your investigation before rebuilding",
                )
            async with httpx.AsyncClient(timeout=600) as client:
                response = await client.post(
                    f"{MODEL_SERVICE_URL}/investigations/rebuild"
                )

                response.raise_for_status()
                return response.json()

    except httpx.HTTPStatusError as ex:
        raise HTTPException(
            status_code=ex.response.status_code,
            detail=ex.response.text
        )

    except httpx.HTTPError:
        logger.exception("Investigation rebuild request failed")
        raise HTTPException(
            status_code=503,
            detail="Could not rebuild investigation"
        )
