"""Single-process, password-protected ElectroBridge demo deployment."""
import os
import json
import re
import asyncio
import secrets
from http.cookies import SimpleCookie, CookieError
from urllib.parse import parse_qs, urlsplit
import hmac
import time
from collections import deque
from pathlib import Path
from starlette.responses import JSONResponse, HTMLResponse, RedirectResponse
from starlette.exceptions import HTTPException
from starlette.staticfiles import StaticFiles

MAX_BODY = 12 * 1024 * 1024
GUEST_TTL = 2 * 3600
GUEST_SESSION_LIMIT = 64
GUEST_CREATIONS_PER_HOUR = 30
GUEST_AI_PER_SESSION = 10
GUEST_AI_PER_HOUR = 30
GUEST_REQUESTS_PER_SESSION = 120
# Guest has access only to known educational endpoints. Shared persistent
# passport records and unknown/future APIs require password authentication.
GUEST_READ = frozenset({'/api/health', '/api/spice/status',
                        '/api/circuit/templates', '/api/circuit/fault/presets'})
GUEST_SIM = frozenset({'/api/circuit/simulate', '/api/spice/simulate',
                       '/api/circuit/ac/simulate', '/api/circuit/transient/simulate',
                       '/api/circuit/signal/simulate', '/api/circuit/signal/spectrum',
                       '/api/circuit/fault/simulate'})
GUEST_AI = frozenset({'/api/identify', '/api/datasheet/analyze', '/api/arduino/debug',
                      '/api/engineering/explain', '/api/circuit/knowledge',
                      '/api/circuit/explain', '/api/circuit/analyze',
                      '/api/circuit/ac/explain', '/api/circuit/transient/explain',
                      '/api/circuit/signal/explain', '/api/circuit/fault/diagnose',
                      '/api/circuit/fault/repair'})

def guest_route_allowed(method, path):
    if method in ('GET', 'HEAD'):
        return path in GUEST_READ or re.fullmatch(r'/api/circuit/templates/[A-Za-z0-9_-]+', path) is not None
    return method == 'POST' and path in (GUEST_SIM | GUEST_AI)

