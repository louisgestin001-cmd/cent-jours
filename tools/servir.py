"""Sert dist/ sur cet ordinateur et ouvre le jeu dans Chrome : la réalité virtuelle demande une adresse, pas un fichier."""
import http.server
import os
import shutil
import subprocess
import sys
import webbrowser
from pathlib import Path

DIST = Path(__file__).resolve().parent.parent / "dist"
PORT = 5199


class Page(http.server.SimpleHTTPRequestHandler):
    # Écrits ici : sous Windows, le registre donne parfois un mauvais type aux .js, et la page reste noire.
    extensions_map = {"": "application/octet-stream", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
                      ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png", ".opus": "audio/ogg", ".css": "text/css"}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(DIST), **k)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *a):
        pass


def chrome() -> str | None:
    for base in ("ProgramFiles", "ProgramFiles(x86)", "LocalAppData"):
        for nom in (r"Google\Chrome\Application\chrome.exe", r"Microsoft\Edge\Application\msedge.exe"):
            f = Path(os.environ.get(base, "")) / nom
            if os.environ.get(base) and f.exists():
                return str(f)
    return shutil.which("google-chrome") or shutil.which("chromium")


if __name__ == "__main__":
    if not (DIST / "index.html").exists():
        sys.exit("Le dossier dist/ manque : lancer d'abord « npm install », puis « npm run build ».")
    adresse = f"http://localhost:{PORT}/"
    try:
        serveur = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Page)
    except OSError:
        serveur = None  # déjà lancé dans une autre fenêtre
    if "--sans-page" not in sys.argv:
        c = chrome()
        subprocess.Popen([c, adresse]) if c else webbrowser.open(adresse)
    if serveur:
        print(f"Cent jours tourne sur {adresse}\nGarder cette fenêtre ouverte pendant la partie.", flush=True)
        try:
            serveur.serve_forever()
        except KeyboardInterrupt:
            pass
