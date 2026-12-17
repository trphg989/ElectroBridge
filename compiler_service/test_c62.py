"""C6.2 recovery/admission tests, with fake workers and mocked Docker."""
import asyncio
from pathlib import Path
import tempfile
import threading
import unittest
from subprocess import TimeoutExpired
from unittest.mock import patch
import httpx
from fastapi import HTTPException
from compiler_service.app import create_app
from compiler_service.runtime_guard import RuntimeGuard, preflight
from compiler_service.sandbox_runner import remaining_time

TOKEN = 'x' * 40
HEADERS = {'Authorization': 'Bearer ' + TOKEN}
GOOD = {'success':True,'hex':':0100000001FE\n:00000001FF','diagnostics':''}
BAD = {'success':False,'hex':None,'diagnostics':'syntax error'}


class RuntimeTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.marker = Path(self.tmp.name) / 'state' / 'pending-job'

    def test_success_clears_marker(self):
        def runner(_):
            self.assertTrue(self.marker.exists())
            self.assertNotIn('private sketch', self.marker.read_text())
            return GOOD
        guard=RuntimeGuard(runner,self.marker)
        self.assertEqual(guard('private sketch'),GOOD)
        self.assertFalse(self.marker.exists())
        self.assertFalse(guard.faulted)

    def test_syntax_error_clears_marker(self):
        guard=RuntimeGuard(lambda _:BAD,self.marker)
        self.assertEqual(guard('invalid'),BAD)
        self.assertFalse(self.marker.exists())

    def test_infrastructure_failure_persists(self):
        def fail(_): raise HTTPException(504,'timeout')
        guard=RuntimeGuard(fail,self.marker)
        with self.assertRaises(HTTPException) as cm: guard('test')
        self.assertEqual(cm.exception.status_code,504)
        self.assertTrue(self.marker.exists())
        self.assertTrue(guard.faulted)
        with self.assertRaises(HTTPException) as cm: guard('test')
        self.assertEqual(cm.exception.status_code,503)

    def test_restart_refuses_marker(self):
        self.marker.parent.mkdir()
        self.marker.touch()
        with patch('compiler_service.runtime_guard.docker_text') as docker:
            with self.assertRaises(RuntimeError): preflight(self.marker)
            docker.assert_not_called()
        new=RuntimeGuard(lambda _:self.fail('runner must not run'),self.marker)
        with self.assertRaises(HTTPException) as cm: new('test')
        self.assertEqual(cm.exception.status_code,503)

    @patch('compiler_service.runtime_guard.docker_text',side_effect=['linux','linux/amd64',''])
    def test_preflight_success(self,docker):
        preflight(self.marker)
        self.assertEqual(docker.call_count,3)

    @patch('compiler_service.runtime_guard.docker_text',return_value='windows')
    def test_preflight_wrong_os(self,docker):
        with self.assertRaises(RuntimeError): preflight(self.marker)
        self.assertEqual(docker.call_count,1)

    @patch('compiler_service.runtime_guard.docker_text',side_effect=['linux','linux/arm64'])
    def test_preflight_wrong_image(self,docker):
        with self.assertRaises(RuntimeError): preflight(self.marker)

    @patch('compiler_service.runtime_guard.docker_text',side_effect=['linux','linux/amd64','eb-c2-old'])
    def test_preflight_refuses_orphan(self,docker):
        with self.assertRaises(RuntimeError): preflight(self.marker)
        self.assertEqual(docker.call_count,3)

    @patch('compiler_service.runtime_guard.docker_text',side_effect=TimeoutExpired([],8))
    def test_preflight_docker_unavailable(self,docker):
        with self.assertRaises(TimeoutExpired): preflight(self.marker)

    def test_marker_write_failure(self):
        self.marker.parent.write_text('not a directory')
        guard=RuntimeGuard(lambda _:self.fail('runner must not run'),self.marker)
        with self.assertRaises(HTTPException) as cm: guard('test')
        self.assertEqual(cm.exception.status_code,503)

    def test_marker_unlink_failure(self):
        guard=RuntimeGuard(lambda _:GOOD,self.marker)
        with patch.object(Path,'unlink',side_effect=PermissionError):
            with self.assertRaises(PermissionError): guard('test')
        self.assertTrue(self.marker.exists())
        self.assertTrue(guard.faulted)


class AdmissionTests(unittest.IsolatedAsyncioTestCase):
    async def test_reject_concurrent_before_reading_body(self):
        entered=threading.Event(); release=threading.Event()
        def run(_):
            entered.set()
            if not release.wait(5): raise RuntimeError('test timed out')
            return GOOD
        app=create_app(TOKEN,run)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as c:
            first=asyncio.create_task(c.post('/compile',json={'source':'a'},headers=HEADERS))
            try:
                self.assertTrue(await asyncio.to_thread(entered.wait,2))
                async def should_not_read():
                    self.fail('rejected request body was read')
                    yield b''
                busy=await c.post('/compile',content=should_not_read(),headers=HEADERS)
                self.assertEqual(busy.status_code,429)
                self.assertEqual((await c.post('/compile',content=b'invalid')).status_code,401)
            finally:
                release.set()
                self.assertEqual((await first).status_code,200)
            self.assertEqual((await c.post('/compile',json={'source':'b'},headers=HEADERS)).status_code,200)

    async def test_admission_released_on_invalid_body(self):
        app=create_app(TOKEN,lambda _:GOOD)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as c:
            self.assertEqual((await c.post('/compile',content=b'not json',headers=HEADERS)).status_code,422)
            self.assertEqual((await c.post('/compile',json={'source':'valid'},headers=HEADERS)).status_code,200)


class DeadlineTests(unittest.TestCase):
    @patch('compiler_service.sandbox_runner.time.monotonic',return_value=100)
    def test_caps_budget(self,clock):
        self.assertEqual(remaining_time(150,20),20)
        self.assertEqual(remaining_time(110,20),10)

    @patch('compiler_service.sandbox_runner.time.monotonic',return_value=100)
    def test_expired_budget(self,clock):
        with self.assertRaises(TimeoutExpired): remaining_time(99,20)
