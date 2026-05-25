from __future__ import annotations

import os
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MODEL_PATH = PROJECT_ROOT / "backend" / "models" / "best.pt"
DEFAULT_IMAGE_SIZE = int(os.getenv("MAHJONG_IMAGE_SIZE", "640"))
DEFAULT_CONFIDENCE = float(os.getenv("MAHJONG_CONFIDENCE", "0.25"))
DEFAULT_DEVICE = os.getenv("MAHJONG_DEVICE", "cpu")
