$ErrorActionPreference = "Stop"

if (-not $env:MAHJONG_DEVICE) { $env:MAHJONG_DEVICE = "cpu" }
if (-not $env:MAHJONG_MODEL_PATH) { $env:MAHJONG_MODEL_PATH = "backend/models/best.pt" }
if (-not $env:HOST) { $env:HOST = "127.0.0.1" }
if (-not $env:PORT) { $env:PORT = "8000" }
if (-not $env:WORKERS) { $env:WORKERS = "1" }

python -m uvicorn backend.server:app --host $env:HOST --port $env:PORT --workers $env:WORKERS
