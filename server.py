#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ANTENA DO JARVIS
────────────────
Servidor local minúsculo (só biblioteca padrão do Python, zero pip install) que:
  • serve o jarvis.html em http://127.0.0.1:4242  (o app de Windows abre por aqui)
  • GET  /proxy?url=...  → busca agenda (.ics) e notícias (RSS) driblando o CORS
                           allowlist: calendar.google.com e news.google.com (resto → 403)
  • POST /emails         → lê e-mails via IMAP em modo SOMENTE LEITURA (EXAMINE + BODY.PEEK)
                           allowlist de hosts IMAP (resto → 403)
Escuta SOMENTE em 127.0.0.1 — a antena só existe para o seu navegador.
Nunca loga senhas nem links secretos.

Uso no terminal:  python server.py
"""
import email
import html
import imaplib
import json
import os
import re
import socket
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from email import policy
from email.utils import parseaddr, parsedate_to_datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = "127.0.0.1"
PORT = 4242
HERE = os.path.dirname(os.path.abspath(__file__))

PROXY_ALLOW = {"calendar.google.com", "news.google.com"}
IMAP_ALLOW = {"imap.gmail.com"}
# arquivos estáticos: só o jarvis.html e o que estiver em assets/ e config/
STATIC_ALIASES = {
    "/": "jarvis.html",
    "/spotify/callback": "jarvis.html",   # retorno do login do Spotify (PKCE)
    "/favicon.ico": "assets/img/jarvis.ico",
}
STATIC_FILES = {"jarvis.html"}
STATIC_DIRS = ("assets/", "config/")
STATIC_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".ico": "image/x-icon",
    ".png": "image/png",
    ".svg": "image/svg+xml",
}
PROFILE_PATH = "config/perfil.js"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36")
MAX_PROXY_BYTES = 8 * 1024 * 1024
MAX_EMAILS = 50
SNIPPET_CHARS = 500


class AppState:
    """Usado pelo app de Windows: a antena desliga sozinha quando a janela do Jarvis fecha."""
    app_mode = False
    started = time.time()
    last_ping = None


APP = AppState()


# ───────────────────────── utilidades ─────────────────────────
def _setup_stdio():
    for name in ("stdout", "stderr"):
        stream = getattr(sys, name)
        if stream is None:  # pythonw.exe não tem console
            setattr(sys, name, open(os.devnull, "w", encoding="utf-8"))
        else:
            try:
                stream.reconfigure(errors="replace")
            except Exception:
                pass


def log(msg):
    try:
        print(time.strftime("%H:%M:%S"), msg, flush=True)
    except Exception:
        pass


def mask_url(url):
    try:
        p = urllib.parse.urlsplit(url)
        return f"{p.hostname}/…"
    except Exception:
        return "…"


def mask_email(addr):
    name, _, dom = (addr or "").partition("@")
    return (name[:2] + "***@" + dom) if dom else "***"


class Forbidden(Exception):
    pass


def resolve_static(path):
    """Converte o caminho da URL num arquivo permitido. Devolve (rel, caminho_absoluto, content_type) ou None."""
    rel = STATIC_ALIASES.get(path) or urllib.parse.unquote(path).lstrip("/")
    rel = rel.replace("\\", "/")
    ctype = STATIC_TYPES.get(os.path.splitext(rel)[1].lower())
    if not ctype:
        return None
    root = os.path.realpath(HERE)
    full = os.path.realpath(os.path.join(root, rel))
    # o caminho REAL (depois de resolver ../) precisa ser um arquivo permitido ou ficar dentro de assets/ ou config/
    allowed = {os.path.realpath(os.path.join(root, f)) for f in STATIC_FILES}
    if full not in allowed and not any(full.startswith(os.path.realpath(os.path.join(root, d)) + os.sep) for d in STATIC_DIRS):
        return None
    return os.path.relpath(full, root).replace("\\", "/"), full, ctype


# ───────────────────────── proxy (agenda / notícias) ─────────────────────────
class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None  # redirects são seguidos manualmente, conferindo a allowlist a cada salto


_opener = urllib.request.build_opener(_NoRedirect)


def fetch_allowed(url, hops=0):
    if url.lower().startswith("webcal://"):
        url = "https://" + url[9:]
    p = urllib.parse.urlsplit(url)
    if p.scheme != "https" or (p.hostname or "").lower() not in PROXY_ALLOW:
        raise Forbidden("domínio fora da allowlist")
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "text/calendar, application/rss+xml, application/xml, text/xml, */*",
        "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.6",
    })
    try:
        with _opener.open(req, timeout=20) as r:
            return r.status, r.headers.get("Content-Type", "text/plain"), r.read(MAX_PROXY_BYTES)
    except urllib.error.HTTPError as e:
        if e.code in (301, 302, 303, 307, 308):
            loc = e.headers.get("Location")
            if loc and hops < 3:
                return fetch_allowed(urllib.parse.urljoin(url, loc), hops + 1)
        return e.code, e.headers.get("Content-Type", "text/plain"), e.read(65536)


# ───────────────────────── IMAP (somente leitura) ─────────────────────────
def _strip_html(s):
    s = re.sub(r"(?is)<(script|style|head)[^>]*>.*?</\1>", " ", s)
    s = re.sub(r"(?i)<br\s*/?>|</p>|</div>|</tr>", "\n", s)
    s = re.sub(r"(?s)<[^>]+>", " ", s)
    return html.unescape(s)


def _part_text(part):
    try:
        return part.get_content()
    except Exception:
        try:
            raw = part.get_payload(decode=True) or b""
            return raw.decode(part.get_content_charset() or "utf-8", errors="replace")
        except Exception:
            return ""


def _extract_text(msg):
    plain, htm = None, None
    for part in msg.walk():
        if part.is_multipart():
            continue
        if (part.get("Content-Disposition") or "").lower().startswith("attachment"):
            continue
        ctype = part.get_content_type()
        if ctype == "text/plain" and plain is None:
            t = _part_text(part)
            if isinstance(t, str) and t.strip():
                plain = t
        elif ctype == "text/html" and htm is None:
            t = _part_text(part)
            if isinstance(t, str) and t.strip():
                htm = t
    text = plain if plain is not None else (_strip_html(htm) if htm else "")
    text = re.sub(r"[ \t\r\f\v]+", " ", text)
    text = re.sub(r"\n\s*\n+", "\n", text).strip()
    return text[:SNIPPET_CHARS]


def _header(msg, name):
    try:
        return str(msg.get(name, "") or "").strip()
    except Exception:
        return ""


def _parse_message(raw, num, seen, account):
    msg = email.message_from_bytes(raw, policy=policy.default)  # decodifica =?UTF-8?B/Q?...?= automaticamente
    subject = _header(msg, "Subject") or "(sem assunto)"
    sender = _header(msg, "From")
    date_iso = ""
    try:
        date_iso = parsedate_to_datetime(_header(msg, "Date")).isoformat()
    except Exception:
        pass
    mid = _header(msg, "Message-ID") or f"<{account}:{num}:{hash(subject + date_iso)}>"
    return {
        "id": mid,
        "conta": account,
        "remetente": sender,
        "assunto": subject,
        "data": date_iso,
        "trecho": _extract_text(msg),
        "lido": bool(seen),
    }


def get_emails(host, user, password, qty):
    conn = imaplib.IMAP4_SSL(host, 993, timeout=25)
    try:
        conn.login(user, password)  # erro aqui → imaplib.IMAP4.error (tratado no handler)
        typ, data = conn.select("INBOX", readonly=True)  # readonly=True ⇒ EXAMINE (somente leitura)
        if typ != "OK":
            raise RuntimeError("não consegui abrir a caixa de entrada")
        total = int(data[0] or 0)
        if total == 0:
            return []
        lo = max(1, total - qty + 1)
        rng = f"{lo}:{total}"

        seen = {}
        typ, flags = conn.fetch(rng, "(FLAGS)")
        for line in flags or []:
            if isinstance(line, bytes):
                m = re.match(rb"(\d+) \(.*?FLAGS \(([^)]*)\)", line)
                if m:
                    seen[int(m.group(1))] = b"\\Seen" in m.group(2)

        # BODY.PEEK ⇒ NUNCA marca como lido. Só os primeiros ~24 KB de cada mensagem.
        typ, msgs = conn.fetch(rng, "(BODY.PEEK[]<0.24000>)")
        out = []
        for item in msgs or []:
            if isinstance(item, tuple) and len(item) >= 2:
                m = re.match(rb"(\d+)", item[0])
                if not m:
                    continue
                num = int(m.group(1))
                try:
                    out.append((num, _parse_message(item[1], num, seen.get(num, True), user)))
                except Exception:
                    continue
        out.sort(key=lambda x: x[0], reverse=True)
        return [e for _, e in out]
    finally:
        try:
            conn.logout()
        except Exception:
            pass


# ───────────────────────── servidor HTTP ─────────────────────────
class Handler(BaseHTTPRequestHandler):
    server_version = "JarvisAntena/1.0"

    def log_message(self, fmt, *args):
        pass  # nunca loga a linha da requisição (ela pode conter o link secreto da agenda)

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "content-type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Max-Age", "600")

    def _send(self, code, body, ctype):
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, code, obj):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path, _, query = self.path.partition("?")
        if path == "/health":
            return self._json(200, {"ok": True, "antena": "jarvis", "versao": "1.0"})
        if path == "/ping":
            APP.last_ping = time.time()
            return self._json(200, {"ok": True})
        if path == "/proxy":
            url = (urllib.parse.parse_qs(query).get("url") or [""])[0]
            try:
                status, ctype, body = fetch_allowed(url)
                log(f"[proxy] {mask_url(url)} → {status} ({len(body) // 1024} KB)")
                return self._send(status, body, ctype)
            except Forbidden:
                log(f"[proxy] bloqueado: {mask_url(url)}")
                return self._json(403, {"erro": "Domínio não permitido pela antena."})
            except Exception as e:
                log(f"[proxy] {mask_url(url)} falhou: {type(e).__name__}")
                return self._json(502, {"erro": "Não consegui buscar a fonte (" + type(e).__name__ + ")."})
        found = resolve_static(path)
        if found:
            rel, full, ctype = found
            if os.path.isfile(full):
                with open(full, "rb") as f:
                    return self._send(200, f.read(), ctype)
            if rel == PROFILE_PATH:  # sem perfil pessoal → o exemplo continua valendo
                return self._send(200, b"/* sem config/perfil.js: usando o perfil de exemplo */", ctype)
        return self._json(404, {"erro": "rota não encontrada"})

    do_HEAD = do_GET

    def do_POST(self):
        path = self.path.partition("?")[0]
        if path != "/emails":
            return self._json(404, {"erro": "rota não encontrada"})
        try:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > 20000:
                return self._json(413, {"erro": "requisição inválida"})
            data = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            return self._json(400, {"erro": "JSON inválido"})

        host = str(data.get("host") or "").strip().lower()
        user = str(data.get("usuario") or "").strip()
        pw = re.sub(r"\s+", "", str(data.get("senhaApp") or ""))
        try:
            qty = max(1, min(MAX_EMAILS, int(data.get("quantidade") or 20)))
        except Exception:
            qty = 20
        if host not in IMAP_ALLOW:
            log(f"[imap] host bloqueado: {host}")
            return self._json(403, {"erro": "Servidor IMAP não permitido pela antena."})
        if not user or not pw:
            return self._json(400, {"erro": "Faltou o e-mail ou a senha de app."})
        try:
            emails = get_emails(host, user, pw, qty)
            log(f"[imap] {mask_email(user)} → {len(emails)} e-mails (somente leitura)")
            return self._json(200, {"emails": emails})
        except imaplib.IMAP4.error:
            log(f"[imap] {mask_email(user)} → login recusado")
            return self._json(401, {"erro": "Senha de app inválida ou verificação em 2 etapas desativada — refaça em myaccount.google.com/apppasswords"})
        except (socket.timeout, ssl.SSLError, OSError) as e:
            log(f"[imap] {mask_email(user)} → sem conexão ({type(e).__name__})")
            return self._json(502, {"erro": "Não consegui conectar ao servidor de e-mail (a rede pode estar bloqueando a porta 993)."})
        except Exception as e:
            log(f"[imap] {mask_email(user)} → erro {type(e).__name__}")
            return self._json(500, {"erro": "Erro ao ler os e-mails (" + type(e).__name__ + ")."})


class JarvisServer(ThreadingHTTPServer):
    allow_reuse_address = False  # no Windows, reuse permitiria dois servidores na mesma porta
    daemon_threads = True


def create_server():
    return JarvisServer((HOST, PORT), Handler)


def watchdog(httpd):
    """Modo app: desliga a antena ~2,5 min depois que a janela do Jarvis fecha."""
    while True:
        time.sleep(10)
        now = time.time()
        if APP.last_ping is None and now - APP.started > 240:
            break
        if APP.last_ping is not None and now - APP.last_ping > 150:
            break
    httpd.shutdown()


def main():
    _setup_stdio()
    try:
        httpd = create_server()
    except OSError:
        print(f"\n⚠  A porta {PORT} já está em uso.")
        print("   Provavelmente a antena já está rodando (ou o app Jarvis está aberto).")
        print("   Feche a outra janela/terminal da antena e tente de novo.\n")
        sys.exit(1)
    print()
    print(f"⚡ ANTENA DO JARVIS ONLINE — porta {PORT}. Pode abrir o jarvis.html.")
    print(f"   (ou acesse http://{HOST}:{PORT} no navegador)")
    print("   Deixe este terminal aberto. Ctrl+C para desligar.\n")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nAntena desligada. Até mais!")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
