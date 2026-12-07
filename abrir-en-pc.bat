@echo off
rem Abre Cara en cristal en este PC (Windows). Necesita Python o Node.js instalado.
cd /d "%~dp0"
if not exist "models\face_landmarker.task" call scripts\fetch-models.bat
start "" cmd /c "timeout /t 2 >nul & start http://localhost:8080/"
where py >nul 2>nul && (py -m http.server 8080 & goto :eof)
where python >nul 2>nul && (python -m http.server 8080 & goto :eof)
where npx >nul 2>nul && (npx --yes http-server -p 8080 -c-1 . & goto :eof)
echo.
echo No encuentro Python ni Node.js. Instala Python desde https://www.python.org/downloads/ y vuelve a abrir este archivo.
pause
