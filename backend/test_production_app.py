import tempfile
import unittest
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from production_app import DemoGateway, MAX_BODY, configured_origins
from unittest.mock import patch
import os

class GatewayTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        Path(self.tmp.name,'index.html').write_text('<h1>ElectroBridge</h1>')
        assets = Path(self.tmp.name, 'assets'); assets.mkdir()
        (assets / 'LearningJourney-test.js').write_text('export default 1;')
        (assets / 'index-test.css').write_text('body {}')
        (assets / 'index-test.js.map').write_text('{}')
        Path(self.tmp.name, 'favicon.svg').write_text('<svg/>')
        api = FastAPI()
        @api.get('/api/health')
        def health(): return {'status':'ok'}
        @api.post('/api/echo')
        async def echo(request: Request): return {'body':(await request.body()).decode()}
        @api.post('/api/arduino/debug')
        async def debug(request: Request): return {'body':(await request.body()).decode()}
        @api.post('/api/arduino/compile')
        def compile_route(): return {'unexpected':True}
        self.gateway = DemoGateway(api,self.tmp.name,'test-password-123456',['https://demo.example'],max_writes=2)
        self.client = TestClient(self.gateway, base_url="https://demo.example")
        self.auth = ('demo','test-password-123456')
        self.origin = {'Origin':'https://demo.example'}
    def login(self):
        return self.client.post('/login', headers=self.origin, data={'username':self.auth[0], 'password':self.auth[1]}, follow_redirects=False)
    def signed(self):
        self.assertEqual(self.login().status_code,303)
        return self.client
    def tearDown(self):
        self.client.close(); self.tmp.cleanup()
    def test_session_mode(self):
        self.assertEqual(self.client.get('/api/session').status_code,401)
        c = self.signed()
        r = c.get('/api/session')
        self.assertEqual(r.json(), {'mode':'demo'})
        self.assertIn('no-store',r.headers['cache-control'])
        self.assertEqual(c.post('/api/session',headers=self.origin).status_code,405)
    def test_neutral_branding(self):
        for path in ('/login','/logout'):
            self.assertNotIn('Ryze Hacks 2026',self.client.get(path).text)
    def test_password_required(self): self.assertEqual(self.client.get('/',follow_redirects=False).status_code,303)
    def test_api_protected(self): self.assertEqual(self.client.get('/api/health').status_code,401)
    def test_static(self): self.assertIn('ElectroBridge',self.signed().get('/').text)
    def test_health(self): self.assertEqual(self.signed().get('/api/health').json(),{'status':'ok'})
    def test_security_headers(self): self.assertEqual(self.signed().get('/').headers['x-frame-options'],'DENY')
    def test_origin_rejected(self): self.assertEqual(self.signed().post('/api/echo',headers={'Origin':'https://evil.example'}).status_code,403)
    def test_body_replayed(self): self.assertEqual(self.signed().post('/api/echo',headers=self.origin,content='hello').json(),{'body':'hello'})
    def test_size_limit(self): self.assertEqual(self.signed().post('/api/echo',headers=self.origin|{'Content-Length':str(MAX_BODY+1)},content='x').status_code,413)
    def test_rate(self):
        for _ in range(2): self.assertEqual(self.signed().post('/api/echo',headers=self.origin).status_code,200)
        self.assertEqual(self.signed().post('/api/echo',headers=self.origin).status_code,429)
    def test_docs_hidden(self): self.assertEqual(self.signed().get('/docs').status_code,404)
    def test_short_password_rejected(self):
        with self.assertRaises(RuntimeError): DemoGateway(None,self.tmp.name,'short',[])

    def test_public_js(self): self.assertEqual(self.client.get('/assets/LearningJourney-test.js').status_code,200)
    def test_public_css(self): self.assertEqual(self.client.get('/assets/index-test.css').status_code,200)
    def test_public_favicon(self): self.assertEqual(self.client.get('/favicon.svg').status_code,200)
    def test_public_head(self): self.assertEqual(self.client.head('/assets/LearningJourney-test.js').status_code,200)
    def test_source_map_protected(self): self.assertEqual(self.client.get('/assets/index-test.js.map',follow_redirects=False).status_code,303)
    def test_index_protected(self): self.assertEqual(self.client.get('/index.html',follow_redirects=False).status_code,303)
    def test_asset_post_protected(self): self.assertEqual(self.client.post('/assets/LearningJourney-test.js').status_code,401)
    def test_api_asset_path_protected(self): self.assertEqual(self.client.get('/api/assets/index-test.css').status_code,401)
    def test_missing_asset(self): self.assertEqual(self.client.get('/assets/missing.js').status_code,404)

    def test_login_form(self): self.assertIn('autocomplete="current-password"',self.client.get('/login').text)
    def test_cookie_flags(self):
        h=self.login().headers['set-cookie'].lower()
        for flag in ('httponly','secure','samesite=lax','max-age=28800'): self.assertIn(flag,h)
    def test_bad_password(self):
        r=self.client.post('/login',headers=self.origin,data={'username':'demo','password':'wrong'})
        self.assertEqual(r.status_code,401); self.assertNotIn('set-cookie',r.headers)
    def test_login_origin(self): self.assertEqual(self.client.post('/login',data={'username':'demo','password':self.auth[1]}).status_code,403)
    def test_logout(self):
        self.login(); self.client.post('/logout',headers=self.origin,follow_redirects=False)
        self.assertEqual(self.client.get('/api/health').status_code,401)
    def test_expired(self):
        self.login(); self.gateway.sessions={k:0 for k in self.gateway.sessions}
        self.assertEqual(self.client.get('/api/health').status_code,401)
    def test_login_limit(self):
        for _ in range(10): self.assertEqual(self.client.post('/login',headers=self.origin,data={'username':'demo','password':'wrong'}).status_code,401)
        self.assertEqual(self.login().status_code,429)
    def test_local_cookie(self):
        self.gateway.origins.add('http://127.0.0.1:8000')
        with TestClient(self.gateway,base_url='http://127.0.0.1:8000') as c:
            r=c.post('/login',headers={'Origin':'http://127.0.0.1:8000'},data={'username':'demo','password':self.auth[1]},follow_redirects=False)
            self.assertEqual(r.status_code,303); self.assertNotIn('secure',r.headers['set-cookie'].lower()); self.assertEqual(c.get('/api/health').status_code,200)
    def test_form_referrer_policy(self):
        for path in ('/login','/logout'):
            self.assertEqual(self.client.get(path).headers['referrer-policy'],'same-origin')
    def test_null_origin_rejected(self):
        self.assertEqual(self.client.post('/login',headers={'Origin':'null'},data={'username':'demo','password':self.auth[1]}).status_code,403)
    def test_mismatched_host_rejected(self):
        self.assertEqual(self.client.post('/login',headers=self.origin|{'Host':'other.example'},data={'username':'demo','password':self.auth[1]}).status_code,403)

    def test_public_liveness_is_minimal(self):
        self.assertEqual(self.client.get('/healthz').json(), {'status':'ok'})
        self.assertEqual(self.client.get('/api/health').status_code, 401)
    def test_liveness_post_not_public(self):
        self.assertEqual(self.client.post('/healthz').status_code, 401)
    def test_render_origin(self):
        with patch.dict(os.environ, {'RENDER_EXTERNAL_URL':'https://demo.example/'}, clear=True):
            self.assertEqual(configured_origins(), ['https://demo.example'])
    def test_local_origins(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertIn('http://127.0.0.1:8000', configured_origins())
    def test_render_invalid_origin(self):
        with patch.dict(os.environ, {'RENDER_EXTERNAL_URL':'http://demo.example'}, clear=True):
            with self.assertRaises(RuntimeError): configured_origins()
    def test_render_login_and_write(self):
        with patch.dict(os.environ, {'RENDER_EXTERNAL_URL':'https://demo.example'}, clear=True):
            self.gateway.origins = set(configured_origins())
        self.assertIn('secure', self.login().headers['set-cookie'].lower())
        self.assertEqual(self.client.post('/api/echo', headers=self.origin, content='cloud').json(), {'body':'cloud'})

    def test_hosted_compiler_blocked(self):
        c = self.signed()
        for path in ('/api/arduino/compile', '/api/arduino/compile/', '/api/arduino/future'):
            r = c.post(path, headers=self.origin | {'x-electrobridge-local':'1'})
            self.assertEqual(r.status_code, 403)
            self.assertEqual(r.headers['x-content-type-options'], 'nosniff')
    def test_hosted_debug_requires_login(self):
        self.assertEqual(self.client.post('/api/arduino/debug', headers=self.origin).status_code, 401)
    def test_hosted_debug_requires_origin(self):
        self.assertEqual(self.signed().post('/api/arduino/debug').status_code, 403)
    def test_hosted_debug_body_and_rate(self):
        c = self.signed()
        self.assertEqual(c.post('/api/arduino/debug', headers=self.origin | {'Content-Length':str(MAX_BODY+1)}, content='x').status_code, 413)
        for _ in range(2):
            self.assertEqual(c.post('/api/arduino/debug', headers=self.origin, content='hello').json(), {'body':'hello'})
        self.assertEqual(c.post('/api/arduino/debug', headers=self.origin).status_code, 429)
    def test_hosted_debug_exact_post_only(self):
        c = self.signed()
        self.assertEqual(c.get('/api/arduino/debug').status_code, 403)
        self.assertEqual(c.post('/api/arduino/debug/', headers=self.origin).status_code, 403)

class GuestGatewayTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        Path(self.tmp.name, 'index.html').write_text('ElectroBridge')
        api = FastAPI()
        @api.get('/api/health')
        def health(): return {'status':'ok'}
        @api.post('/api/arduino/debug')
        async def debug(request: Request):
            return {'hosted': request.scope.get('electrobridge_hosted_debug', False)}
        @api.post('/api/spice/simulate')
        def simulate(): return {'ok':True}
        @api.post('/api/circuit/analyze')
        def analyze(): return {'ok':True}
        @api.get('/api/passports')
        def passports(): return {'private':True}
        self.gateway = DemoGateway(api, self.tmp.name, 'test-password-123456',
                                   ['https://demo.example'], max_writes=100, guest_enabled=True)
        self.client = TestClient(self.gateway, base_url='https://demo.example')
        self.origin = {'Origin':'https://demo.example'}
    def tearDown(self):
        self.client.close(); self.tmp.cleanup()
    def guest(self):
        r = self.client.post('/guest', headers=self.origin, follow_redirects=False)
        self.assertEqual(r.status_code,303)
        return r
    def test_guest_session_mode_and_upgrade(self):
        self.assertEqual(self.client.get('/api/session').status_code,401)
        self.guest()
        with patch('production_app.GUEST_REQUESTS_PER_SESSION',1):
            for _ in range(3):
                r = self.client.get('/api/session')
                self.assertEqual(r.json(),{'mode':'guest'})
                self.assertIn('no-store',r.headers['cache-control'])
            self.assertEqual(self.client.get('/api/health').status_code,200)
        self.assertEqual(self.client.post('/login',headers=self.origin,data={'username':'demo','password':'test-password-123456'},follow_redirects=False).status_code,303)
        self.assertEqual(self.client.get('/api/session').json(),{'mode':'demo'})
    def test_guest_shared_passport_writes_still_blocked(self):
        self.guest()
        for method,path in [('GET','/api/passports'),('POST','/api/passports'),('PATCH','/api/passports/private'),('DELETE','/api/passports/private'),('POST','/api/passports/private/sources')]:
            self.assertEqual(self.client.request(method,path,headers=self.origin).status_code,403)
    def test_guest_shared_context_blocked(self):
        self.guest()
        self.assertEqual(self.client.post('/api/circuit/analyze',headers=self.origin,json={'include_passport_context':True}).status_code,403)
        self.assertEqual(self.client.post('/api/circuit/analyze',headers=self.origin,json={'include_passport_context':False}).status_code,200)
    def test_guest_disabled_default(self):
        self.gateway.guest_enabled = False
        self.assertNotIn('Continue as Guest', self.client.get('/login').text)
        self.assertEqual(self.client.post('/guest',headers=self.origin).status_code,404)
    def test_guest_button(self):
        self.assertIn('Continue as Guest', self.client.get('/login').text)
    def test_guest_origin_and_method(self):
        self.assertEqual(self.client.get('/guest').status_code,405)
        for headers in ({}, {'Origin':'null'}, {'Origin':'https://evil.example'}, self.origin | {'Host':'evil.example'}):
            self.assertEqual(self.client.post('/guest',headers=headers).status_code,403)
    def test_guest_cookie_and_workspace(self):
        h = self.guest().headers['set-cookie'].lower()
        for flag in ('httponly','secure','samesite=lax','max-age=7200'): self.assertIn(flag,h)
        self.assertEqual(self.client.get('/').status_code,200)
        self.assertEqual(self.client.get('/api/health').status_code,200)
    def test_guest_cannot_reset_quota(self):
        self.guest(); token = self.client.cookies.get('eb_session')
        self.guest(); self.assertEqual(self.client.cookies.get('eb_session'), token)
        self.assertEqual(len(self.gateway.guests),1)
    def test_guest_expiry_and_logout(self):
        self.guest(); self.client.post('/logout',headers=self.origin,follow_redirects=False)
        self.assertEqual(self.client.get('/api/health').status_code,401)
        self.guest(); next(iter(self.gateway.guests.values()))['expires'] = 0
        self.assertEqual(self.client.get('/api/health').status_code,401)
    def test_guest_creation_limit(self):
        with patch('production_app.GUEST_CREATIONS_PER_HOUR',1):
            self.guest(); self.client.cookies.clear()
            self.assertEqual(self.client.post('/guest',headers=self.origin).status_code,429)
    def test_guest_ai_limit_and_simulation(self):
        self.guest()
        with patch('production_app.GUEST_AI_PER_SESSION',2):
            for _ in range(2):
                self.assertEqual(self.client.post('/api/arduino/debug',headers=self.origin).json(),{'hosted':True})
            self.assertEqual(self.client.post('/api/arduino/debug',headers=self.origin).status_code,429)
            self.assertEqual(self.client.post('/api/spice/simulate',headers=self.origin).status_code,200)
    def test_guest_global_ai_limit_across_sessions(self):
        with patch('production_app.GUEST_AI_PER_HOUR',1):
            self.guest(); self.assertEqual(self.client.post('/api/arduino/debug',headers=self.origin).status_code,200)
            self.client.cookies.clear(); self.guest()
            self.assertEqual(self.client.post('/api/arduino/debug',headers=self.origin).status_code,429)
    def test_guest_request_limit(self):
        self.guest()
        with patch('production_app.GUEST_REQUESTS_PER_SESSION',1):
            self.assertEqual(self.client.get('/api/health').status_code,200)
            self.assertEqual(self.client.get('/api/health').status_code,429)
    def test_guest_block_shared_and_unknown(self):
        self.guest()
        for path in ('/api/passports','/api/unknown','/api/circuit/templates/../unknown'):
            self.assertEqual(self.client.get(path).status_code,403)
        self.assertEqual(self.client.post('/api/arduino/compile',headers=self.origin).status_code,403)
        self.assertEqual(self.client.post('/api/arduino/debug').status_code,403)
    def test_demo_upgrade_and_no_guest_downgrade(self):
        self.guest(); old=self.client.cookies.get('eb_session')
        self.assertEqual(self.client.post('/login',headers=self.origin,data={'username':'demo','password':'test-password-123456'},follow_redirects=False).status_code,303)
        self.assertNotIn(old,self.gateway.guests)
        self.assertEqual(self.client.get('/api/passports').status_code,200)
        self.guest(); self.assertEqual(self.client.get('/api/passports').status_code,200)
