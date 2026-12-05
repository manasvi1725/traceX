
import sys
import uuid
import logging
from pathlib import Path

from fastapi import FastAPI, UploadFile, File, HTTPException
from pydantic import BaseModel

# Make model folder available to existing flat imports.
MODEL_DIR = Path(__file__).resolve().parent

if str(MODEL_DIR) not in sys.path:
    sys.path.insert(0, str(MODEL_DIR))

import database as db
from pipeline import ingest, rebuild_knowledge

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s"
)

logger = logging.getLogger(__name__)

app = FastAPI(
    title="TraceX AI Model Service",
    description="TraceX evidence processing and intelligence pipeline",
    version="1.0.0"
)


class InvestigationRequest(BaseModel):
    investigator_id: str
    case_id: str
    title: str | None = None


@app.get("/")
def home():
    return {
        "service": "TraceX AI Model",
        "status": "online"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "model"
    }


@app.post("/investigations/open")
def open_investigation(request: InvestigationRequest):
    try:
        investigator = request.investigator_id.strip()
        case_id = request.case_id.strip()

        if not investigator or not case_id:
            raise HTTPException(
                status_code=400,
                detail="Investigator ID and case ID are required."
            )

        db.open_investigation(
            investigator=investigator,
            case_id=case_id,
            title=request.title
        )

        return {
            "status": "success",
            "message": "Investigation opened successfully",
            "investigator_id": investigator,
            "case_id": case_id,
            "database": db.DB_NAME
        }

    except HTTPException:
        raise
    except Exception as ex:
        logger.exception("Could not open investigation")
        raise HTTPException(status_code=500, detail=str(ex))


@app.get("/investigations")
def get_investigations(investigator_id: str):
    try:
        records = db.list_investigations(investigator_id)

        return {
            "status": "success",
            "investigations": records
        }

    except Exception as ex:
        logger.exception("Could not list investigations")
        raise HTTPException(status_code=500, detail=str(ex))


@app.post("/evidence/upload")
async def upload_evidence(file: UploadFile = File(...)):
    db.require_case()

    if not file.filename:
        raise HTTPException(
            status_code=400,
            detail="Filename is required."
        )

    suffix = Path(file.filename).suffix.lower()

    if not suffix:
        raise HTTPException(
            status_code=400,
            detail="File extension is required."
        )

    file_id = uuid.uuid4().hex
    destination = db.INBOX_DIR / f"{file_id}{suffix}"

    try:
        db.INBOX_DIR.mkdir(parents=True, exist_ok=True)

        with destination.open("wb") as output:
            while True:
                chunk = await file.read(1024 * 1024)

                if not chunk:
                    break

                output.write(chunk)

        logger.info("Evidence received: %s", file.filename)

        ingest([destination])

        return {
            "status": "success",
            "message": "Evidence uploaded and perception triggered.",
            "file_id": file_id,
            "filename": file.filename
        }

    except Exception as ex:
        logger.exception("Evidence upload or processing failed")

        if destination.exists():
            destination.unlink()

        raise HTTPException(status_code=500, detail=str(ex))

    finally:
        await file.close()


@app.post("/investigations/rebuild")
def rebuild_investigation():
    db.require_case()

    try:
        rebuild_knowledge()

        return {
            "status": "success",
            "message": "Investigation rebuilt successfully",
            "case_id": db.CASE_ID
        }

    except Exception as ex:
        logger.exception("Investigation rebuild failed")
        raise HTTPException(status_code=500, detail=str(ex))
