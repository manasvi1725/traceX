
import os
import re
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
# ============================================================
# TRACEX CONFIGURATION
# ============================================================

BASE_DIR = Path(__file__).resolve().parent

# ============================================================
# EXTERNAL SERVICES
# ============================================================

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
MONGO_URI = os.getenv("MONGO_URI")

# ============================================================
# STORAGE CONFIGURATION
# ============================================================

DATA_DIR = Path(
    os.getenv("TRACEX_DATA_DIR", str(BASE_DIR / "data"))
)

DATA_DIR.mkdir(parents=True, exist_ok=True)

# Root folder for all investigations
ROOT = Path(
    os.getenv("TRACEX_CASES_DIR", str(DATA_DIR / "investigations"))
)

ROOT.mkdir(parents=True, exist_ok=True)

# ============================================================
# AI MODEL CONFIGURATION
# ============================================================

GEMINI_MODEL = os.getenv(
    "GEMINI_MODEL", "gemini-2.5-flash"
)

GEMINI_REASON_MODEL = os.getenv(
    "GEMINI_REASON_MODEL", "gemini-2.5-pro"
)

LANGUAGE = os.getenv("LANGUAGE") or None

WHISPER_MODEL = os.getenv(
    "WHISPER_MODEL", "large-v3"
)

YOLO_MODEL = os.getenv(
    "YOLO_MODEL", "yolo11n.pt"
)

# ============================================================
# GENERAL SETTINGS
# ============================================================

DEFAULT_PHONE_REGION = "IN"
CASE_TIMEZONE = "Asia/Kolkata"

VIDEO_FRAME_EVERY_SEC = 2.0

# ============================================================
# FACE RECOGNITION SETTINGS
# ============================================================

FACE_MATCH_THRESHOLD = 0.60
FACE_MIN_PROB = 0.92

MAX_FACE_CROPS_PER_PERSON_PER_EVIDENCE = 3

# ============================================================
# VOICE RECOGNITION SETTINGS
# ============================================================

VOICE_MATCH_THRESHOLD = 0.55
MIN_UTTERANCE_SEC = 1.5

VOICE_LINK_MIN_VOTES = 2

# ============================================================
# IDENTITY MATCHING SETTINGS
# ============================================================

NAME_FUZZY_THRESHOLD = 88

# ============================================================
# PATTERN DETECTION SETTINGS
# ============================================================

LAYERING_WINDOW_HOURS = 48

MULE_MIN_SOURCES = 5
FANOUT_MIN_RECIPIENTS = 5

BURNER_MAX_DAYS = 14
SIM_SWITCH_MAX_GAP_DAYS = 3

# ============================================================
# TIMELINE SETTINGS
# ============================================================

TIMELINE_GAP_HOURS = 3

# ============================================================
# INVESTIGATION STATE
# ============================================================

INVESTIGATOR_ID = None
CASE_ID = None

DB = None
DB_NAME = None

CASE_DIR = None
INBOX_DIR = None
EVIDENCE_DIR = None
FACES_DIR = None
VOICES_DIR = None
OUT_DIR = None

# ============================================================
# UTILITY FUNCTIONS
# ============================================================

def slug(s, n=24):
    return re.sub(
        r"[^a-z0-9_]+",
        "_",
        str(s).lower()
    ).strip("_")[:n]


# ============================================================
# DEVICE CONFIGURATION
# ============================================================

def get_device():
    try:
        import torch
        return "cuda" if torch.cuda.is_available() else "cpu"
    except ImportError:
        return "cpu"


DEVICE = get_device()
