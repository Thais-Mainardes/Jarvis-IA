"""
Testes da antena (server.py) — só biblioteca padrão, sem rede externa.
Rodar:  python -m unittest discover -s tests -v
"""
import http.client
import json
import os
import sys
import threading
import unittest
from email.message import EmailMessage

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import server  # noqa: E402


class ResolveStaticTest(unittest.TestCase):
    def test_permite_pagina_e_assets(self):
        self.assertEqual(server.resolve_static("/")[0], "jarvis.html")
        self.assertEqual(server.resolve_static("/spotify/callback")[0], "jarvis.html")
        self.assertEqual(server.resolve_static("/assets/js/core.js")[0], "assets/js/core.js")
        self.assertEqual(server.resolve_static("/config/perfil.exemplo.js")[0], "config/perfil.exemplo.js")
        self.assertEqual(server.resolve_static("/favicon.ico")[0], "assets/img/jarvis.ico")

    def test_bloqueia_fora_das_pastas_permitidas(self):
        for path in ("/server.py", "/instalar.py", "/backup/jarvis.v2.html", "/.git/config",
                     "/assets/../server.py", "/assets/%2e%2e/server.py", "/assets/..%5cserver.py",
                     "/config/../../Windows/win.ini", "/assets/js/arquivo.exe"):
            with self.subTest(path=path):
                self.assertIsNone(server.resolve_static(path))


class ProxyAllowlistTest(unittest.TestCase):
    def test_bloqueia_dominios_fora_da_allowlist(self):
        for url in ("https://example.com/", "http://calendar.google.com/x.ics",
                    "https://calendar.google.com.evil.com/x", "https://evil.com/?u=calendar.google.com",
                    "file:///C:/Windows/win.ini"):
            with self.subTest(url=url):
                with self.assertRaises(server.Forbidden):
                    server.fetch_allowed(url)


class MascarasTest(unittest.TestCase):
    def test_mascara_email(self):
        self.assertEqual(server.mask_email("fulano@gmail.com"), "fu***@gmail.com")
        self.assertEqual(server.mask_email("sem-arroba"), "***")

    def test_mascara_url_nao_vaza_caminho_secreto(self):
        masked = server.mask_url("https://calendar.google.com/calendar/ical/abc/private-SEGREDO/basic.ics")
        self.assertNotIn("SEGREDO", masked)
        self.assertTrue(masked.startswith("calendar.google.com"))


class ParseEmailTest(unittest.TestCase):
    def test_decodifica_assunto_e_limpa_html(self):
        msg = EmailMessage()
        msg["Subject"] = "Reunião às 15h — confirmação"
        msg["From"] = "Gestor <gestor@empresa.com>"
        msg["Date"] = "Tue, 18 Nov 2026 10:00:00 -0300"
        msg["Message-ID"] = "<abc@empresa.com>"
        msg.set_content("<p>Pode <b>confirmar</b> até sexta?</p><style>.x{}</style>", subtype="html", cte="quoted-printable")
        data = server._parse_message(msg.as_bytes(), 7, False, "eu@gmail.com")
        self.assertEqual(data["assunto"], "Reunião às 15h — confirmação")
        self.assertEqual(data["id"], "<abc@empresa.com>")
        self.assertIn("Pode confirmar até sexta?", data["trecho"])
        self.assertNotIn("<", data["trecho"])
        self.assertFalse(data["lido"])
        self.assertTrue(data["data"].startswith("2026-11-18"))


class HandlerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = server.JarvisServer(("127.0.0.1", 0), server.Handler)
        cls.port = cls.httpd.server_address[1]
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()

    def req(self, method, path, body=None, headers=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        c.request(method, path, body=body, headers=headers or {})
        r = c.getresponse()
        data = r.read()
        c.close()
        return r, data

    def test_health(self):
        r, data = self.req("GET", "/health")
        self.assertEqual(r.status, 200)
        self.assertEqual(json.loads(data)["antena"], "jarvis")

    def test_preflight_cors(self):
        r, _ = self.req("OPTIONS", "/emails")
        self.assertEqual(r.status, 204)
        self.assertEqual(r.getheader("Access-Control-Allow-Origin"), "*")
        self.assertIn("POST", r.getheader("Access-Control-Allow-Methods"))
        self.assertEqual(r.getheader("Access-Control-Allow-Private-Network"), "true")

    def test_proxy_bloqueado(self):
        r, _ = self.req("GET", "/proxy?url=https%3A%2F%2Fexample.com%2F")
        self.assertEqual(r.status, 403)

    def test_imap_host_bloqueado(self):
        body = json.dumps({"host": "evil.com", "usuario": "a@b.com", "senhaApp": "x"})
        r, _ = self.req("POST", "/emails", body, {"Content-Type": "application/json"})
        self.assertEqual(r.status, 403)

    def test_estaticos(self):
        r, data = self.req("GET", "/")
        self.assertEqual(r.status, 200)
        self.assertIn(b"assets/js/core.js", data)
        r, _ = self.req("GET", "/assets/css/jarvis.css")
        self.assertEqual(r.status, 200)
        self.assertEqual(r.getheader("Content-Type"), "text/css; charset=utf-8")
        r, _ = self.req("GET", "/server.py")
        self.assertEqual(r.status, 404)
        r, _ = self.req("GET", "/assets/../server.py")
        self.assertEqual(r.status, 404)

    def test_perfil_sempre_responde(self):
        r, _ = self.req("GET", "/config/perfil.js")
        self.assertEqual(r.status, 200)


if __name__ == "__main__":
    unittest.main()
