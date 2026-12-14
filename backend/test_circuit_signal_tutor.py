import unittest
import json
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError
from circuit_signal_tutor import SignalExplanationRequest, context_for, explain_signal
from circuit_signal_api import router
from circuit_tutor_models import TutorExplanation
from circuit_signal_tutor import math_format_valid

class SignalTutorTests(unittest.TestCase):
    def q(self, **kwargs):
        return SignalExplanationRequest(signal={'waveform':'pwm','duty_cycle':.3}, **kwargs)
    def test_pwm(self):
        self.assertAlmostEqual(context_for(self.q())['measurements']['average_voltage'],1.5)
    def test_fft_cursor(self):
        self.assertEqual(context_for(self.q(view='fft',sample_index=2))['selected']['frequency_hz'],50)
    def test_time_cursor(self):
        self.assertAlmostEqual(context_for(self.q(sample_index=400))['selected']['time_seconds'],.02)
    def test_invalid_cursor(self):
        with self.assertRaises(ValidationError): self.q(view='fft',sample_index=401)
    def test_blank_question(self):
        with self.assertRaises(ValidationError): self.q(question='  ')
    def test_offline(self):
        a=explain_signal(self.q(),api_key=''); self.assertEqual(a.response_source,'offline'); self.assertEqual(a.fallback_reason,'missing_api_key')
    def test_advanced(self):
        self.assertTrue(any('\\sum' in s for s in explain_signal(self.q(beginner_mode=False),api_key='').explanation.steps))
    def test_zero(self):
        q=SignalExplanationRequest(signal={'amplitude':0}); self.assertIsNone(context_for(q)['truncated_thd'])
    def test_gemini(self):
        with patch('circuit_signal_tutor.english_status',return_value=None):
            a=explain_signal(self.q(),api_key='test',generator=lambda *args:'{"summary":"English lesson","steps":["A signal varies with time."],"cautions":[],"follow_up_questions":[]}'); self.assertEqual(a.response_source,'gemini')
    def test_retry(self):
        class Unavailable(Exception): code=503
        def fail(*args): raise Unavailable()
        a=explain_signal(self.q(),api_key='test',generator=fail,sleep=lambda _:None); self.assertEqual(a.fallback_reason,'gemini_http_503')
    def test_api(self):
        app=FastAPI(); app.include_router(router)
        with patch('circuit_signal_api.explain_signal',side_effect=lambda q:explain_signal(q,api_key='')):
            r=TestClient(app).post('/api/circuit/signal/explain',json=self.q().model_dump()); self.assertEqual(r.status_code,200); self.assertEqual(r.json()['response_source'],'offline')

    def test_math_control_characters(self):
        for bad in ('Voltage $5\text{V}$', 'RMS $\frac{5}{2}$', 'Phase $\theta$'):
            with self.subTest(bad=bad):
                self.assertFalse(math_format_valid(TutorExplanation(summary=bad,steps=['Lesson'],cautions=[],follow_up_questions=[])))
    def test_math_valid(self):
        e=TutorExplanation(summary=r'Voltage $5\mathrm{V}$',steps=[r'$$V=\frac{5}{\sqrt{2}}$$'],cautions=[],follow_up_questions=[])
        self.assertTrue(math_format_valid(e))
    def test_math_retry_then_valid(self):
        bad=json.dumps(dict(summary='Voltage $5\text{V}$',steps=['Lesson'],cautions=[],follow_up_questions=[]))
        good=json.dumps(dict(summary=r'Voltage $5\mathrm{V}$',steps=['Lesson'],cautions=[],follow_up_questions=[]))
        with patch('circuit_signal_tutor.english_status',return_value=None):
            responses=iter([bad,good]); a=explain_signal(self.q(),api_key='test',generator=lambda *args:next(responses)); self.assertEqual(a.response_source,'gemini')
    def test_math_fallback(self):
        bad=json.dumps(dict(summary='Voltage 5extV',steps=['Lesson'],cautions=[],follow_up_questions=[]))
        a=explain_signal(self.q(),api_key='test',generator=lambda *args:bad); self.assertEqual(a.response_source,'offline'); self.assertEqual(a.fallback_reason,'invalid_math_format')
    def test_phase_prompt(self):
        def generate(prompt,*args):
            self.assertIn('cosine-reference',prompt)
            return json.dumps(dict(summary='English lesson',steps=['Lesson'],cautions=[],follow_up_questions=[]))
        with patch('circuit_signal_tutor.english_status',return_value=None):
            self.assertEqual(explain_signal(self.q(),api_key='test',generator=generate).response_source,'gemini')
