
from fastapi import FastAPI, UploadFile, File, HTTPException
from pathlib import Path
import logging
import shutil
import uuid
import os
import httpx

# Logging configuration
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s"
)

logger = logging.getLogger(__name__)

# Application setup
app = FastAPI(
    title="TraceX API",
    description="AI-powered Evidence Intelligence Pipeline",
    version="1.0.0"
)

# Upload directory
BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED_EXTENSIONS = {
    ".jpg", ".jpeg", ".png",
    ".mp4", ".avi", ".mov",
    ".wav", ".mp3", ".pdf"
}


@app.get("/")
def home():
    return {
        "message": "TraceX Backend is running!",
        "status": "online"
    }


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.post("/upload")
async def upload_file(file: UploadFile = File(...)):

    extension = Path(file.filename or "").suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file format"
        )

    file_id = str(uuid.uuid4())
    saved_filename = f"{file_id}{extension}"
    file_path = UPLOAD_DIR / saved_filename

    try:
        with file_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        logger.info("File uploaded successfully: %s", saved_filename)

        return {
            "message": "File uploaded successfully",
            "file_id": file_id,
            "filename": file.filename,
            "status": "uploaded"
        }

    except Exception:
        logger.exception("File upload failed")
        raise HTTPException(
            status_code=500,
            detail="File upload failed"
        )

    finally:
        await file.close()

MODEL_SERVICE_URL = os.getenv(
    "MODEL_SERVICE_URL",
    "http://127.0.0.1:8001"
).rstrip("/")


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