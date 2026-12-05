import logging
import os

import httpx

from fastapi import FastAPI, UploadFile, File, HTTPException
from pydantic import BaseModel
from dotenv import load_dotenv
from pathlib import Path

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
    investigator_id: str
    case_id: str
    title: str | None = None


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
async def open_investigation(request: InvestigationRequest):
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                f"{MODEL_SERVICE_URL}/investigations/open",
                json=request.model_dump()
            )

            response.raise_for_status()
            return response.json()

    except httpx.HTTPStatusError as ex:
        raise HTTPException(
            status_code=ex.response.status_code,
            detail=ex.response.text
        )

    except httpx.HTTPError:
        logger.exception("Model service connection failed")
        raise HTTPException(
            status_code=503,
            detail="Could not open investigation through model service"
        )


@app.get("/investigations")
async def get_investigations(investigator_id: str):
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(
                f"{MODEL_SERVICE_URL}/investigations",
                params={"investigator_id": investigator_id}
            )

            response.raise_for_status()
            return response.json()

    except httpx.HTTPStatusError as ex:
        raise HTTPException(
            status_code=ex.response.status_code,
            detail=ex.response.text
        )

    except httpx.HTTPError:
        raise HTTPException(
            status_code=503,
            detail="Could not retrieve investigations"
        )


# --------------------------------------------------
# EVIDENCE UPLOAD
# --------------------------------------------------

@app.post("/upload")
async def upload_file(file: UploadFile = File(...)):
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

        async with httpx.AsyncClient(timeout=300) as client:
            response = await client.post(
                f"{MODEL_SERVICE_URL}/evidence/upload",
                files={
                    "file": (
                        file.filename,
                        content,
                        file.content_type or "application/octet-stream"
                    )
                }
            )

            response.raise_for_status()

            result = response.json()

            logger.info(
                "Evidence forwarded successfully: %s",
                file.filename
            )

            return {
                "message": "Evidence uploaded successfully",
                "filename": file.filename,
                "status": "processed",
                "model_result": result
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
async def rebuild_investigation():
    try:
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
