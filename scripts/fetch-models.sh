#!/bin/sh
# Descarga los dos modelos oficiales de MediaPipe a models/. Ejecutar una vez, con internet.
set -e
cd "$(dirname "$0")/.."
mkdir -p models
curl -fL -o models/selfie_multiclass_256x256.tflite \
  https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite
curl -fL -o models/face_landmarker.task \
  https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task
ls -l models
