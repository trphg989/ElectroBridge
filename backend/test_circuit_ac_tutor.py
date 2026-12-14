import unittest
import math
import json
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from circuit_ac_tutor import ACExplanationRequest, context_for, explain_ac
from circuit_ac_api import router

class ACTutorTests(unittest.TestCase):
    def test_offline(self):
        self.assertEqual(explain_ac(ACExplanationRequest(),api_key='').response_source,'offline')
    def test_rc_cutoff(self):
        q=ACExplanationRequest(topology='rc',capacitance=.0001,output='C',bode_frequency_hz=1/(2*math.pi*.01))
        b=context_for(q)['bode']; self.assertAlmostEqual(b['db'],-3.01029995664); self.assertAlmostEqual(b['phase_degrees'],-45)
    def test_highpass(self):
        q=ACExplanationRequest(topology='rc',capacitance=.0001,output='R',bode_frequency_hz=1/(2*math.pi*.01))
        self.assertAlmostEqual(context_for(q)['bode']['phase_degrees'],45)
    def test_zero(self):
        c=context_for(ACExplanationRequest(source_voltage_rms=0)); self.assertEqual(c['bode']['gain'],1); self.assertIsNone(c['simulation']['current']['phase_degrees'])
    def test_resonance(self):
        q=ACExplanationRequest(topology='rlc',inductance=.1,capacitance=.0001,bode_frequency_hz=1/(2*math.pi*math.sqrt(.1*.0001)))
        c=context_for(q); self.assertAlmostEqual(c['bode']['db'],0); self.assertAlmostEqual(c['kvl_residual_v'],0)
    def test_waveform(self):
        c=context_for(ACExplanationRequest(sample_index=50,waveform_cycles=2)); self.assertAlmostEqual(c['waveform']['voltage_v'],0); self.assertAlmostEqual(c['waveform']['time_seconds'],.005)
    def test_advanced(self):
        self.assertTrue(any('Derivation' in x for x in explain_ac(ACExplanationRequest(beginner_mode=False),api_key='').explanation.steps))
    def test_ai_context(self):
        def generate(prompt,*args):
            self.assertTrue(json.loads(prompt)['solver_result']['success']); return json.dumps(dict(summary='The current is in phase.',steps=['The resistor dissipates energy.'],cautions=[],follow_up_questions=[]))
        with patch('circuit_ac_tutor.english_status',return_value=None): self.assertEqual(explain_ac(ACExplanationRequest(),api_key='test',generator=generate).response_source,'gemini')
    def test_language(self):
        raw=json.dumps(dict(summary='Test',steps=['Test'],cautions=[],follow_up_questions=[]))
        with patch('circuit_ac_tutor.english_status',return_value='non_english_ai_response'): self.assertEqual(explain_ac(ACExplanationRequest(),api_key='test',generator=lambda *a:raw).response_source,'offline')
    def test_retry_quota(self):
        class Error(Exception): code=503
        class Quota(Exception): code=429
        calls=[]
        def gen(*a):
            calls.append(1)
            if len(calls)==1: raise Error()
            raise Quota()
        self.assertEqual(explain_ac(ACExplanationRequest(),api_key='test',generator=gen,sleep=lambda _:None).fallback_reason,'gemini_http_429'); self.assertEqual(len(calls),2)
    def test_api(self):
        app=FastAPI(); app.include_router(router); client=TestClient(app)
        with patch.dict('os.environ',{'GEMINI_API_KEY':'','GOOGLE_API_KEY':''}):
            self.assertEqual(client.post('/api/circuit/ac/explain',json={}).status_code,200)
        for data in ({'output':'C'},{'sample_index':401},{'bode_frequency_hz':0},{'simulation':{}},{'question':' '}): self.assertEqual(client.post('/api/circuit/ac/explain',json=data).status_code,422)
