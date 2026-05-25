#!/usr/bin/env bash
set -euo pipefail

export MAHJONG_DEVICE="${MAHJONG_DEVICE:-cpu}"
export MAHJONG_MODEL_PATH="${MAHJONG_MODEL_PATH:-backend/models/best.pt}"
export OMP_NUM_THREADS="${OMP_NUM_THREADS:-4}"
export MKL_NUM_THREADS="${MKL_NUM_THREADS:-4}"

uvicorn backend.server:app \
  --host "${HOST:-0.0.0.0}" \
  --port "${PORT:-8000}" \
  --workers "${WORKERS:-1}"