class DemoGateway:
    def __init__(self, api, dist, password, origins, max_writes=60, max_active=4, guest_enabled=False):
        if len(password) < 16:
            raise RuntimeError('Set ELECTROBRIDGE_DEMO_PASSWORD to at least 16 characters.')
        self.api = api
        self.static = StaticFiles(directory=dist, html=True)
        self.password = password.encode('utf-8')
        self.sessions = {}
        self.guest_enabled = guest_enabled
        self.guests = {}
        self.guest_creations = deque()
        self.guest_ai_calls = deque()
        self.failures = deque()
        self.origins = set(origins)
        self.max_writes = max_writes
        self.max_active = max_active
        self.writes = deque()
        self.active = 0

    async def __call__(self, scope, receive, send):
        if scope['type'] == 'websocket':
            return await send({'type':'websocket.close', 'code':1008})
        if scope['type'] != 'http':
            return await self.api(scope, receive, send)
        path = scope['path']
        is_api = path == '/api' or path.startswith('/api/')
        headers = dict(scope['headers'])
        async def secured_send(message):
            if message['type'] == 'http.response.start':
                extra = [(b'x-content-type-options', b'nosniff'), (b'x-frame-options', b'DENY'),
                         (b'referrer-policy', b'same-origin'), (b'permissions-policy', b'camera=(self), microphone=(), geolocation=()'),
                         (b'content-security-policy', b"frame-ancestors 'none'; object-src 'none'; base-uri 'self'")]
                extra.append((b'cache-control', b'no-store'))
                keys = {k for k, _ in extra}
                message = dict(message, headers=[(k,v) for k,v in message.get('headers',[]) if k.lower() not in keys]+extra)
            await send(message)
        async def reject(status, detail, extra=None):
            await JSONResponse({'detail':detail}, status_code=status, headers=extra)(scope, receive, secured_send)
        # Only the exact debugger POST is allowed through the normal gateway.
        # Keep all other Arduino routes disabled, including future compiler routes.
        if path.startswith('/api/arduino/') and not (path == '/api/arduino/debug' and scope['method'] == 'POST'):
            return await reject(403, 'Arduino compilation is disabled in hosted mode.')
        # Public liveness only: no configuration, data, or AI access.
        if path == '/healthz' and scope['method'] in ('GET', 'HEAD'):
            return await JSONResponse({'status':'ok'})(scope, receive, secured_send)
        # Only flat, compiled Vite assets and the favicon are public.
        # No HTML, source maps, API data, or arbitrary static paths are exempt.
        public_asset = scope['method'] in ('GET', 'HEAD') and (
            path == '/favicon.svg' or re.fullmatch(
                r'/assets/[A-Za-z0-9_.-]+\.(?:js|css|woff2?|ttf|otf|svg|png|webp|jpg|jpeg)', path
            ) is not None
        )
        if public_asset:
            try:
                return await self.static(scope, receive, secured_send)
            except HTTPException as exc:
                return await reject(exc.status_code, str(exc.detail))
        method = scope['method']
        now = time.monotonic()
        self.sessions = {k:v for k,v in self.sessions.items() if v > now}
        self.guests = {k:v for k,v in self.guests.items() if v['expires'] > now}
        cookies = SimpleCookie()
        try:
            cookies.load(headers.get(b'cookie', b'').decode('latin1'))
        except CookieError:
            cookies = SimpleCookie()
        token = cookies['eb_session'].value if 'eb_session' in cookies else ''
        guest = self.guests.get(token) if self.guest_enabled else None
        signed_in = token in self.sessions or guest is not None
        origin = headers.get(b'origin', b'').decode('latin1')
        host = headers.get(b'host', b'').decode('latin1').lower()
        valid_origin = origin in self.origins and urlsplit(origin).netloc.lower() == host
        if path == '/guest':
            if not self.guest_enabled:
                return await reject(404, 'Guest access is disabled.')
            if method != 'POST':
                return await reject(405, 'Use Continue as Guest.')
            if not valid_origin:
                return await reject(403, 'Request origin is not allowed.')
            secure = origin.startswith('https://')
            if not secure and urlsplit(origin).hostname not in ('localhost', '127.0.0.1'):
                return await reject(403, 'HTTPS required.')
            if signed_in:
                return await RedirectResponse('/', status_code=303)(scope, receive, secured_send)
            while self.guest_creations and self.guest_creations[0] <= now - 3600:
                self.guest_creations.popleft()
            if len(self.guest_creations) >= GUEST_CREATIONS_PER_HOUR or len(self.guests) >= GUEST_SESSION_LIMIT:
                return await reject(429, 'Guest access is busy. Please sign in or try later.', {'Retry-After':'60'})
            self.guest_creations.append(now)
            new_token = secrets.token_urlsafe(32)
            self.guests[new_token] = {'expires': now + GUEST_TTL, 'ai': 0, 'requests': 0}
            response = RedirectResponse('/', status_code=303)
            response.set_cookie('eb_session', new_token, max_age=GUEST_TTL, path='/', secure=secure, httponly=True, samesite='lax')
            return await response(scope, receive, secured_send)
        if path in ('/login', '/logout'):
            if method == 'GET':
                if path == '/login' and token in self.sessions:
                    return await RedirectResponse('/', status_code=303)(scope, receive, secured_send)
                return await HTMLResponse(login_page(logout=path == '/logout', guest_enabled=self.guest_enabled))(scope, receive, secured_send)
            if method != 'POST':
                return await reject(405, 'Method not allowed.')
            if not valid_origin:
                return await reject(403, 'Request origin is not allowed.')
            secure = origin.startswith('https://')
            if not secure and urlsplit(origin).hostname not in ('localhost', '127.0.0.1'):
                return await reject(403, 'HTTPS required.')
            if path == '/logout':
                self.sessions.pop(token, None)
                self.guests.pop(token, None)
                response = RedirectResponse('/login', status_code=303)
                response.delete_cookie('eb_session', path='/', secure=secure, httponly=True, samesite='lax')
                return await response(scope, receive, secured_send)
            while self.failures and self.failures[0] <= now - 60:
                self.failures.popleft()
            if len(self.failures) >= 10:
                return await reject(429, 'Too many login attempts. Try again in a minute.', {'Retry-After':'60'})
            # Reserve an attempt before awaiting input; includes malformed requests.
            self.failures.append(now)
            if headers.get(b'content-type', b'').split(b';')[0] != b'application/x-www-form-urlencoded':
                return await reject(415, 'Use the sign-in form.')
            body = bytearray()
            try:
                async with asyncio.timeout(10):
                    while True:
                        msg = await receive()
                        if msg['type'] == 'http.disconnect':
                            return
                        body.extend(msg.get('body', b''))
                        if len(body) > 4096:
                            return await reject(413, 'Login request too large.')
                        if not msg.get('more_body', False):
                            break
                form = parse_qs(body.decode('utf-8'), max_num_fields=4)
                supplied = form.get('password', [''])[0].encode('utf-8')
            except (ValueError, TimeoutError):
                return await reject(400, 'Invalid login request.')
            if not (hmac.compare_digest(supplied, self.password) and form.get('username') == ['demo']):
                return await HTMLResponse(login_page(error=True, guest_enabled=self.guest_enabled), status_code=401)(scope, receive, secured_send)
            self.sessions.pop(token, None)
            self.guests.pop(token, None)
            if len(self.sessions) >= 256:
                self.sessions.pop(next(iter(self.sessions)))
            token = secrets.token_urlsafe(32)
            self.sessions[token] = time.monotonic() + 8*3600
            response = RedirectResponse('/', status_code=303)
            response.set_cookie('eb_session', token, max_age=8*3600, path='/', secure=secure, httponly=True, samesite='lax')
            return await response(scope, receive, secured_send)
        if not signed_in:
            if is_api:
                return await reject(401, 'Demo sign-in required. Open /login.')
            if method in ('GET', 'HEAD'):
                return await RedirectResponse('/login', status_code=303)(scope, receive, secured_send)
            return await reject(401, 'Demo sign-in required.')
        if not is_api:
            try:
                return await self.static(scope, receive, secured_send)
            except HTTPException as exc:
                return await reject(exc.status_code, str(exc.detail))
        method = scope['method']
        # Read-only session mode for client-side Passport storage selection.
        # Authenticate first; never return tokens or enable shared DB access.
        if path == '/api/session':
            if method not in ('GET', 'HEAD'):
                return await reject(405, 'Method not allowed.')
            return await JSONResponse({'mode': 'guest' if guest is not None else 'demo'})(scope, receive, secured_send)
        if guest is not None:
            if not guest_route_allowed(method, path):
                return await reject(403, 'This feature requires demo sign-in.')
            if guest['requests'] >= GUEST_REQUESTS_PER_SESSION:
                return await reject(429, 'Guest request limit reached. Please sign in.')
        if method in ('GET','HEAD','OPTIONS'):
            if guest is not None:
                guest['requests'] += 1
            return await self.api(scope, receive, secured_send)
        if not valid_origin:
            return await reject(403, 'Request origin is not allowed.')
        now = time.monotonic()
        while self.writes and self.writes[0] <= now-60:
            self.writes.popleft()
        if len(self.writes) >= self.max_writes or self.active >= self.max_active:
            return await reject(429, 'Demo is busy. Please retry later.', {'Retry-After':'60'})
        try:
            length = int(headers.get(b'content-length', b'0'))
        except ValueError:
            return await reject(400, 'Invalid content length.')
        if length < 0 or length > MAX_BODY:
            return await reject(413, 'Request is too large.')
        if guest is not None:
            if path in GUEST_AI:
                while self.guest_ai_calls and self.guest_ai_calls[0] <= now - 3600:
                    self.guest_ai_calls.popleft()
                if guest['ai'] >= GUEST_AI_PER_SESSION or len(self.guest_ai_calls) >= GUEST_AI_PER_HOUR:
                    return await reject(429, 'Guest AI limit reached. Please sign in or try later.')
                guest['ai'] += 1
                self.guest_ai_calls.append(now)
            guest['requests'] += 1
        self.writes.append(now)
        self.active += 1
        try:
            body = bytearray()
            while True:
                try:
                    message = await asyncio.wait_for(receive(), timeout=15)
                except TimeoutError:
                    return await reject(408, 'Request body timed out.')
                if message['type'] == 'http.disconnect':
                    return
                chunk = message.get('body', b'')
                if len(body)+len(chunk) > MAX_BODY:
                    return await reject(413, 'Request is too large.')
                body.extend(chunk)
                if not message.get('more_body', False):
                    break
            # Guests can inspect local Passport identities in the browser, but
            # may not resolve shared Passport records through circuit AI context.
            if guest is not None and path in ('/api/circuit/analyze', '/api/circuit/knowledge', '/api/circuit/explain'):
                try:
                    payload = json.loads(body)
                except (ValueError, UnicodeError, RecursionError):
                    return await reject(400, 'Invalid circuit request.')
                if isinstance(payload, dict) and payload.get('include_passport_context'):
                    return await reject(403, 'Shared Passport context requires demo sign-in.')
            delivered = False
            async def replay():
                nonlocal delivered
                if not delivered:
                    delivered = True
                    return {'type':'http.request', 'body':bytes(body), 'more_body':False}
                return await receive()
            # Grant hosted debugging only after all gateway checks.
            if path == '/api/arduino/debug' and method == 'POST':
                scope = dict(scope)
                scope['electrobridge_hosted_debug'] = True
            return await self.api(scope, replay, secured_send)
        finally:
            self.active -= 1

