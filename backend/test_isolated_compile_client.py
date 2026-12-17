import unittest
import json
from unittest.mock import patch
import httpx
from fastapi import HTTPException
import isolated_compile_client as c

GOOD={'success':True,'hex':':020000000000FE\n:00000001FF','diagnostics':''}
BAD={'success':False,'hex':None,'diagnostics':'syntax error'}
class ClientTests(unittest.TestCase):
    def request(self, status=200, result=GOOD, error=None, headers=None):
        real=httpx.Client
        def handle(req):
            self.assertEqual(str(req.url), c.URL)
            self.assertEqual(req.headers['authorization'],'Bearer '+'x'*40)
            if error: raise error('failure',request=req)
            return httpx.Response(status,stream=httpx.ByteStream(json.dumps(result).encode()),headers=headers)
        with patch.dict('os.environ',{'ELECTROBRIDGE_COMPILER_TOKEN':'x'*40}),patch.object(c.httpx,'Client',side_effect=lambda **kw:real(transport=httpx.MockTransport(handle),**kw)):
            return c.compile_via_service('void setup(){} void loop(){}')
    def test_success(self): self.assertEqual(self.request(),GOOD)
    def test_syntax_error(self): self.assertEqual(self.request(result=BAD),BAD)
    def test_bad_hex(self):
        for value in [':00000001FF',':02000000000000\n:00000001FF',':0280000000007E\n:00000001FF']:
            with self.assertRaises(HTTPException) as cm: self.request(result={**GOOD,'hex':value})
            self.assertEqual(cm.exception.status_code,502)
    def test_invalid_response(self):
        for value in [{**GOOD,'success':'true'},{**GOOD,'extra':1},{**BAD,'hex':'abc'}]:
            with self.assertRaises(HTTPException) as cm: self.request(result=value)
            self.assertEqual(cm.exception.status_code,502)
    def test_status_mapping(self):
        for actual,expected in [(401,502),(429,429),(503,503),(302,502)]:
            with self.assertRaises(HTTPException) as cm: self.request(status=actual)
            self.assertEqual(cm.exception.status_code,expected)
    def test_timeout(self):
        with self.assertRaises(HTTPException) as cm: self.request(error=httpx.ReadTimeout)
        self.assertEqual(cm.exception.status_code,504)
    def test_connection_error(self):
        with self.assertRaises(HTTPException) as cm: self.request(error=httpx.ConnectError)
        self.assertEqual(cm.exception.status_code,503)
    def test_missing_token(self):
        with patch.dict('os.environ',{'ELECTROBRIDGE_COMPILER_TOKEN':''}):
            with self.assertRaises(HTTPException) as cm: c.compile_via_service('test')
        self.assertEqual(cm.exception.status_code,503)
    def test_large_response(self):
        with self.assertRaises(HTTPException) as cm: self.request(result={**GOOD,'diagnostics':'x'*1000001})
        self.assertEqual(cm.exception.status_code,502)
    def test_secret_not_returned(self):
        with self.assertRaises(HTTPException) as cm: self.request(status=401,result={'detail':'private token'})
        self.assertNotIn('private token',cm.exception.detail)
