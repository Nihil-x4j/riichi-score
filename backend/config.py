from __future__ import annotations

import os
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MODEL_PATH = PROJECT_ROOT / "backend" / "models" / "best.pt"
DEFAULT_IMAGE_SIZE = int(os.getenv("MAHJONG_IMAGE_SIZE", "640"))
DEFAULT_CONFIDENCE = float(os.getenv("MAHJONG_CONFIDENCE", "0.25"))
DEFAULT_NMS_IOU = float(os.getenv("MAHJONG_NMS_IOU", "0.45"))
DEFAULT_MAX_DETECTIONS = int(os.getenv("MAHJONG_MAX_DETECTIONS", "60"))
DEFAULT_PREPROCESS_MAX_SIDE = int(os.getenv("MAHJONG_PREPROCESS_MAX_SIDE", "1600"))
MAX_UPLOAD_BYTES = int(os.getenv("MAHJONG_MAX_UPLOAD_BYTES", str(12 * 1024 * 1024)))
MAX_IMAGE_PIXELS = int(os.getenv("MAHJONG_MAX_IMAGE_PIXELS", str(25_000_000)))
DEFAULT_DEVICE = os.getenv("MAHJONG_DEVICE", "cpu")