def login_page(error=False, logout=False, guest_enabled=False):
    form = ('<h1>Sign out?</h1><form method="post" action="/logout"><button>Sign out</button></form><a href="/">Back to workspace</a>' if logout else
            '<h1>Welcome to ElectroBridge</h1><p>Sign in to your learning workspace.</p>' +
            ('<p role="alert" class="error">Incorrect username or password.</p>' if error else '') +
            '<form method="post" action="/login"><label for="username">Username</label><input id="username" name="username" value="demo" autocomplete="username" required><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required><button>Sign in</button></form>')
    if guest_enabled and not logout:
        form += ('<div style="text-align:center;color:#b8cbdb">or</div>'
                 '<form method="post" action="/guest"><button style="background:transparent;color:#7dd3fc;border:1px solid #7dd3fc">Continue as Guest</button></form>'
                 '<p style="font-size:13px">No account required. Explore with limited AI requests and local Component Passports.</p>')
    return ('''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ElectroBridge | Sign in</title><link rel="icon" href="/favicon.svg"><style>
    *{box-sizing:border-box}body{margin:0;background:#0b1120;color:#e2e8f0;font:16px system-ui,sans-serif;min-height:100vh;display:grid;place-items:center;padding:20px}main{width:min(100%,420px);background:#142436;border:1px solid #405a75;border-radius:18px;padding:28px}h1{font-size:24px}p{color:#b8cbdb}label{display:block;margin:18px 0 6px}input,button{width:100%;font:inherit;min-height:48px;border-radius:8px;padding:12px}input{background:#0b1928;color:#fff;border:1px solid #64748b}button{margin:22px 0 8px;background:#7dd3fc;color:#102030;border:0;font-weight:700;cursor:pointer}a{color:#7dd3fc}.brand{color:#7dd3fc;font-weight:700}.error{color:#fca5a5}footer{margin-top:24px;color:#b8cbdb;font-size:13px}</style></head><body><main><div class="brand">ElectroBridge</div>''' + form + '<footer>AI-powered electronics learning</footer></main></body></html>')


def configured_origins():
    explicit = os.environ.get('ELECTROBRIDGE_DEMO_ORIGINS', '')
    external = os.environ.get('RENDER_EXTERNAL_URL', '').strip().rstrip('/')
    if external:
        parsed = urlsplit(external)
        if parsed.scheme != 'https' or not parsed.hostname or parsed.path or parsed.query or parsed.fragment or parsed.username or parsed.password:
            raise RuntimeError('Invalid Render HTTPS origin.')
        origins = [external]
    else:
        origins = ['http://127.0.0.1:8000', 'http://localhost:8000']
    if explicit.strip():
        origins.extend(v.strip().rstrip('/') for v in explicit.split(',') if v.strip())
    return origins


def create_app():
    from main import app
    dist = Path(__file__).resolve().parent.parent / 'frontend' / 'dist'
    if not (dist / 'index.html').is_file():
        raise RuntimeError('Run npm run build in frontend first.')
    return DemoGateway(app, dist, os.environ.get('ELECTROBRIDGE_DEMO_PASSWORD',''), configured_origins(),
                       guest_enabled=os.environ.get('ELECTROBRIDGE_GUEST_ENABLED') == '1')
