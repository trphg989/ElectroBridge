import unittest
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from circuit_fault_api import router, presets
from circuit_fault_tutor import DiagnosisRequest, diagnose

class FaultTutorTest(unittest.TestCase):
    def setUp(self):
        self.items=presets()['items']
        self.q=DiagnosisRequest(**self.items[0]['request'].model_dump(),use_ai=True)
        app=FastAPI(); app.include_router(router); self.client=TestClient(app)
    def test_offline_all(self):
        for item in self.items:
            d=diagnose(DiagnosisRequest(**item['request'].model_dump()),api_key='')
            self.assertEqual(d.response_source,'offline'); self.assertTrue(d.repair_verified)
    def test_numbers(self):
        d=diagnose(self.q,api_key='')
        self.assertIn('30 mA',' '.join(d.evidence.steps))
    def test_opt_out(self):
        q=self.q.model_copy(update={'use_ai':False})
        def fail(*a): self.fail('AI must not be called')
        self.assertEqual(diagnose(q,api_key='test',generator=fail).fallback_reason,'ai_not_requested')
    def test_mock_ai(self):
        raw='{"summary":"The current exceeds the supplied rating.","steps":["Restore the original resistor."],"cautions":[],"follow_up_questions":[]}'
        with patch('circuit_fault_tutor.english_status',return_value=None):
            d=diagnose(self.q,api_key='test',generator=lambda *a:raw)
        self.assertEqual(d.response_source,'gemini'); self.assertTrue(d.repair_verified)
    def test_invalid_ai(self):
        self.assertEqual(diagnose(self.q,api_key='test',generator=lambda *a:'bad').response_source,'offline')
    def test_language_rejection(self):
        raw='{"summary":"Tiếng Việt","steps":["Test"],"cautions":[],"follow_up_questions":[]}'
        self.assertEqual(diagnose(self.q,api_key='test',generator=lambda *a:raw).response_source,'offline')
    def test_api_diagnosis(self):
        r=self.client.post('/api/circuit/fault/diagnose',json=self.items[0]['request'].model_dump(mode='json'))
        self.assertEqual(r.status_code,200,r.text); self.assertEqual(r.json()['response_source'],'offline')
    def test_api_repair_all(self):
        for item in self.items:
            r=self.client.post('/api/circuit/fault/repair',json=item['request'].model_dump(mode='json'))
            self.assertEqual(r.status_code,200,r.text); self.assertTrue(r.json()['verified'])
    def test_invalid_target(self):
        q=self.items[0]['request'].model_dump(mode='json'); q['fault']['component_id']='missing'
        for path in ('diagnose','repair'):
            self.assertEqual(self.client.post('/api/circuit/fault/'+path,json=q).status_code,422)
    def test_not_observed(self):
        q=self.q.model_copy(deep=True); q.fault.value=200
        d=diagnose(q,api_key=''); self.assertIn('Requested rating violation was not observed.',' '.join(d.evidence.steps))
