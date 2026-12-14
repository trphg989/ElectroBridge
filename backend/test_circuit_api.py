"""Offline API integration tests, no real Gemini or database."""
import json
import unittest
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from circuit_api import router
from circuit_templates import create_led_circuit, create_rc_circuit
from circuit_tutor import explain_circuit
from circuit_models import CircuitTutorRequest
from circuit_solver import solve_circuit

app = FastAPI(); app.include_router(router)
client = TestClient(app)
PREFIX = '/api/circuit'
GOOD = json.dumps(dict(summary='Explanation',steps=['Use supplied result.'],cautions=[],follow_up_questions=[]))

class CircuitApiTests(unittest.TestCase):
    def setUp(self):
        self.circuit = create_led_circuit().model_dump(mode='json')
        self.request = {'circuit': self.circuit, 'question': 'Explain LED'}
        self.mock = patch('circuit_api.explain_circuit', side_effect=lambda req, **kw: explain_circuit(req, api_key='', **kw))
        self.mock.start(); self.addCleanup(self.mock.stop)
    def test_list(self):
        r=client.get(PREFIX+'/templates'); self.assertEqual(r.status_code,200); self.assertEqual(len(r.json()['items']),5)
    def test_template(self):
        self.assertEqual(client.get(PREFIX+'/templates/led_series').json(),self.circuit)
    def test_unknown(self):
        self.assertEqual(client.get(PREFIX+'/templates/unknown').status_code,404)
    def test_knowledge(self):
        r=client.post(PREFIX+'/knowledge',json=self.circuit); self.assertEqual(r.status_code,200); self.assertFalse(r.json()['simulation_performed'])
    def test_simulate(self):
        r=client.post(PREFIX+'/simulate',json=self.circuit); self.assertEqual(r.status_code,200); self.assertTrue(r.json()['success']); self.assertAlmostEqual(r.json()['node_voltages']['N2'],2)
    def test_unsupported(self):
        r=client.post(PREFIX+'/simulate',json=create_rc_circuit().model_dump(mode='json')); self.assertEqual(r.status_code,200); self.assertFalse(r.json()['supported']); self.assertFalse(r.json()['success'])
    def test_explain(self):
        r=client.post(PREFIX+'/explain',json=self.request); self.assertEqual(r.status_code,200); self.assertEqual(r.json()['response_source'],'offline'); self.assertFalse(r.json()['simulation_performed'])
    def test_analyze(self):
        r=client.post(PREFIX+'/analyze',json=self.request); self.assertEqual(r.status_code,200); d=r.json(); self.assertTrue(d['simulation']['success']); self.assertTrue(d['tutor']['simulation_performed']); self.assertFalse(d['tutor']['passport_context_used']); self.assertEqual(d['tutor']['verification_status'],'unverified')
    def test_analyze_unsupported(self):
        r=client.post(PREFIX+'/analyze',json={'circuit':create_rc_circuit().model_dump(mode='json')}); self.assertEqual(r.status_code,200); self.assertFalse(r.json()['tutor']['simulation_performed'])
    def test_invalid_topology(self):
        self.circuit['nodes']=[]; self.assertEqual(client.post(PREFIX+'/simulate',json=self.circuit).status_code,422)
    def test_reject_forged_result(self):
        self.request['simulation']={'success':True}; self.assertEqual(client.post(PREFIX+'/analyze',json=self.request).status_code,422)
    def test_ai_receives_solver(self):
        def gen(prompt,*args):
            data=json.loads(prompt); self.assertTrue(data['simulation_performed']); self.assertAlmostEqual(data['solver_result']['node_voltages']['N2'],2); return GOOD
        req=CircuitTutorRequest.model_validate(self.request); result=explain_circuit(req,api_key='fake',generator=gen,simulation=solve_circuit(req.circuit)); self.assertEqual(result.response_source,'gemini'); self.assertTrue(result.simulation_performed)
    def test_advanced(self):
        self.request['beginner_mode']=False; self.assertEqual(client.post(PREFIX+'/analyze',json=self.request).json()['tutor']['mode'],'advanced')
    def test_openapi(self):
        self.assertEqual(len([p for p in client.get('/openapi.json').json()['paths'] if p.startswith(PREFIX)]),6)

if __name__=='__main__': unittest.main(verbosity=2)
