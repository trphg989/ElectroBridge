import json
import os
import sys
import types
import unittest
from unittest.mock import patch, MagicMock
from fastapi import FastAPI
from fastapi.testclient import TestClient
from engineering_inspector_api import router

class InspectorAPITests(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(router)
        self.client = TestClient(app)
        self.report = dict(engine="dc", components=[], wires=[], junctions=[], findings=[], summary="No measurements.")

    def post(self, report=None):
        return self.client.post("/api/engineering/explain", json={"context": json.dumps(self.report if report is None else report)})

    def test_bad_json(self):
        self.assertEqual(self.client.post("/api/engineering/explain", json={"context": "not json"}).status_code, 422)

    def test_bad_engine(self):
        self.assertEqual(self.post({**self.report, "engine":"unknown"}).status_code, 422)

    def test_oversized_report(self):
        self.assertEqual(self.post({**self.report, "components":[{}]*51}).status_code, 422)

    def test_oversized_payload(self):
        self.assertEqual(self.client.post("/api/engineering/explain", json={"context":"x"*60001}).status_code,422)

    def test_no_key_fallback(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY":""}):
            res=self.post()
        self.assertEqual(res.status_code,503)
        self.assertIn("Local inspection",res.json()["detail"])

    def mock_sdk(self):
        google=types.ModuleType("google")
        sdk=types.ModuleType("google.genai")
        sdk.types=types.SimpleNamespace(HttpOptions=lambda **kwargs:kwargs, GenerateContentConfig=lambda **kwargs:kwargs)
        sdk.Client=MagicMock()
        google.genai=sdk
        return google,sdk

    def test_configured_mock_success(self):
        google,sdk=self.mock_sdk()
        gen=sdk.Client.return_value.__enter__.return_value.models.generate_content
        gen.return_value=types.SimpleNamespace(text="Review based on the reported findings.")
        with patch.dict(os.environ, {"GEMINI_API_KEY":"test-key"}), patch.dict(sys.modules, {"google":google,"google.genai":sdk}):
            res=self.post()
        self.assertEqual(res.status_code,200)
        self.assertEqual(res.json()["explanation"],"Review based on the reported findings.")
        self.assertNotIn("test-key",str(gen.call_args))
        self.assertIn("untrusted data",gen.call_args.kwargs["config"]["system_instruction"])

    def test_provider_failure_fallback(self):
        google,sdk=self.mock_sdk()
        sdk.Client.side_effect=RuntimeError("private error text")
        with patch.dict(os.environ, {"GEMINI_API_KEY":"test-key"}), patch.dict(sys.modules, {"google":google,"google.genai":sdk}):
            res=self.post()
        self.assertEqual(res.status_code,502)
        self.assertNotIn("private error text",res.text)

if __name__ == "__main__":
    unittest.main()
