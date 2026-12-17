import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from arduino_compile_api import router
from production_app import DemoGateway


class HostedDebuggerIntegrationTests(unittest.TestCase):

    def setUp(self):
        self.env = patch.dict(
            'os.environ',
            {'ELECTROBRIDGE_ARDUINO_COMPILE': '0'}
        )
        self.env.start()
        self.addCleanup(self.env.stop)

        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)

        dist = Path(self.temp.name)
        (dist / 'index.html').write_text(
            '<html>ElectroBridge</html>',
            encoding='utf-8'
        )

        self.api = FastAPI()
        self.api.include_router(router)

        self.origin = 'https://demo.example'
        self.password = 'integration-test-only-password'

        gateway = DemoGateway(
            self.api,
            dist,
            self.password,
            [self.origin]
        )

        self.client = TestClient(
            gateway,
            base_url=self.origin
        )

        self.direct = TestClient(self.api)

        self.payload = {
            'source': 'void setup() {} void loop() {}',
            'question': 'Review this sketch',
            'use_ai': False
        }

    def login(self):
        response = self.client.post(
            '/login',
            data={
                'username': 'demo',
                'password': self.password
            },
            headers={'Origin': self.origin},
            follow_redirects=False
        )
        self.assertEqual(response.status_code, 303)

    def test_hosted_debugger_compiler_disabled(self):
        self.login()
        response = self.client.post(
            '/api/arduino/debug',
            json=self.payload,
            headers={'Origin': self.origin}
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()['response_source'],
            'offline'
        )

    def test_hosted_debugger_requires_login(self):
        response = self.client.post(
            '/api/arduino/debug',
            json=self.payload,
            headers={'Origin': self.origin}
        )
        self.assertEqual(response.status_code, 401)

    def test_hosted_debugger_requires_origin(self):
        self.login()
        response = self.client.post(
            '/api/arduino/debug',
            json=self.payload,
            headers={'Origin': 'https://invalid.example'}
        )
        self.assertEqual(response.status_code, 403)

    def test_hosted_compiler_stays_blocked(self):
        self.login()
        response = self.client.post(
            '/api/arduino/compile',
            json={'source': self.payload['source']},
            headers={'Origin': self.origin}
        )
        self.assertEqual(response.status_code, 403)

    def test_direct_debugger_remains_restricted(self):
        response = self.direct.post(
            '/api/arduino/debug',
            json=self.payload
        )
        self.assertEqual(response.status_code, 503)

    def test_header_cannot_grant_hosted_access(self):
        response = self.direct.post(
            '/api/arduino/debug',
            json=self.payload,
            headers={
                'electrobridge_hosted_debug': 'true',
                'X-ElectroBridge-Hosted-Debug': 'true',
                'X-ElectroBridge-Local': '1'
            }
        )
        self.assertEqual(response.status_code, 503)


if __name__ == '__main__':
    unittest.main()
