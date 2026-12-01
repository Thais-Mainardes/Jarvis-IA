# -*- coding: utf-8 -*-
"""
Instalador do app Jarvis (sem baixar nada):
  1. gera o ícone jarvis.ico (reator roxo) com Python puro
  2. cria o atalho "Jarvis" na Área de Trabalho e no Menu Iniciar
Uso: python instalar.py   (ou dois cliques em "instalar.bat")
"""
import math
import os
import struct
import subprocess
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
ICO = os.path.join(HERE, "assets", "img", "jarvis.ico")
APP = os.path.join(HERE, "jarvis_app.pyw")


# ───────── ícone: reator roxo desenhado pixel a pixel ─────────
def _smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def _over(dst, src):
    sr, sg, sb, sa = src
    dr, dg, db, da = dst
    oa = sa + da * (1 - sa)
    if oa <= 0:
        return (0.0, 0.0, 0.0, 0.0)
    return ((sr * sa + dr * da * (1 - sa)) / oa, (sg * sa + dg * da * (1 - sa)) / oa, (sb * sa + db * da * (1 - sa)) / oa, oa)


def _lerp(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def _pixel(x, y, S):
    c = (S - 1) / 2.0
    dx, dy = (x - c) / (S / 2.0), (y - c) / (S / 2.0)
    r = math.hypot(dx, dy)
    aa = 1.6 / S
    px = (0.0, 0.0, 0.0, 0.0)
    # fundo: disco escuro
    px = _over(px, (0.03, 0.015, 0.07, 1 - _smooth(0.97 - aa, 0.97 + aa, r)))
    # brilho externo
    px = _over(px, (0.66, 0.33, 0.97, 0.55 * math.exp(-((r - 0.45) ** 2) / 0.02) * (1 - _smooth(0.95, 0.97, r))))
    # anel externo
    px = _over(px, (0.66, 0.33, 0.97, 1 - _smooth(0.035, 0.035 + aa, abs(r - 0.80))))
    # anel interno (fino, lilás)
    if S >= 32:
        px = _over(px, (0.85, 0.71, 1.0, 0.7 * (1 - _smooth(0.015, 0.015 + aa, abs(r - 0.64)))))
    # núcleo com gradiente branco → lilás → roxo → violeta
    if r < 0.46 + aa:
        t = r / 0.46
        if t < 0.25:
            col = _lerp((1.0, 1.0, 1.0), (0.91, 0.84, 1.0), t / 0.25)
        elif t < 0.65:
            col = _lerp((0.91, 0.84, 1.0), (0.66, 0.33, 0.97), (t - 0.25) / 0.4)
        else:
            col = _lerp((0.66, 0.33, 0.97), (0.43, 0.16, 0.85), (t - 0.65) / 0.35)
        px = _over(px, col + (1 - _smooth(0.46 - aa, 0.46 + aa, r),))
    return px


def _png(S):
    rows = bytearray()
    for y in range(S):
        rows.append(0)
        for x in range(S):
            r, g, b, a = _pixel(x, y, S)
            rows += bytes((int(r * 255 + .5), int(g * 255 + .5), int(b * 255 + .5), int(max(0, min(1, a)) * 255 + .5)))

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", S, S, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b""))


def make_icon(path):
    sizes = [256, 64, 48, 32, 16]
    images = [_png(s) for s in sizes]
    header = struct.pack("<HHH", 0, 1, len(sizes))
    offset = 6 + 16 * len(sizes)
    entries, blob = b"", b""
    for s, img in zip(sizes, images):
        entries += struct.pack("<BBBBHHII", 0 if s >= 256 else s, 0 if s >= 256 else s, 0, 0, 1, 32, len(img), offset + len(blob))
        blob += img
    with open(path, "wb") as f:
        f.write(header + entries + blob)


# ───────── Jarvis.exe (compilado com o csc.exe do próprio Windows) ─────────
EXE = os.path.join(HERE, "Jarvis.exe")
SRC = os.path.join(HERE, "launcher", "JarvisLauncher.cs")


def build_exe():
    windir = os.environ.get("WINDIR", r"C:\Windows")
    cands = [os.path.join(windir, r"Microsoft.NET\Framework64\v4.0.30319\csc.exe"),
             os.path.join(windir, r"Microsoft.NET\Framework\v4.0.30319\csc.exe")]
    csc = next((c for c in cands if os.path.isfile(c)), None)
    if not csc or not os.path.isfile(SRC):
        return False
    out = subprocess.run([csc, "/nologo", "/target:winexe", "/optimize+", "/win32icon:" + ICO, "/out:" + EXE,
                          "/r:System.Windows.Forms.dll", SRC], capture_output=True, text=True)
    if out.returncode != 0:
        print(out.stdout or out.stderr)
        return False
    return True


# ───────── atalhos ─────────
def make_shortcuts():
    pythonw = os.path.join(os.path.dirname(sys.executable), "pythonw.exe")
    if not os.path.isfile(pythonw):
        pythonw = sys.executable
    if os.path.isfile(EXE):
        target, args = EXE, ""
    else:
        target, args = pythonw, f'"{APP}"'
    q = lambda s: s.replace("'", "''")
    ps = f"""
$ws = New-Object -ComObject WScript.Shell
$dirs = @([Environment]::GetFolderPath('Desktop'), (Join-Path $env:APPDATA 'Microsoft\\Windows\\Start Menu\\Programs'))
foreach ($d in $dirs) {{
  $p = Join-Path $d 'Jarvis.lnk'
  $s = $ws.CreateShortcut($p)
  $s.TargetPath = '{q(target)}'
  $s.Arguments = '{q(args)}'
  $s.WorkingDirectory = '{q(HERE)}'
  $s.IconLocation = '{q(ICO)},0'
  $s.Description = 'Jarvis - assistente pessoal de voz'
  $s.Save()
  Write-Output $p
}}
"""
    out = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", ps], capture_output=True, text=True)
    if out.returncode != 0:
        raise RuntimeError(out.stderr.strip() or "falha ao criar atalhos")
    return [l for l in out.stdout.splitlines() if l.strip()]


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(errors="replace")
    except Exception:
        pass
    print("Gerando ícone…")
    make_icon(ICO)
    print("  ✓", ICO)
    print("Compilando Jarvis.exe…")
    print("  ✓", EXE) if build_exe() else print("  (sem compilador C#: o atalho vai usar o Python direto)")
    print("Criando atalhos…")
    for p in make_shortcuts():
        print("  ✓", p)
    print("\n⚡ Jarvis instalado! Abra pelo atalho \"Jarvis\" na área de trabalho ou no Menu Iniciar.")
