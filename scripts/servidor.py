"""Servidor local para probar Cara en cristal en el ordenador.

Declara a mano los tipos de archivo: el servidor normal de Python en Windows los toma del
registro, que a menudo dice text/plain para .js/.mjs, y entonces el navegador no ejecuta la app.
Uso: python scripts/servidor.py [puerto]
"""
import http.server
import os
import sys
import threading
import webbrowser

TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.webmanifest': 'application/manifest+json',
    '.wasm': 'application/wasm',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.txt': 'text/plain; charset=utf-8',
    '.tflite': 'application/octet-stream',
    '.task': 'application/octet-stream',
}


class Handler(http.server.SimpleHTTPRequestHandler):
    def guess_type(self, path):
        return TYPES.get(os.path.splitext(path)[1].lower()) or super().guess_type(path)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    url = f'http://localhost:{port}/'
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), Handler)
    print(f'Cara en cristal en {url}  (cierra esta ventana o pulsa Ctrl+C para apagarla)')
    if not os.environ.get('CRISTAL_NO_BROWSER'):
        threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
