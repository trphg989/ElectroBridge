import unittest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from circuit_signal_api import router

class SignalAPITests(unittest.TestCase):
    def setUp(self):
        app=FastAPI(); app.include_router(router); self.client=TestClient(app)
    def test_default(self):
        r=self.client.post('/api/circuit/signal/simulate',json={}); self.assertEqual(r.status_code,200); self.assertAlmostEqual(r.json()['rms_voltage'],5/2**.5)
    def test_pwm(self):
        r=self.client.post('/api/circuit/signal/simulate',json={'waveform':'pwm','duty_cycle':.3}); self.assertEqual(r.status_code,200); self.assertAlmostEqual(r.json()['average_voltage'],1.5)
    def test_invalid_frequency(self):
        self.assertEqual(self.client.post('/api/circuit/signal/simulate',json={'frequency_hz':0}).status_code,422)
    def test_invalid_sampling(self):
        self.assertEqual(self.client.post('/api/circuit/signal/simulate',json={'samples_per_cycle':2001}).status_code,422)
    def test_forged_result(self):
        self.assertEqual(self.client.post('/api/circuit/signal/simulate',json={'rms_voltage':99}).status_code,422)
    def test_spectrum(self):
        r=self.client.post('/api/circuit/signal/spectrum',json={'signal':{'waveform':'square'},'harmonics':5}); self.assertEqual(r.status_code,200); d=r.json(); self.assertEqual(len(d['harmonics']),5); self.assertEqual(len(d['reconstruction']),801); self.assertEqual(d['sample_count'],800)
    def test_harmonic_bounds(self):
        self.assertEqual(self.client.post('/api/circuit/signal/spectrum',json={'signal':{},'harmonics':101}).status_code,422)
    def test_zero(self):
        r=self.client.post('/api/circuit/signal/spectrum',json={'signal':{'amplitude':0}}); self.assertEqual(r.status_code,200); self.assertIsNone(r.json()['truncated_thd'])
