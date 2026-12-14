import json
import unittest
from unittest.mock import patch, Mock
from fastapi import FastAPI
from fastapi.testclient import TestClient
from circuit_templates import create_rc_circuit
from circuit_transient_tutor import RCExplanationRequest, explain_rc
from circuit_transient_api import router

class RCTutorTests(unittest.TestCase):
    def setUp(self):
        self.req = RCExplanationRequest(circuit=create_rc_circuit(), sample_index=20)
        self.raw = json.dumps(dict(summary='The capacitor charges.', steps=['Current decreases.'], cautions=[], follow_up_questions=[]))
    def test_offline(self):
        r=explain_rc(self.req,api_key='')
        self.assertEqual(r.response_source,'offline')
        self.assertIn('3.1606 V', ' '.join(r.explanation.steps))
    def test_advanced(self):
        self.req.beginner_mode=False
        self.assertIn('Derivation',' '.join(explain_rc(self.req,api_key='').explanation.steps))
    def test_invalid_index(self):
        self.req.sample_index=101
        with self.assertRaises(ValueError): explain_rc(self.req,api_key='')
    @patch('circuit_transient_tutor.english_status',return_value=None)
    def test_ai_context(self,_):
        g=Mock(return_value=self.raw)
        self.assertEqual(explain_rc(self.req,api_key='fake',generator=g).response_source,'gemini')
        payload=json.loads(g.call_args.args[0]); self.assertAlmostEqual(payload['solver_result']['selected_sample']['time_seconds'],.1)
        self.assertNotIn('points',payload['solver_result']); self.assertNotIn('source_id',payload['solver_result'])
    @patch('circuit_transient_tutor.english_status',return_value='non_english_ai_response')
    def test_language(self,_):
        self.assertEqual(explain_rc(self.req,api_key='fake',generator=Mock(return_value=self.raw)).response_source,'offline')
    def test_quota(self):
        e=RuntimeError(); e.code=429; g=Mock(side_effect=e)
        self.assertEqual(explain_rc(self.req,api_key='fake',generator=g).fallback_reason,'gemini_http_429'); self.assertEqual(g.call_count,1)
    @patch('circuit_transient_tutor.english_status',return_value=None)
    def test_retry(self,_):
        e=RuntimeError(); e.code=503; g=Mock(side_effect=[e,self.raw])
        self.assertEqual(explain_rc(self.req,api_key='fake',generator=g,sleep=lambda _:None).response_source,'gemini')
    def test_api(self):
        app=FastAPI(); app.include_router(router); client=TestClient(app)
        with patch.dict('os.environ',{'GEMINI_API_KEY':'','GOOGLE_API_KEY':''}):
            body=self.req.model_dump(mode='json'); url='/api/circuit/transient/explain'
            self.assertEqual(client.post(url,json=body).json()['response_source'],'offline')
            body['points']=[]; self.assertEqual(client.post(url,json=body).status_code,422)
