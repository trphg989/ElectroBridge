"""Bounded, authenticated ingress for the loopback compiler service."""
import asyncio
import secrets
import threading
from starlette.responses import JSONResponse

MAX_BODY = 400_000  # accommodates escaped 32,000-character Unicode sketches
BODY_TIMEOUT = 5

class CompileIngress:
    def __init__(self, app, token):
        self.app = app
        self.expected = ('Bearer ' + token).encode('ascii')
        self.admission = threading.Lock()

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http' or scope['path'] != '/compile' or scope['method'] != 'POST':
            return await self.app(scope, receive, send)
        async def reject(status, detail):
            await JSONResponse({'detail': detail}, status_code=status)(scope, receive, send)
        headers = scope['headers']
        auth = [v for k,v in headers if k == b'authorization']
        if len(auth) != 1 or not secrets.compare_digest(auth[0], self.expected):
            return await reject(401, 'Compiler authentication required.')
        if not self.admission.acquire(blocking=False):
            return await reject(429, 'Compiler busy. Try again later.')
        try:
            await self.accepted(scope, receive, send, headers, reject)
        finally:
            self.admission.release()

    async def accepted(self, scope, receive, send, headers, reject):
        lengths = [v for k,v in headers if k == b'content-length']
        if lengths:
            if len(lengths) != 1 or not lengths[0].isdigit() or len(lengths[0]) > 10:
                return await reject(400, 'Invalid content length.')
            if int(lengths[0]) > MAX_BODY:
                return await reject(413, 'Request too large.')
        enc = [v.lower() for k,v in headers if k == b'content-encoding']
        if enc and enc != [b'identity']:
            return await reject(415, 'Unsupported content encoding.')
        body = bytearray()
        try:
            async with asyncio.timeout(BODY_TIMEOUT):
                while True:
                    msg = await receive()
                    if msg['type'] == 'http.disconnect':
                        return
                    chunk = msg.get('body', b'')
                    if len(body) + len(chunk) > MAX_BODY:
                        return await reject(413, 'Request too large.')
                    body.extend(chunk)
                    if not msg.get('more_body', False):
                        break
        except TimeoutError:
            return await reject(408, 'Request body timed out.')
        if lengths and len(body) != int(lengths[0]):
            return await reject(400, 'Invalid content length.')
        delivered = False
        async def replay():
            nonlocal delivered
            if not delivered:
                delivered = True
                return {'type':'http.request','body':bytes(body),'more_body':False}
            return await receive()
        await self.app(scope, replay, send)
