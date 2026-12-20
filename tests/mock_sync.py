"""Local stand-in for sync-server/api/sync.js, with the same request format. Usage: python3 mock_sync.py 8767"""
import json, sys, re, hashlib
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs
STORE = {}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def out(self, code, obj=None):
        self.send_response(code)
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'); self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Content-Type', 'application/json'); self.end_headers()
        if obj is not None: self.wfile.write(json.dumps(obj).encode())
    def do_OPTIONS(self): self.out(204)
    def do_GET(self):
        u = urlparse(self.path); q = parse_qs(u.query); i = (q.get('id') or [''])[0]
        if u.path == '/dump': return self.out(200, {k: v[:60] for k, v in STORE.items()})
        if not re.fullmatch(r'[0-9a-f]{32}', i): return self.out(400, {'error': 'Invalid id.'})
        d = STORE.get(i); self.out(200, {'data': d, 'version': hashlib.sha1(d.encode()).hexdigest() if d else None})
    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}'); i = str(b.get('id') or ''); d = b.get('data')
        if not re.fullmatch(r'[0-9a-f]{32}', i): return self.out(400, {'error': 'Invalid id.'})
        if not isinstance(d, str) or not re.fullmatch(r'[A-Za-z0-9+/=]+', d) or len(d) > 3000000: return self.out(400, {'error': 'Invalid or oversized data.'})
        cur = STORE.get(i); ver = hashlib.sha1(cur.encode()).hexdigest() if cur else None
        if ver != (b.get('version') or None): return self.out(409, {'error': 'Changed since last read.'})
        STORE[i] = d; self.out(200, {'ok': True})
HTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 8767), H).serve_forever()
