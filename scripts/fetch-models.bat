@echo off
rem Descarga los dos modelos oficiales de MediaPipe a la carpeta models (Windows 10 o superior).
setlocal
cd /d "%~dp0.."
echo %CD% | find /i "\Temp\" >nul && goto :inzip
if not exist models mkdir models
echo.
echo Carpeta de destino: %CD%\models
echo.
call :get selfie_multiclass_256x256.tflite https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite
call :get face_landmarker.task https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task
echo.
if exist "models\selfie_multiclass_256x256.tflite" if exist "models\face_landmarker.task" (
  echo LISTO: los dos modelos estan en %CD%\models
  goto :end
)
echo FALTA ALGUN MODELO. Descargalos con el navegador y guardalos en %CD%\models con estos nombres:
echo   selfie_multiclass_256x256.tflite
echo   https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite
echo   face_landmarker.task
echo   https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task
goto :end

:inzip
echo.
echo Parece que estas abriendo esto desde DENTRO del .zip.
echo Primero descomprimelo: clic derecho en el .zip, "Extraer todo",
echo y vuelve a abrir este archivo desde la carpeta extraida.
goto :end

:get
echo Descargando %1 ...
curl -fL --retry 2 -o "models\%1" "%2" && goto :ok
echo   curl ha fallado, pruebo con PowerShell...
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -Uri '%2' -OutFile 'models\%1'; exit 0 } catch { Write-Host $_; exit 1 }" && goto :ok
echo   NO se pudo descargar %1
if exist "models\%1" del "models\%1"
exit /b 1
:ok
for %%A in ("models\%1") do echo   OK: %%~zA bytes
exit /b 0

:end
echo.
pause
