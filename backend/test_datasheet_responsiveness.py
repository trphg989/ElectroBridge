"""Exercise the actual main routes and production gateway without live AI or DB."""
import asyncio
import importlib.util
import sys
import tempfile
import threading
import types
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import httpx
from fastapi import APIRouter
from production_app import DemoGateway


class FakeAPIError(Exception):
    def __init__(self, code):
        self.code = code


def isolated_main():
    # Import actual main.py with only external engines/other routers replaced.
    # No real Gemini credentials, DB writes, OpenCV or network are needed.
    engines = {
        'component_finder': types.SimpleNamespace(identify_component=Mock()),
        'datasheet_decoder': types.SimpleNamespace(analyze_datasheet=Mock()),
        'database': types.SimpleNamespace(initialize_database=Mock()),
    }
    for name in ('passport_api', 'circuit_api', 'circuit_transient_api',
                 'circuit_ac_api', 'circuit_signal_api', 'circuit_fault_api',
                 'spice_api', 'engineering_inspector_api', 'arduino_compile_api'):
        engines[name] = types.SimpleNamespace(router=APIRouter())
    sdk = types.ModuleType('google.genai')
    sdk.errors = types.SimpleNamespace(APIError=FakeAPIError)
    google = types.ModuleType('google')
    google.genai = sdk
    engines.update({'google': google, 'google.genai': sdk})
    spec = importlib.util.spec_from_file_location(
        '_datasheet_responsiveness_main', Path(__file__).with_name('main.py'))
    module = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, engines), patch('dotenv.load_dotenv'):
        spec.loader.exec_module(module)
    return module


class DatasheetResponsivenessTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.main = isolated_main()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        Path(tmp.name, 'index.html').write_text('ElectroBridge', encoding='utf-8')
        self.origin = 'https://demo.example'
        self.gateway = DemoGateway(
            self.main.app, tmp.name, 'integration-test-only-password',
            [self.origin], guest_enabled=True)
        self.client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=self.gateway), base_url=self.origin)
        self.addAsyncCleanup(self.client.aclose)
        self.headers = {'Origin': self.origin}
        response = await self.client.post('/guest', headers=self.headers)
        self.assertEqual(response.status_code, 303)

    async def post_pdf(self, content=b'%PDF-1.4\nmock', mime='application/pdf'):
        return await self.client.post(
            '/api/datasheet/analyze', headers=self.headers,
            files={'file': ('NE555.pdf', content, mime)},
            data={'target_component': 'NE555'})

    async def test_health_responds_while_datasheet_worker_is_still_running(self):
        entered, release = threading.Event(), threading.Event()
        loop_thread = threading.get_ident()
        worker_threads = []

        def slow_analysis(pdf, filename, target):
            worker_threads.append(threading.get_ident())
            entered.set()
            # Finite wait so the unpatched implementation fails, not hangs.
            if not release.wait(3):
                raise RuntimeError('Regression: worker blocked health probe.')
            self.assertEqual((pdf, filename, target),
                             (b'%PDF-1.4\nmock', 'NE555.pdf', 'NE555'))
            return {'part_number': target}

        self.main.analyze_datasheet.side_effect = slow_analysis
        pending = asyncio.create_task(self.post_pdf())
        try:
            async with asyncio.timeout(5):
                while not entered.is_set() and not pending.done():
                    await asyncio.sleep(0.01)
            self.assertTrue(entered.is_set())
            self.assertNotEqual(worker_threads, [loop_thread],
                                'Analysis must not run on the ASGI event loop.')
            for path in ('/healthz', '/api/health'):
                response = await asyncio.wait_for(self.client.get(path), 1)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()['status'], 'ok')
                self.assertFalse(pending.done(), 'Analysis must still be running.')
            release.set()
            result = await asyncio.wait_for(pending, 2)
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.json(), {'part_number': 'NE555'})
        finally:
            release.set()
            await asyncio.wait_for(pending, 5)
        self.assertEqual(self.gateway.active, 0)

    async def test_invalid_pdf_never_calls_worker(self):
        for payload, mime in ((b'', 'application/pdf'), (b'not PDF', 'application/pdf'),
                              (b'%PDF-1.4', 'text/plain')):
            self.assertEqual((await self.post_pdf(payload, mime)).status_code, 400)
        self.main.analyze_datasheet.assert_not_called()

    async def test_provider_unavailable_does_not_change_health(self):
        self.main.analyze_datasheet.side_effect = FakeAPIError(503)
        response = await self.post_pdf()
        self.assertEqual(response.status_code, 503)
        self.assertEqual((await self.client.get('/api/health')).json()['status'], 'ok')

    async def test_transport_timeout_is_504(self):
        self.main.analyze_datasheet.side_effect = httpx.ReadTimeout('private detail')
        response = await self.post_pdf()
        self.assertEqual(response.status_code, 504)
        self.assertNotIn('private detail', response.text)
        self.assertEqual((await self.client.get('/api/health')).json()['status'], 'ok')

    async def test_existing_validation_errors_preserved(self):
        self.main.analyze_datasheet.side_effect = ValueError('Invalid or corrupted PDF file.')
        response = await self.post_pdf()
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()['detail'], 'Invalid or corrupted PDF file.')

    async def test_unauthenticated_cannot_start_analysis(self):
        self.client.cookies.clear()
        self.assertEqual((await self.post_pdf()).status_code, 401)
        self.main.analyze_datasheet.assert_not_called()


if __name__ == '__main__':
    unittest.main()
