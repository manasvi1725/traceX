import numpy as np
import torch
from PIL import Image

import database as db

from config import (
    DEVICE,
    FACE_MIN_PROB,
    FACE_MATCH_THRESHOLD,
    MAX_FACE_CROPS_PER_PERSON_PER_EVIDENCE
)

from shared_helpers import mmss
from identity_store import create_person, touch


_MODELS = {}

def face_models():
    if "mtcnn" not in _MODELS:
        from facenet_pytorch import MTCNN, InceptionResnetV1
        _MODELS["mtcnn"] = MTCNN(keep_all=True, device=DEVICE, min_face_size=40)
        _MODELS["facenet"] = InceptionResnetV1(pretrained="vggface2").eval().to(DEVICE)
    return _MODELS["mtcnn"], _MODELS["facenet"]

def detect_faces(img):
    mtcnn, net = face_models()
    boxes, probs = mtcnn.detect(img)
    if boxes is None:
        return []
    keep = [i for i, p in enumerate(probs) if p is not None and p >= FACE_MIN_PROB]
    if not keep:
        return []
    boxes, probs = boxes[keep], probs[keep]
    crops = mtcnn.extract(img, boxes, None)
    if crops.dim() == 3:
        crops = crops.unsqueeze(0)
    with torch.no_grad():
        embs = net(crops.to(DEVICE)).cpu().numpy()
    embs = embs / np.linalg.norm(embs, axis=1, keepdims=True)
    return list(zip(boxes, probs, embs))

def match_face(emb):
    best = {}
    for f in db.DB.faces.find({"person_id": {"$ne": None}}, {"person_id": 1, "embedding": 1}):
        s = float(np.dot(np.asarray(f["embedding"], dtype=np.float32), emb))
        best[f["person_id"]] = max(best.get(f["person_id"], -1.0), s)
    if not best:
        return None, 0.0
    pid, s = max(best.items(), key=lambda kv: kv[1])
    return (pid, s) if s >= FACE_MATCH_THRESHOLD else (None, s)

def save_face(eid, pid, img, box, prob, emb, t=None, sim=None, enrolled=False):
    w, h = img.size
    x1, y1, x2, y2 = [float(v) for v in box]
    m = 0.25 * (x2 - x1)
    crop = img.crop((max(0, x1 - m), max(0, y1 - m), min(w, x2 + m), min(h, y2 + m)))
    fid = db.next_id("F")
    db.FACES_DIR.mkdir(parents=True, exist_ok=True)
    path = db.FACES_DIR / f"{fid}_{pid}.jpg"
    crop.convert("RGB").save(path, quality=90)
    db.DB.faces.insert_one({"_id": fid, "person_id": pid, "evidence_id": eid, "crop_path": str(path),
                         "embedding": emb.astype(float).tolist(), "box": [x1, y1, x2, y2], "prob": float(prob),
                         "match_similarity": sim, "frame_time": t, "enrolled": enrolled})

def handle_faces(eid, img, t=None):
    pids = []
    for box, prob, emb in detect_faces(img):
        pid, sim = match_face(emb)
        if pid is None:
            pid = create_person(description=f"Unidentified face first seen in {eid}" +
                                (f" at {mmss(t)}" if t is not None else ""), evidence_id=eid)
            store, sim = True, None
        else:
            store = db.DB.faces.count_documents({"evidence_id": eid, "person_id": pid}) < MAX_FACE_CROPS_PER_PERSON_PER_EVIDENCE
            db.DB.persons.update_one({"_id": pid}, {"$addToSet": {"evidence": eid}})
        if store:
            save_face(eid, pid, img, box, prob, emb, t, sim)
        if t is not None:
            db.DB.sightings.insert_one({"evidence_id": eid, "person_id": pid, "t": float(t)})
        touch(pid)
        pids.append(pid)
    return pids

def enroll_face(pid, photo_path):
    img = Image.open(photo_path).convert("RGB")
    faces = detect_faces(img)
    if not faces:
        print(f"  no face found in {photo_path}")
        return
    box, prob, emb = max(faces, key=lambda f: (f[0][2] - f[0][0]) * (f[0][3] - f[0][1]))
    save_face(None, pid, img, box, prob, emb, enrolled=True)