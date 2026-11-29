#!/bin/sh
# One-time setup for the video toolkit. Needs: uv, ffmpeg (with libass), curl.
set -e
cd "$(dirname "$0")"
uv venv -q --python 3.11 .venv
VIRTUAL_ENV=.venv uv pip install -q kokoro-onnx==0.6.1 soundfile==0.14.0 playwright==1.65.2
.venv/bin/playwright install chromium || echo "Playwright Chromium download failed: render.py will try a cached Chromium"
mkdir -p .models
base=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
[ -f .models/kokoro-v1.0.onnx ] || curl -L -o .models/kokoro-v1.0.onnx $base/kokoro-v1.0.onnx
[ -f .models/voices-v1.0.bin ] || curl -L -o .models/voices-v1.0.bin $base/voices-v1.0.bin
echo "ready: .venv/bin/python tools/build.py"
