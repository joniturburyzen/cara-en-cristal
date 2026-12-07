@echo off
rem Abre Cara en cristal en este PC (Windows). Necesita Python o Node.js instalado.
setlocal
cd /d "%~dp0"
echo %CD% | find /i "\Temp\" >nul && goto :inzip
if not exist "models\face_landmarker.task" call scripts\fetch-models.bat
if not exist "models\selfie_multiclass_256x256.tflite" call scripts\fetch-models.bat
echo.
echo Abriendo http://localhost:8080/  (cierra esta ventana para apagar la app)
echo.
where py >nul 2>nul && (py scripts\servidor.py 8080 & goto :eof)
where python >nul 2>nul && (python scripts\servidor.py 8080 & goto :eof)
where npx >nul 2>nul && (start "" cmd /c "timeout /t 3 >nul & start http://localhost:8080/" & npx --yes http-server -p 8080 -c-1 . & goto :eof)
echo No encuentro Python ni Node.js. Instala Python desde https://www.python.org/downloads/
echo (marca "Add python.exe to PATH" al instalar) y vuelve a abrir este archivo.
pause
goto :eof

:inzip
echo.
echo Parece que estas abriendo esto desde DENTRO del .zip.
echo Primero descomprimelo: clic derecho en el .zip, "Extraer todo",
echo y vuelve a abrir este archivo desde la carpeta extraida.
echo.
pause
