import os
import subprocess
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from arduino_compile_api import router

class CompileTests(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(router)
        self.client = TestClient(app, client=('127.0.0.1', 50000))
        self.headers = {'Origin':'http://127.0.0.1:5174','X-ElectroBridge-Local':'1'}
        self.env = patch.dict(os.environ, {'ELECTROBRIDGE_ARDUINO_COMPILE':'1'})
        self.env.start()
        self.addCleanup(self.env.stop)

    def post(self, source='void setup(){} void loop(){}', headers=None):
        return self.client.post('/api/arduino/compile', json={'source':source}, headers=self.headers if headers is None else headers)

    def test_disabled(self):
        with patch.dict(os.environ, {'ELECTROBRIDGE_ARDUINO_COMPILE':'0'}):
            self.assertEqual(self.post().status_code, 503)

    def test_origin(self):
        self.assertEqual(self.post(headers={'Origin':'https://example.com','X-ElectroBridge-Local':'1'}).status_code,403)

    def test_missing_cli(self):
        with patch('arduino_compile_api.shutil.which', return_value=None):
            self.assertEqual(self.post().status_code,503)

    def test_oversized(self):
        self.assertEqual(self.post('x'*32001).status_code,422)

    def test_success(self):
        def fake(args, **kwargs):
            self.assertIn('arduino:avr:uno',args)
            self.assertFalse(kwargs['shell'])
            sketch = Path(args[-1]) / 'Sketch.ino'
            self.assertIn('void setup()',sketch.read_text())
            out = Path(args[args.index('--output-dir')+1])
            (out/'Sketch.ino.hex').write_text(':020000000000FE\n:00000001FF\n')
            (out/'Sketch.ino.with_bootloader.hex').write_text('wrong')
            return subprocess.CompletedProcess(args,0)
        with patch('arduino_compile_api.shutil.which',return_value='arduino-cli'),patch('arduino_compile_api.subprocess.run',side_effect=fake):
            response=self.post()
            self.assertEqual(response.status_code,200)
            self.assertTrue(response.json()['success'])
            self.assertTrue(response.json()['hex'].startswith(':020000'))

    def test_compile_failure(self):
        def fake(args,**kwargs):
            kwargs['stdout'].write(b'Sketch.ino:2: error: missing semicolon')
            return subprocess.CompletedProcess(args,1)
        with patch('arduino_compile_api.shutil.which',return_value='arduino-cli'),patch('arduino_compile_api.subprocess.run',side_effect=fake):
            data=self.post().json()
            self.assertFalse(data['success'])
            self.assertIsNone(data['hex'])
            self.assertIn('missing semicolon',data['diagnostics'])

    def test_timeout(self):
        with patch('arduino_compile_api.shutil.which',return_value='arduino-cli'),patch('arduino_compile_api.subprocess.run',side_effect=subprocess.TimeoutExpired('cli',90)):
            self.assertEqual(self.post().status_code,504)

    def test_no_artifact(self):
        with patch('arduino_compile_api.shutil.which',return_value='arduino-cli'),patch('arduino_compile_api.subprocess.run',return_value=subprocess.CompletedProcess([],0)):
            self.assertEqual(self.post().status_code,502)

if __name__ == '__main__': unittest.main()
