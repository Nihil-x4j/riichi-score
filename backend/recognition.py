from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps
from ultralytics import YOLO

from .config import (
    DEFAULT_CONFIDENCE,
    DEFAULT_DEVICE,
    DEFAULT_IMAGE_SIZE,
    DEFAULT_MAX_DETECTIONS,
    DEFAULT_MODEL_PATH,
    DEFAULT_NMS_IOU,
    DEFAULT_PREPROCESS_MAX_SIDE,
)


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
        iou: float = DEFAULT_NMS_IOU,
        max_det: int = DEFAULT_MAX_DETECTIONS,
        max_tiles: int | None = 14,
        preprocess_max_side: int = DEFAULT_PREPROCESS_MAX_SIDE,
    ) -> dict[str, Any]:
        image = ImageOps.exif_transpose(image).convert("RGB")
        original_width, original_height = image.size
        inference_image = resize_for_inference(image, preprocess_max_side)
        inference_width, inference_height = inference_image.size
        scale_x = original_width / inference_width
        scale_y = original_height / inference_height
        result = self.model.predict(
            # Pass the PIL image directly. Ultralytics treats numpy arrays as
            # OpenCV-style BGR images, while this image is RGB after PIL/EXIF
            # normalization; using PIL avoids a silent channel swap.
            source=inference_image,
            imgsz=imgsz,
            conf=conf,
            iou=iou,
            agnostic_nms=True,
            max_det=max_det,
            device=self.device,
            verbose=False,
        )[0]

        names = result.names
        detections: list[Detection] = []
        if result.boxes is not None:
            for box in result.boxes:
                class_id = int(box.cls.item())
                tile = names[class_id]
                x1, y1, x2, y2 = (float(v) for v in box.xyxy[0].tolist())
                xyxy = (x1 * scale_x, y1 * scale_y, x2 * scale_x, y2 * scale_y)
                detections.append(Detection(tile=tile, confidence=float(box.conf.item()), bbox=xyxy))

        # A winning hand photo is expected to be laid out mostly left-to-right.
        # Keeping all detections in the response still lets the UI/debug tools inspect extras.
        detections = sorted(detections, key=lambda item: item.cx)
        selected = detections[:max_tiles] if max_tiles else detections

        return {
            "ok": True,
            "hand": [item.tile for item in selected],
            "detections": [item.to_dict() for item in detections],
            "image": {
                "width": original_width,
                "height": original_height,
                "inferenceWidth": inference_width,
                "inferenceHeight": inference_height,
            },
            "model": {
                "path": str(self.model_path),
                "device": self.device,
                "confidence": conf,
                "imageSize": imgsz,
                "iou": iou,
                "agnosticNms": True,
                "maxDetections": max_det,
                "preprocessMaxSide": preprocess_max_side,
            },
        }


def resize_for_inference(image: Image.Image, max_side: int) -> Image.Image:
    if max_side <= 0:
        return image
    width, height = image.size
    longest = max(width, height)
    if longest <= max_side:
        return image
    scale = max_side / longest
    size = (max(1, round(width * scale)), max(1, round(height * scale)))
    return image.resize(size, Image.Resampling.LANCZOS)
