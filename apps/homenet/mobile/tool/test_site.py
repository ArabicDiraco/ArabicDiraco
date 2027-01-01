"""The site as the app sees it, from test/content and the pictures of the site. Only for tests: python3 tool/test_site.py"""
import http.server
import pathlib
import urllib.parse

mobile = pathlib.Path(__file__).resolve().parents[1]


class Site(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args):
        super().__init__(*args, directory=mobile.parent / "static")

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        if url.path == "/api/homenet/app":
            lang = "ar" if "lang=ar" in url.query else "en"
            return self.answer(200, (mobile / f"test/content/{lang}.json").read_bytes())
        if url.path.startswith("/api/"):
            return self.answer(401, b'{"error":"Please sign in first."}')
        super().do_GET()

    def answer(self, status, body):
        self.send_response(status)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


http.server.ThreadingHTTPServer(("127.0.0.1", 3005), Site).serve_forever()
