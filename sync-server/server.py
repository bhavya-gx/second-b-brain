#!/usr/bin/env python3
"""Second B Brain sync server.

A tiny, dependency-free server you can run anywhere Python 3.8+ runs. It keeps one encrypted
file per sync id. It never receives a sync code or any readable data: the app encrypts
everything in the browser and only sends scrambled text.

    python3 server.py

Settings (environment variables, all optional):
    PORT             port to listen on (default 8787)
    HOST             address to bind (default 0.0.0.0)
    DATA_DIR         where the encrypted files are kept (default ./data next to this file)
    ALLOWED_ORIGINS  comma-separated web addresses of the app that may use this server
                     (default https://bhavya-gx.github.io; use * to allow any)
    RATE_PER_MINUTE  requests allowed per visitor per minute (default 120)
    TRUST_PROXY      set to 1 when running behind a reverse proxy, to read the visitor's
                     address from X-Forwarded-For
"""
import hashlib, json, os, re, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

PORT = int(os.environ.get('PORT', '8787'))
HOST = os.environ.get('HOST', '0.0.0.0')
DATA_DIR = os.environ.get('DATA_DIR') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
ORIGINS = [o.strip().rstrip('/') for o in os.environ.get('ALLOWED_ORIGINS', 'https://bhavya-gx.github.io').split(',') if o.strip()]
RATE = int(os.environ.get('RATE_PER_MINUTE', '120'))
TRUST_PROXY = os.environ.get('TRUST_PROXY') == '1'
MAX_BYTES = 3000000
ID = re.compile(r'[0-9a-f]{32}')
DATA = re.compile(r'[A-Za-z0-9+/=]+')
LOCK = threading.Lock()
HITS = {}

def version(data):
    return hashlib.sha256(data.encode()).hexdigest()[:32] if data else None

def read(sync_id):
    try:
        with open(os.path.join(DATA_DIR, sync_id + '.txt'), encoding='ascii') as f:
            return f.read()
    except FileNotFoundError:
        return None

def write(sync_id, data):
    fd, tmp = tempfile.mkstemp(dir=DATA_DIR, prefix='.tmp-')
    with os.fdopen(fd, 'w', encoding='ascii') as f:
        f.write(data)
    os.replace(tmp, os.path.join(DATA_DIR, sync_id + '.txt'))

class Handler(BaseHTTPRequestHandler):
    server_version = 'SecondBBrainSync/1'

    def log_message(self, *args):
        pass

    def visitor(self):
        if TRUST_PROXY and self.headers.get('X-Forwarded-For'):
            return self.headers['X-Forwarded-For'].split(',')[0].strip()
        return self.client_address[0]

    def limited(self):
        now, who = time.time(), self.visitor()
        with LOCK:
            recent = [t for t in HITS.get(who, []) if now - t < 60]
            recent.append(now)
            HITS[who] = recent
            if len(HITS) > 5000:
                for k in [k for k, v in HITS.items() if not v or now - v[-1] > 60]:
                    del HITS[k]
            return len(recent) > RATE

    def send(self, code, body=None):
        self.send_response(code)
        origin = (self.headers.get('Origin') or '').rstrip('/')
        if '*' in ORIGINS:
            self.send_header('Access-Control-Allow-Origin', '*')
        elif origin in ORIGINS:
            self.send_header('Access-Control-Allow-Origin', origin)
        self.send_header('Vary', 'Origin')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Cache-Control', 'no-store')
        payload = b'' if body is None else json.dumps(body).encode()
        if body is not None:
            self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_OPTIONS(self):
        self.send(204)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path in ('/', '/health'):
            return self.send(200, {'ok': True, 'service': 'Second B Brain sync server'})
        if url.path.rstrip('/') != '/api/sync':
            return self.send(404, {'error': 'Not found.'})
        if self.limited():
            return self.send(429, {'error': 'Too many requests. Try again in a minute.'})
        sync_id = (parse_qs(url.query).get('id') or [''])[0]
        if not ID.fullmatch(sync_id):
            return self.send(400, {'error': 'Invalid id.'})
        data = read(sync_id)
        self.send(200, {'data': data, 'version': version(data)})

    def do_POST(self):
        if urlparse(self.path).path.rstrip('/') != '/api/sync':
            return self.send(404, {'error': 'Not found.'})
        if self.limited():
            return self.send(429, {'error': 'Too many requests. Try again in a minute.'})
        try:
            length = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            length = -1
        if length <= 0 or length > MAX_BYTES + 2000:
            return self.send(400, {'error': 'Invalid or oversized data.'})
        try:
            body = json.loads(self.rfile.read(length))
        except ValueError:
            return self.send(400, {'error': 'Invalid request.'})
        if not isinstance(body, dict):
            return self.send(400, {'error': 'Invalid request.'})
        sync_id, data = str(body.get('id') or ''), body.get('data')
        if not ID.fullmatch(sync_id):
            return self.send(400, {'error': 'Invalid id.'})
        if not isinstance(data, str) or not DATA.fullmatch(data) or len(data) > MAX_BYTES:
            return self.send(400, {'error': 'Invalid or oversized data.'})
        with LOCK:
            # The app sends the version it last read. If another device saved in between, it reads and merges again.
            if version(read(sync_id)) != (body.get('version') or None):
                return self.send(409, {'error': 'Changed since last read.'})
            write(sync_id, data)
        self.send(200, {'ok': True})

if __name__ == '__main__':
    os.makedirs(DATA_DIR, exist_ok=True)
    print(f'Second B Brain sync server on http://{HOST}:{PORT}/api/sync  (data in {DATA_DIR}; app origins allowed: {", ".join(ORIGINS)})', flush=True)
    try:
        ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
    except KeyboardInterrupt:
        sys.exit(0)
