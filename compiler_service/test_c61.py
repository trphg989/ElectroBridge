import sys
import unittest
from unittest.mock import patch
from subprocess import CompletedProcess, TimeoutExpired
from fastapi.testclient import TestClient
from fastapi import HTTPException
from compiler_service.app import create_app
from compiler_service.request_guard import MAX_BODY
from compiler_service.bounded_process import run_bounded, OutputLimitError
from compiler_service import sandbox_runner as runner
TOKEN='x'*40
HEADERS={'Authorization':'Bearer '+TOKEN}
GOOD={'success':False,'hex':None,'diagnostics':'syntax'}

class IngressTests(unittest.TestCase):
    def setUp(self):
        self.client=TestClient(create_app(TOKEN,lambda _:GOOD))
    def test_auth_before_parse(self):
        self.assertEqual(self.client.post('/compile',content=b'not json').status_code,401)
    def test_large_body(self):
        self.assertEqual(self.client.post('/compile',content=b'x'*(MAX_BODY+1),headers=HEADERS).status_code,413)
    def test_stream_body_limit(self):
        self.assertEqual(self.client.post('/compile',content=iter([b'x'*200001,b'x'*200001]),headers=HEADERS).status_code,413)
    def test_encoding(self):
        self.assertEqual(self.client.post('/compile',json={'source':'abc'},headers={**HEADERS,'Content-Encoding':'gzip'}).status_code,415)
    def test_duplicate_auth(self):
        self.assertEqual(self.client.post('/compile',json={'source':'abc'},headers=[('Authorization','Bearer '+TOKEN)]*2).status_code,401)
    def test_unicode(self):
        self.assertEqual(self.client.post('/compile',json={'source':'😀'*32000},headers=HEADERS).status_code,200)
    def test_invalid_token(self):
        for token in ['é'*40,'x'*40+' ']:
            with self.assertRaises(ValueError): create_app(token)

class BoundedTests(unittest.TestCase):
    def test_echo(self):
        p=run_bounded([sys.executable,'-c','import sys;sys.stdout.buffer.write(sys.stdin.buffer.read())'],input_data=b'abc')
        self.assertEqual(p.stdout,b'abc')
    def test_stdout_limit(self):
        with self.assertRaises(OutputLimitError): run_bounded([sys.executable,'-c','print("x"*100000)'],stdout_limit=1024)
    def test_stderr_limit(self):
        with self.assertRaises(OutputLimitError): run_bounded([sys.executable,'-c','import sys;sys.stderr.write("x"*100000)'],stderr_limit=1024)
    def test_timeout(self):
        with self.assertRaises(TimeoutExpired): run_bounded([sys.executable,'-c','import time;time.sleep(10)'],timeout=.2)

class CleanupTests(unittest.TestCase):
    def setUp(self): runner.CLEANUP_FAILED=False
    def tearDown(self): runner.CLEANUP_FAILED=False
    @patch('compiler_service.sandbox_runner.run_bounded')
    def test_timeout_cleanup(self, call):
        call.side_effect=[CompletedProcess([],0,b'id',b''),TimeoutExpired([],100),CompletedProcess([],0,b'',b'')]
        with self.assertRaises(HTTPException) as cm: runner.run_job({})
        self.assertEqual(cm.exception.status_code,504)
        self.assertEqual(call.call_args.args[0][:3],['docker','rm','-f'])
        self.assertFalse(runner.CLEANUP_FAILED)
    @patch('compiler_service.sandbox_runner.run_bounded')
    def test_cleanup_latch(self, call):
        call.side_effect=[CompletedProcess([],0,b'id',b''),CompletedProcess([],0,b'{}',b''),CompletedProcess([],1,b'',b''),CompletedProcess([],1,b'',b'')]
        for _ in range(2):
            with self.assertRaises(HTTPException) as cm: runner.run_job({})
            self.assertEqual(cm.exception.status_code,503)
        self.assertTrue(runner.CLEANUP_FAILED)
        self.assertEqual(call.call_count,4)
    @patch('compiler_service.sandbox_runner.run_bounded')
    def test_worker_timeout(self, call):
        call.side_effect=[CompletedProcess([],0,b'id',b''),CompletedProcess([],124,b'',b''),CompletedProcess([],0,b'',b'')]
        with self.assertRaises(HTTPException) as cm: runner.run_job({})
        self.assertEqual(cm.exception.status_code,504)
