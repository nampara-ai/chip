import json
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BINARY = ROOT.parents[2] / "build/fabric/split"
ASSETS = {"/provider.js": ("provider.js", "text/javascript"),
          "/": ("index.html", "text/html"), "/style.css": ("style.css", "text/css"),
          "/split.js": ("split.js", "text/javascript")}


def solve(data, binary=BINARY):
    durations = data["durations"]
    rounds, cue = data["rounds"], data["cue"]
    if not isinstance(durations, list) or not 1 <= len(durations) <= 12:
        raise ValueError
    if any(type(x) is not int for x in [*durations, rounds, cue]):
        raise ValueError
    if not 1 <= rounds <= 99 or not 0 <= cue <= 65535 or any(not 1 <= x <= 65535 for x in durations):
        raise ValueError
    if rounds * sum(durations) > 86400:
        raise ValueError
    text = subprocess.check_output([binary, str(rounds), str(cue), *map(str, durations)], timeout=10, text=True)
    rows = text.splitlines()
    label, tps, native, scalar, exact, folded, routed = rows.pop().split()
    if label != "end":
        raise RuntimeError
    return dict(events=[list(map(int, row.split())) for row in rows],
                rate=int(tps), native=int(native), scalar=int(scalar),
                certified=int(exact), folded=int(folded), routed=int(routed))


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(5)

    def allowed(self):
        addr = self.headers.get("Host")
        port = self.server.server_port
        return addr in (f"127.0.0.1:{port}", f"localhost:{port}") and self.headers.get("Origin", "http://"+addr) == "http://"+addr

    def reply(self, status, content=b"", mime="text/plain"):
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; img-src 'self' data:")
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        if not self.allowed():
            return self.reply(403)
        if self.path not in ASSETS:
            return self.reply(404)
        name, mime = ASSETS[self.path]
        self.reply(200, (ROOT / name).read_bytes(), mime)

    def do_POST(self):
        if not self.allowed() or self.path != "/timeline":
            return self.reply(403)
        try:
            size = int(self.headers["Content-Length"])
            if not 1 <= size <= 1024 or self.headers.get_content_type() != "application/json":
                return self.reply(400)
            data = json.loads(self.rfile.read(size))
            result = solve(data)
        except (ValueError, TypeError, KeyError):
            return self.reply(400)
        except (OSError, subprocess.SubprocessError, RuntimeError):
            return self.reply(503)
        self.reply(200, json.dumps(result, separators=(",", ":")).encode(), "application/json")


def start(port):
    return HTTPServer(("127.0.0.1", port), Handler)


if __name__ == "__main__":
    with start(int(sys.argv[1]) if len(sys.argv) > 1 else 8077) as server:
        print(f"Split   http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
