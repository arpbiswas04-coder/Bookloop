"""Run from the project directory with python3 server/local.py."""
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from app import MAX_BODY, handle, response
from storage import LocalStore

# Opt in with BOOKLOOP_MOBILE_PREVIEW=1, then open /mobile on this server.
MOBILE_PREVIEW = os.environ.get("BOOKLOOP_MOBILE_PREVIEW") == "1"
PHONE = b"""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>BookLoop mobile preview</title><link rel="stylesheet" href="/mobile.css">
<iframe title="BookLoop" src="/#browse" width="390" height="844"></iframe></html>"""
PHONE_STYLE = b"""body{margin:0;display:grid;place-items:center;min-height:100dvh;background:#303030}
iframe{border:0;border-radius:28px;box-shadow:0 0 0 7px #111,0 18px 60px #0007;
max-width:calc(100vw - 24px);max-height:calc(100dvh - 32px)}"""


class Handler(BaseHTTPRequestHandler):
    def serve(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = -1
        if self.headers.get("Host", "").lower().split(":")[0] not in {"localhost", "127.0.0.1"}:
            result = response(403, {"error": "Use localhost or 127.0.0.1."})
        elif length < 0 or length > MAX_BODY or self.headers.get("Transfer-Encoding"):
            result = response(413, {"error": "Invalid or excessive request size."})
        elif MOBILE_PREVIEW and self.command == "GET" and self.path == "/mobile":
            result = response(200, PHONE, "text/html; charset=utf-8")
        elif MOBILE_PREVIEW and self.command == "GET" and self.path == "/mobile.css":
            result = response(200, PHONE_STYLE, "text/css")
        else:
            result = handle(self.server.store, self.command, urlsplit(self.path).path,
                            dict(self.headers.items()), self.rfile.read(length))
        status, headers, body = result
        if MOBILE_PREVIEW and headers["Content-Type"].startswith("text/html"):
            headers["X-Frame-Options"] = "SAMEORIGIN"
            headers["Content-Security-Policy"] = headers["Content-Security-Policy"].replace(
                "frame-ancestors 'none'", "frame-ancestors 'self'"
            )
        self.send_response(status)
        for name, value in headers.items():
            self.send_header(name, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    do_GET = do_POST = serve

    def log_message(self, message, *args):
        # Deliberately omit URLs, headers and form data.
        pass


class Server(ThreadingHTTPServer):
    # Browsers open several connections at once. The default queue of 5 can refuse some.
    request_queue_size = 64


if __name__ == "__main__":
    default = Path(__file__).resolve().parents[1] / ".local"
    db = LocalStore(os.environ.get("BOOKLOOP_DATA", default))
    with Server(("127.0.0.1", int(os.environ.get("PORT", "8000"))), Handler) as http:
        http.store = db
        db.site = f"http://127.0.0.1:{http.server_port}"
        print(f"Local BookLoop demo at http://127.0.0.1:{http.server_port}", flush=True)
        try:
            http.serve_forever()
        except KeyboardInterrupt:
            pass
