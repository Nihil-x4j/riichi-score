from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageOps
from ultralytics import YOLO

from .config import DEFAULT_CONFIDENCE, DEFAULT_DEVICE, DEFAULT_IMAGE_SIZE, DEFAULT_MODEL_PATH


@dataclass(frozen=True)
class Detection:
    tile: str
    confidence: float
    bbox: tuple[float, float, float, float]

    @property
    def cx(self) -> float:
        return (self.bbox[0] + self.bbox[2]) / 2

    @property
    def cy(self) -> float:
        return (self.bbox[1] + self.bbox[3]) / 2

    def to_dict(self) -> dict[str, Any]:
        return {
            "tile": self.tile,
            "confidence": round(self.confidence, 4),
            "bbox": [round(v, 2) for v in self.bbox],
            "center": {"x": round(self.cx, 2), "y": round(self.cy, 2)},
        }


class MahjongTileRecognizer:
    """Thin YOLO wrapper that keeps inference settings deployment-friendly.

    The API returns project tile codes directly, for example `1m`, `0p`, `7z`.
    The frontend can therefore write detection results into the hand editor
    without another class-name mapping layer.
    """

    def __init__(self, model_path: str | os.PathLike[str] | None = None, device: str = DEFAULT_DEVICE) -> None:
        self.model_path = Path(model_path or os.getenv("MAHJONG_MODEL_PATH", DEFAULT_MODEL_PATH)).resolve()
        self.device = os.getenv("MAHJONG_DEVICE", device)
        self._model: YOLO | None = None

    @property
    def model(self) -> YOLO:
        if self._model is None:
            if not self.model_path.exists():
                raise FileNotFoundError(f"Model file not found: {self.model_path}")
            self._model = YOLO(str(self.model_path))
        return self._model

    def warmup(self) -> None:
        _ = self.model

    def predict(
        self,
        image: Image.Image,
        *,
        conf: float = DEFAULT_CONFIDENCE,
        imgsz: int = DEFAULT_IMAGE_SIZE,
        max_tiles: int | None = 14,
    ) -> dict[str, Any]:
        image = ImageOps.exif_transpose(image).convert("RGB")
        width, height = image.size
        result = self.model.predict(
            source=np.asarray(image),
            imgsz=imgsz,
            conf=conf,
            device=self.device,
            verbose=False,
        )[0]

        names = result.names
        detections: list[Detection] = []
        if result.boxes is not None:
            for box in result.boxes:
                class_id = int(box.cls.item())
                tile = names[class_id]
                xyxy = tuple(float(v) for v in box.xyxy[0].tolist())
                detections.append(Detection(tile=tile, confidence=float(box.conf.item()), bbox=xyxy))

        # A winning hand photo is expected to be laid out mostly left-to-right.
        # Keeping all detections in the response still lets the UI/debug tools inspect extras.
        detections = sorted(detections, key=lambda item: item.cx)
        selected = detections[:max_tiles] if max_tiles else detections

        return {
            "ok": True,
            "hand": [item.tile for item in selected],
            "detections": [item.to_dict() for item in detections],
            "image": {"width": width, "height": height},
            "model": {
                "path": str(self.model_path),
                "device": self.device,
                "confidence": conf,
                "imageSize": imgsz,
            },
        }
