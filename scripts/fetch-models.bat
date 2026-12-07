@echo off
rem Descarga los dos modelos oficiales de MediaPipe a models\ (Windows 10 o superior trae curl).
cd /d "%~dp0\.."
if not exist models mkdir models
curl -fL -o models\selfie_multiclass_256x256.tflite https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite
curl -fL -o models\face_landmarker.task https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task
dir models
