"""
Roda TODOS os testes do Jarvis com um único comando:

    python tests/rodar_testes.py            # Python (antena) + JavaScript (parser ICS)
    python tests/rodar_testes.py --so-js    # só os testes de JavaScript

Os testes de JavaScript rodam num navegador headless (Edge ou Chrome), sem instalar nada.
Para forçar um navegador específico: variável de ambiente JARVIS_BROWSER=/caminho/do/navegador
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JS_TESTS = [ROOT / "tests" / "js" / "ics.test.html"]


def find_browser():
    env = os.environ.get("JARVIS_BROWSER")
    if env:
        return env
    candidates = [
        os.path.expandvars(r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ]
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"):
        found = shutil.which(name)
        if found:
            candidates.append(found)
    return next((c for c in candidates if c and os.path.isfile(c)), None)


def run_js():
    browser = find_browser()
    if not browser:
        print("⚠  Nenhum Edge/Chrome encontrado: testes de JavaScript pulados.")
        return True
    ok = True
    env = dict(os.environ, TZ="America/Sao_Paulo")  # os testes de fuso assumem horário de Brasília
    with tempfile.TemporaryDirectory() as profile:
        for page in JS_TESTS:
            cmd = [browser, "--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run",
                   f"--user-data-dir={profile}", "--allow-file-access-from-files",
                   "--virtual-time-budget=5000", "--dump-dom", page.as_uri()]
            out = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", env=env, timeout=120).stdout
            m = re.search(r'<pre id="out">([\s\S]*?)</pre>', out)
            text = unescape(m.group(1)) if m else "(o navegador não devolveu resultado)"
            print(f"\n── {page.relative_to(ROOT).as_posix()} ──\n{text}")
            ok = ok and "RESULTADO: OK" in text
    return ok


def run_python():
    print("── testes Python (antena) ──")
    suite = unittest.defaultTestLoader.discover(str(ROOT / "tests"), top_level_dir=str(ROOT / "tests"))
    return unittest.TextTestRunner(verbosity=1).run(suite).wasSuccessful()


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    results = []
    if "--so-js" not in sys.argv:
        results.append(run_python())
    results.append(run_js())
    print("\n✅ Todos os testes passaram." if all(results) else "\n❌ Há testes falhando.")
    sys.exit(0 if all(results) else 1)
