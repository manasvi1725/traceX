
import json
import re
import time
import io

import pandas as pd
from PIL import Image
from google import genai
from google.genai import types

try:
    from .config import (
        GEMINI_API_KEY,
        GEMINI_MODEL,
    )
except ImportError:
    from config import (
        GEMINI_API_KEY,
        GEMINI_MODEL,
    )


# Gemini client is initialized only when first needed.
_gclient = None


def get_gemini_client():
    global _gclient

    if _gclient is None:
        if not GEMINI_API_KEY or GEMINI_API_KEY.startswith("YOUR_"):
            raise ValueError(
                "GEMINI_API_KEY is missing. Set it in your environment variables."
            )

        _gclient = genai.Client(api_key=GEMINI_API_KEY)

    return _gclient


def _parse_json(text):
    """Parse JSON returned by Gemini, including JSON wrapped in extra text."""
    try:
        return json.loads(text)
    except Exception:
        match = re.search(r"\{.*\}", text or "", re.S)
        return json.loads(match.group(0)) if match else {}


def gemini(
    parts,
    model=GEMINI_MODEL,
    as_json=True,
    temperature=0.1,
    retries=5,
):
    """Send content to Gemini with retries and optional JSON parsing."""

    config = types.GenerateContentConfig(
        temperature=temperature,
        response_mime_type="application/json" if as_json else "text/plain",
    )

    for i in range(retries):
        try:
            response = get_gemini_client().models.generate_content(
                model=model,
                contents=parts,
                config=config,
            )

            return (
                _parse_json(response.text)
                if as_json
                else (response.text or "")
            )

        except Exception as error:
            wait = 5 * (2 ** i)

            print(
                f"  Gemini error ({type(error).__name__}: "
                f"{str(error)[:120]}) — retry in {wait}s"
            )

            if i < retries - 1:
                time.sleep(wait)

    return {} if as_json else ""


def jpeg_bytes(img, max_side=2048):
    """Convert a PIL image into resized JPEG bytes."""
    img = img.copy()
    img.thumbnail((max_side, max_side))

    buffer = io.BytesIO()
    img.convert("RGB").save(buffer, "JPEG", quality=90)

    return buffer.getvalue()


def mmss(sec):
    """Convert seconds into MM:SS format."""
    sec = int(sec or 0)
    return f"{sec // 60:02d}:{sec % 60:02d}"


def to_iso(value):
    """Basic timestamp conversion. Use case_profiles.to_iso for case-local time."""
    if not value:
        return None

    timestamp = pd.to_datetime(
        str(value),
        errors="coerce",
        dayfirst=True,
    )

    return None if pd.isna(timestamp) else timestamp.isoformat()


def norm_name(name):
    """Normalize a person's name for matching."""
    return (
        re.sub(r"\s+", " ", str(name)).strip().lower()
        if name and str(name).strip()
        else None
    )


def chunks(text, size=12000, overlap=500):
    """Split long text into overlapping chunks."""
    text = text or ""

    if size <= 0 or overlap < 0 or overlap >= size:
        raise ValueError("Require size > 0 and 0 <= overlap < size.")

    return [
        text[i:i + size]
        for i in range(0, max(len(text), 1), size - overlap)
    ]
