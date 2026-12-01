# -*- coding: utf-8 -*-
"""
JARVIS — app de Windows (sem console).
Liga a antena (server.py) em segundo plano e abre o Jarvis numa janela própria
do Edge/Chrome em modo app (sem barra de endereço), com perfil dedicado.
A antena desliga sozinha ~2,5 min depois que a janela do Jarvis é fechada.
"""
import ctypes
import os
import subprocess
import sys
import threading
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(HERE)
sys.path.insert(0, HERE)
for _name in ("stdout", "stderr"):
    if getattr(sys, _name) is None:
        setattr(sys, _name, open(os.devnull, "w", encoding="utf-8"))

import server  # noqa: E402

URL = f"http://127.0.0.1:{server.PORT}/"
_direct = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # nunca passar pelo proxy corporativo


def antenna_alive():
    try:
        with _direct.open(URL + "health", timeout=1.5) as r:
            return b"jarvis" in r.read()
    except Exception:
        return False


def find_browser():
    pf, pf86, lad = os.environ.get("ProgramFiles", ""), os.environ.get("ProgramFiles(x86)", ""), os.environ.get("LOCALAPPDATA", "")
    candidates = [
        os.path.join(pf86, r"Microsoft\Edge\Application\msedge.exe"),
        os.path.join(pf, r"Microsoft\Edge\Application\msedge.exe"),
        os.path.join(pf, r"Google\Chrome\Application\chrome.exe"),
        os.path.join(pf86, r"Google\Chrome\Application\chrome.exe"),
        os.path.join(lad, r"Google\Chrome\Application\chrome.exe"),
    ]
    return next((c for c in candidates if c and os.path.isfile(c)), None)


def alert(text):
    try:
        ctypes.windll.user32.MessageBoxW(0, text, "Jarvis", 0x30)
    except Exception:
        pass


def main():
    httpd = None
    if not antenna_alive():
        try:
            httpd = server.create_server()
        except OSError:
            alert(f"A porta {server.PORT} está ocupada por outro programa.\nFeche-o e abra o Jarvis de novo.")
            return
        server.APP.app_mode = True
        threading.Thread(target=server.watchdog, args=(httpd,), daemon=True).start()

    browser = find_browser()
    if not browser:
        alert("Não encontrei o Microsoft Edge nem o Google Chrome.\nAbra http://127.0.0.1:4242 em um navegador compatível.")
    else:
        profile = os.path.join(os.environ.get("LOCALAPPDATA", HERE), "JarvisApp", "perfil")
        os.makedirs(profile, exist_ok=True)
        subprocess.Popen([
            browser,
            "--app=" + URL,
            "--user-data-dir=" + profile,
            "--window-size=1280,900",
            "--no-first-run",
            "--no-default-browser-check",
        ])

    if httpd:
        try:
            httpd.serve_forever()
        finally:
            httpd.server_close()


if __name__ == "__main__":
    main()
