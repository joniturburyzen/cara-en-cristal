#!/bin/sh
# Abre Cara en cristal en este ordenador (Mac o Linux). Necesita Python 3 o Node.js.
cd "$(dirname "$0")"
[ -f models/face_landmarker.task ] || sh scripts/fetch-models.sh
if command -v python3 >/dev/null; then exec python3 scripts/servidor.py 8080; fi
if command -v npx >/dev/null; then ( sleep 3; open http://localhost:8080/ 2>/dev/null || xdg-open http://localhost:8080/ ) & exec npx --yes http-server -p 8080 -c-1 .; fi
echo "No encuentro Python 3 ni Node.js. Instala uno de los dos y vuelve a abrir este archivo."
