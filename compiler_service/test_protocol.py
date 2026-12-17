import unittest
from fastapi.testclient import TestClient
from compiler_service.app import create_app

TOKEN = 'x' * 40
HEADERS = {'Authorization': 'Bearer ' + TOKEN}
SOURCE = {'source': 'void setup(){} void loop(){}'}
GOOD = {'success': True, 'hex': ':00000001FF', 'diagnostics': ''}

class ProtocolTests(unittest.TestCase):
    def client(self, runner=None):
        return TestClient(create_app(TOKEN, runner))
    def test_health(self):
        self.assertEqual(self.client().get('/healthz').json(), {'status':'ok','compiler_enabled':False})
    def test_token_required(self):
        self.assertEqual(self.client(lambda _: GOOD).post('/compile',json=SOURCE).status_code,401)
    def test_wrong_token(self):
        self.assertEqual(self.client(lambda _: GOOD).post('/compile',json=SOURCE,headers={'Authorization':'Bearer bad'}).status_code,401)
    def test_disabled(self):
        self.assertEqual(self.client().post('/compile',json=SOURCE,headers=HEADERS).status_code,503)
    def test_success(self):
        self.assertEqual(self.client(lambda _: GOOD).post('/compile',json=SOURCE,headers=HEADERS).json(),GOOD)
    def test_invalid_source(self):
        for s in [' ', '\x00', 'x'*32001]:
            self.assertEqual(self.client(lambda _: GOOD).post('/compile',json={'source':s},headers=HEADERS).status_code,422)
    def test_extra_fields(self):
        self.assertEqual(self.client(lambda _: GOOD).post('/compile',json={**SOURCE,'board':'other'},headers=HEADERS).status_code,422)
    def test_failure_result(self):
        result={'success':False,'hex':None,'diagnostics':'Syntax error'}
        self.assertEqual(self.client(lambda _:result).post('/compile',json=SOURCE,headers=HEADERS).json(),result)
    def test_oversized_firmware(self):
        self.assertEqual(self.client(lambda _:{**GOOD,'hex':'x'*500001}).post('/compile',json=SOURCE,headers=HEADERS).status_code,502)
    def test_no_exception_leak(self):
        def fail(_): raise RuntimeError('private details')
        r=self.client(fail).post('/compile',json=SOURCE,headers=HEADERS)
        self.assertEqual(r.status_code,502)
        self.assertNotIn('private details',r.text)
    def test_short_token(self):
        with self.assertRaises(ValueError): create_app('short')
    def test_inconsistent_result(self):
        self.assertEqual(self.client(lambda _:{**GOOD,'hex':None}).post('/compile',json=SOURCE,headers=HEADERS).status_code,502)
