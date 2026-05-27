from __future__ import annotations

import io
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError

from .config import (
    DEFAULT_CONFIDENCE,
    DEFAULT_IMAGE_SIZE,
    DEFAULT_MAX_DETECTIONS,
    DEFAULT_NMS_IOU,
    DEFAULT_PREPROCESS_MAX_SIDE,
    MAX_IMAGE_PIXELS,
    MAX_UPLOAD_BYTES,
    PROJECT_ROOT,
)
from .recognition import MahjongTileRecognizer


app = FastAPI(title="Riichi Score MVP Backend", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# The MVP is intended to run on small CPU-only servers. GPU can still be enabled
# by setting MAHJONG_DEVICE, but the default is deliberately conservative.
recognizer = MahjongTileRecognizer(device="cpu")


@app.get("/api/health")
def health() -> dict[str, object]:
    return {
        "ok": True,
        "device": recognizer.device,
        "modelPath": str(recognizer.model_path),
        "modelExists": recognizer.model_path.exists(),
        "limits": {
            "maxUploadBytes": MAX_UPLOAD_BYTES,
            "maxImagePixels": MAX_IMAGE_PIXELS,
            "preprocessMaxSide": DEFAULT_PREPROCESS_MAX_SIDE,
            "imageSize": DEFAULT_IMAGE_SIZE,
            "confidence": DEFAULT_CONFIDENCE,
            "nmsIou": DEFAULT_NMS_IOU,
            "maxDetections": DEFAULT_MAX_DETECTIONS,
        },
    }


@app.post("/api/recognize")
async def recognize(
    file: UploadFile = File(...),
    conf: float = Query(DEFAULT_CONFIDENCE, ge=0.01, le=1.0),
    imgsz: int = Query(DEFAULT_IMAGE_SIZE, ge=320, le=1280),
    iou: float = Query(DEFAULT_NMS_IOU, ge=0.1, le=0.95),
    max_tiles: int = Query(14, ge=1, le=60),
    max_det: int = Query(DEFAULT_MAX_DETECTIONS, ge=1, le=120),
) -> dict[str, object]:
    content_type = (file.content_type or "").lower()
    if content_type and not content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image uploads are supported.")

    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail=f"Image file is too large. Limit is {MAX_UPLOAD_BYTES} bytes.")

    try:
        image = Image.open(io.BytesIO(data))
    except UnidentifiedImageError as exc:
        raise HTTPException(status_code=400, detail="Uploaded file is not a readable image.") from exc
    width, height = image.size
    if width * height > MAX_IMAGE_PIXELS:
        raise HTTPException(
            status_code=413,
            detail=f"Image resolution is too large. Limit is {MAX_IMAGE_PIXELS} pixels.",
        )

    try:
        return recognizer.predict(image, conf=conf, imgsz=imgsz, iou=iou, max_det=max_det, max_tiles=max_tiles)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/")
def index() -> FileResponse:
    return FileResponse(PROJECT_ROOT / "index.html")


@app.get("/app.js")
def app_js() -> FileResponse:
    return FileResponse(PROJECT_ROOT / "app.js", media_type="application/javascript")


@app.get("/styles.css")
def styles_css() -> FileResponse:
    return FileResponse(PROJECT_ROOT / "styles.css", media_type="text/css")


static_dir = PROJECT_ROOT / "static"
if static_dir.exists():
    app.mount("/static", StaticFiles(directory=str(static_dir)), name="static")


def main() -> None:
    import uvicorn

    uvicorn.run(
        "backend.server:app",
        host="127.0.0.1",
        port=8000,
        reload=False,
        workers=1,
    )


if __name__ == "__main__":
    main()
