from collections import Counter

from config import YOLO_MODEL

_MODELS = {}

def yolo():
    if "yolo" not in _MODELS:
        from ultralytics import YOLO
        _MODELS["yolo"] = YOLO(YOLO_MODEL)
    return _MODELS["yolo"]

def detect_objects(img):
    r = yolo()(img, verbose=False, conf=0.4)[0]
    return Counter(r.names[int(c)] for c in r.boxes.cls.tolist())
