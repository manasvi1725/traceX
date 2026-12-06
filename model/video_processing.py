import subprocess
import json
import re

import cv2
import pandas as pd
from PIL import Image
from collections import Counter

import database as db

from config import VIDEO_FRAME_EVERY_SEC
from case_profiles import to_iso, to_ts

from audio_processing import (
    perceive_speech,
    collect_voice_face_votes,
)

from face_recognition import handle_faces
from object_detection import detect_objects

from identity_store import (
    store_identifiers,
    node_id,
    display_name,
)

from document_processing import (
    perceive_text,
    perceive_table,
    perceive_calllog,
    perceive_transactions,
    perceive_chat,
    perceive_email,
    perceive_audio,
)


def store_objects(eid, objects, frames=None):
    for name, n in objects.items():
        db.DB.assertions.insert_one({
            "evidence_id": eid,
            "kind": "object_detection",
            "value": name,
            "count": n,
            "frames": frames,
            "source": "yolo"
        })


def video_metadata_time(path):
    try:
        r = subprocess.run(
            [
                "ffprobe", "-v", "quiet",
                "-print_format", "json",
                "-show_format", str(path)
            ],
            capture_output=True,
            text=True,
            timeout=60
        )

        tags = (
            json.loads(r.stdout or "{}").get("format") or {}
        ).get("tags") or {}

        return to_iso(
            tags.get("com.apple.quicktime.creationdate")
            or tags.get("creation_time")
        )

    except Exception:
        return None


def image_exif(img):
    out = {}

    try:
        ex = img.getexif()

        t = ex.get_ifd(0x8769).get(36867) or ex.get(306)

        if t:
            out["taken_at"] = to_iso(
                re.sub(
                    r"^(\d{4}):(\d{2}):(\d{2})",
                    r"\1-\2-\3",
                    str(t)
                )
            )

        gps = ex.get_ifd(0x8825)

        if gps and 2 in gps and 4 in gps:
            dms = lambda v: (
                float(v[0]) +
                float(v[1]) / 60 +
                float(v[2]) / 3600
            )

            out["gps"] = [
                round(
                    dms(gps[2]) *
                    (-1 if gps.get(1) == "S" else 1),
                    6
                ),
                round(
                    dms(gps[4]) *
                    (-1 if gps.get(3) == "W" else 1),
                    6
                )
            ]

        if ex.get(272):
            out["camera"] = (
                f"{ex.get(271, '')} {ex.get(272)}".strip()
            )

    except Exception:
        pass

    return out


def evidence_start(eid):
    """Absolute start time of a recording/photo."""
    e = db.DB.evidence.find_one({"_id": eid}) or {}
    return to_ts(e.get("start_time"))


def abs_time(eid, offset_sec):
    st = evidence_start(eid)

    return (
        (st + pd.Timedelta(seconds=float(offset_sec))).isoformat()
        if st is not None and offset_sec is not None
        else None
    )


def offset_to_sec(off):
    if not off:
        return None

    parts = [
        float(x)
        for x in re.findall(r"\d+(?:\.\d+)?", str(off))
    ][-3:]

    sec = 0.0

    for p_ in parts:
        sec = sec * 60 + p_

    return sec


def perceive_video(eid, p):
    if not evidence_start(eid):
        t0 = video_metadata_time(p)

        if t0:
            db.DB.evidence.update_one(
                {"_id": eid},
                {
                    "$set": {
                        "start_time": t0,
                        "time_source": "file_metadata"
                    }
                }
            )

    cap = cv2.VideoCapture(str(p))

    if not cap.isOpened():
        cap.release()
        raise RuntimeError(f"Unable to open video: {p}")
    try:
        fps = cap.get(cv2.CAP_PROP_FPS) or 25

        step = max(
            1,
            int(round(fps * VIDEO_FRAME_EVERY_SEC))
        )

        objects, i, frames = Counter(), 0, 0

        while True:
            if not cap.grab():
                break

            if i % step == 0:
                ok, frame = cap.retrieve()

                if ok:
                    img = Image.fromarray(
                        cv2.cvtColor(
                            frame,
                            cv2.COLOR_BGR2RGB
                        )
                    )

                    objects.update(set(detect_objects(img)))

                    handle_faces(eid, img, t=i / fps)

                    frames += 1

            i += 1

    finally:
        cap.release()

    store_objects(eid, objects, frames)

    utts = perceive_speech(
        eid,
        p,
        "video audio transcript"
    )

    collect_voice_face_votes(eid, utts)

    store_identifiers(
        eid,
        "\n".join(u["text"] for u in utts)
    )

    people = sorted({
        s["person_id"]
        for s in db.DB.sightings.find({"evidence_id": eid})
    })

    print(
        f"  {eid}: {frames} frames, people {people}, "
        f"{len(utts)} utterances | start {evidence_start(eid)}"
    )

def perceive_image(eid, p):
    img = Image.open(p)
    ex = image_exif(img)

    upd = {"exif": ex}

    if ex.get("taken_at") and not evidence_start(eid):
        upd.update(
            start_time=ex["taken_at"],
            time_source="exif"
        )

    db.DB.evidence.update_one(
        {"_id": eid},
        {"$set": upd}
    )

    if ex.get("gps"):
        db.DB.assertions.insert_one({
            "evidence_id": eid,
            "kind": "entity",
            "node": node_id(
                "location",
                f"GPS {ex['gps'][0]},{ex['gps'][1]}"
            ),
            "type": "location",
            "value": f"GPS {ex['gps'][0]},{ex['gps'][1]}",
            "detail": "photo EXIF GPS",
            "source": "exif"
        })

    img = img.convert("RGB")

    store_objects(eid, detect_objects(img))

    pids = handle_faces(eid, img)

    print(
        f"  {eid}: {len(pids)} faces → "
        f"{[display_name(x) for x in pids]} | "
        f"time {evidence_start(eid)}"
    )


PERCEIVE = {
    "text": perceive_text,
    "table": perceive_table,
    "calllog": perceive_calllog,
    "transactions": perceive_transactions,
    "chat": perceive_chat,
    "email": perceive_email,
    "audio": perceive_audio,
    "image": perceive_image,
    "video": perceive_video,
}