import numpy as np
import torch
from collections import Counter

import database as db
from config import (
    DATA_DIR, DEVICE, WHISPER_MODEL, LANGUAGE,
    VOICE_MATCH_THRESHOLD, MIN_UTTERANCE_SEC,
    VOICE_LINK_MIN_VOTES, VIDEO_FRAME_EVERY_SEC
)
from shared_helpers import mmss
from identity_store import person, touch, display_name

_MODELS = {}

def whisper():
    if "whisper" not in _MODELS:
        from faster_whisper import WhisperModel
        size = WHISPER_MODEL if DEVICE == "cuda" else "small"
        _MODELS["whisper"] = WhisperModel(size, device=DEVICE, compute_type="float16" if DEVICE == "cuda" else "int8")
    return _MODELS["whisper"]

def spk_model():
    if "spk" not in _MODELS:
        from speechbrain.inference.speaker import EncoderClassifier

        model_dir = DATA_DIR / "models" / "ecapa"
        model_dir.mkdir(parents=True, exist_ok=True)

        _MODELS["spk"] = EncoderClassifier.from_hparams(
            source="speechbrain/spkrec-ecapa-voxceleb",
            savedir=str(model_dir),
            run_opts={"device": DEVICE}
        )

    return _MODELS["spk"]

def voice_embed(wave16k):
    with torch.no_grad():
        e = spk_model().encode_batch(torch.tensor(wave16k, dtype=torch.float32).unsqueeze(0)).squeeze().cpu().numpy()
    return e / np.linalg.norm(e)

def match_or_create_voice(emb, eid, clip):
    best, best_s = None, -1.0
    for v in db.DB.voices.find({}, {"centroid": 1, "n": 1}):
        s = float(np.dot(np.asarray(v["centroid"], dtype=np.float32), emb))
        if s > best_s:
            best, best_s = v, s
    if best is not None and best_s >= VOICE_MATCH_THRESHOLD:
        c = np.asarray(best["centroid"], dtype=np.float32) * best["n"] + emb
        c = c / np.linalg.norm(c)
        db.DB.voices.update_one({"_id": best["_id"]}, {"$set": {"centroid": c.astype(float).tolist()},
                                                    "$inc": {"n": 1}, "$addToSet": {"evidence": eid}})
        return best["_id"]
    vid = db.next_id("V")
    from scipy.io import wavfile
    sample = db.VOICES_DIR / f"{vid}.wav"
    db.VOICES_DIR.mkdir(parents=True, exist_ok=True)
    wavfile.write(sample, 16000, (np.clip(clip[:16000 * 8], -1, 1) * 32767).astype(np.int16))
    db.DB.voices.insert_one({"_id": vid, "centroid": emb.astype(float).tolist(), "n": 1, "evidence": [eid],
                          "sample_path": str(sample), "person_id": None, "link_source": None, "votes": []})
    return vid

def perceive_speech(eid, path, label):
    """Transcribe + assign every utterance to a voice-print. Works for audio files and video audio tracks."""
    from faster_whisper import decode_audio
    try:
        segs, info = whisper().transcribe(str(path), language=LANGUAGE, vad_filter=True, beam_size=5)
        segs = [{"start": float(s.start), "end": float(s.end), "text": s.text.strip()} for s in segs]
        wave = decode_audio(str(path), sampling_rate=16000)
    except Exception as e:
        print(f"  no usable audio in {eid}: {str(e)[:100]}")
        return []
    out = []
    for s in segs:
        vid = None
        if s["end"] - s["start"] >= MIN_UTTERANCE_SEC:
            clip = wave[int(s["start"] * 16000): int(s["end"] * 16000)]
            if len(clip) >= 16000 * MIN_UTTERANCE_SEC * 0.8:
                vid = match_or_create_voice(voice_embed(clip), eid, clip)
        db.DB.utterances.insert_one({"evidence_id": eid, "voice_id": vid, **s})
        out.append({**s, "voice_id": vid})
    if out:
        db.DB.documents.insert_one({"evidence_id": eid, "label": f"{label} (lang={info.language})",
                                 "text": "\n".join(f"[{mmss(s['start'])}] {s['text']}" for s in out)})
    db.DB.evidence.update_one({"_id": eid}, {"$set": {"language": info.language}})
    return out

def collect_voice_face_votes(eid, utts):
    """Utterance spoken while exactly ONE known face is on screen → vote voice ↔ person."""
    sights = list(db.DB.sightings.find({"evidence_id": eid}))
    for u in utts:
        if not u["voice_id"]:
            continue
        lo, hi = u["start"] - VIDEO_FRAME_EVERY_SEC, u["end"] + VIDEO_FRAME_EVERY_SEC
        visible = {s["person_id"] for s in sights if lo <= s["t"] <= hi}
        if len(visible) == 1:
            db.DB.voices.update_one({"_id": u["voice_id"]},
                                 {"$push": {"votes": {"person_id": visible.pop(), "evidence_id": eid, "t": u["start"]}}})

def resolve_voice_links():
    for v in db.DB.voices.find({"link_source": {"$ne": "investigator"}}):
        votes = Counter(person(x["person_id"])["_id"] for x in v.get("votes", []) if person(x["person_id"]))
        if not votes:
            continue
        pid, n = votes.most_common(1)[0]
        if n >= VOICE_LINK_MIN_VOTES and n / sum(votes.values()) >= 0.6 and v.get("person_id") != pid:
            db.DB.voices.update_one({"_id": v["_id"]}, {"$set": {"person_id": pid, "link_source": "auto_face_match",
                                                              "link_votes": n}})
            touch(pid)
            print(f"  voice {v['_id']} ↔ {display_name(pid)} ({n} votes from video)")

def speaker_label(vid):
    if not vid:
        return "Unknown speaker"
    v = db.DB.voices.find_one({"_id": vid})
    if v and v.get("person_id"):
        p = person(v["person_id"])
        return f"{p['_id']} {p.get('name') or 'Unidentified'}"
    return f"Voice {vid}"

def labeled_transcript(eid):
    return "\n".join(f"[{mmss(u['start'])}] {speaker_label(u['voice_id'])}: {u['text']}"
                     for u in db.DB.utterances.find({"evidence_id": eid}).sort("start", 1))
