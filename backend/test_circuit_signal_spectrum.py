import math
import unittest
import numpy as np
from pydantic import ValidationError
from circuit_signal_models import SignalRequest
from circuit_signal_spectrum import SpectrumRequest, analyze_spectrum, coefficients

class SpectrumTests(unittest.TestCase):
    def run_signal(self, kind='sine', **kwargs):
        return analyze_spectrum(SpectrumRequest(signal=SignalRequest(waveform=kind, **kwargs)))
    def test_sine(self):
        r=self.run_signal(); self.assertAlmostEqual(r.harmonics[0].peak_voltage,5); self.assertEqual(r.truncated_thd,0)
    def test_square(self):
        r=self.run_signal('square'); self.assertAlmostEqual(r.harmonics[0].sine,20/math.pi); self.assertEqual(r.harmonics[1].peak_voltage,0)
    def test_triangle(self):
        r=self.run_signal('triangle'); self.assertAlmostEqual(r.harmonics[0].cosine,-40/math.pi**2); self.assertAlmostEqual(r.harmonics[2].cosine,r.harmonics[0].cosine/9)
    def test_saw(self):
        r=self.run_signal('sawtooth'); self.assertAlmostEqual(r.harmonics[1].sine,-5/math.pi)
    def test_pwm(self):
        r=self.run_signal('pwm', duty_cycle=.25, dc_offset=2); self.assertAlmostEqual(r.dc_voltage,3.25); self.assertAlmostEqual(r.harmonics[0].cosine,5/math.pi); self.assertEqual(r.harmonics[3].peak_voltage,0)
    def test_fft_sine(self):
        r=self.run_signal(); self.assertAlmostEqual(r.fft[2].peak_voltage,5); self.assertAlmostEqual(r.fft[2].frequency_hz,50); self.assertLess(max(p.peak_voltage for i,p in enumerate(r.fft) if i!=2),1e-12)
    def test_signed_dc(self):
        r=self.run_signal(dc_offset=-3); self.assertAlmostEqual(r.fft_dc_voltage,-3); self.assertAlmostEqual(r.fft[0].peak_voltage,3)
    def test_endpoint(self):
        r=self.run_signal(cycles=3,samples_per_cycle=101); self.assertEqual(r.sample_count,303); self.assertEqual(len(r.reconstruction),304); self.assertAlmostEqual(r.frequency_resolution_hz,50/3)
    def test_zero(self):
        r=self.run_signal(amplitude=0); self.assertIsNone(r.truncated_thd); self.assertIsNone(r.harmonics[0].phase_deg)
    def test_reconstruction(self):
        r=self.run_signal(dc_offset=2); np.testing.assert_allclose(r.reconstruction,2+5*np.sin(2*np.pi*50*np.array(r.time_seconds)),atol=1e-12)
    def test_phase(self):
        r=self.run_signal(); self.assertAlmostEqual(r.harmonics[0].phase_deg,-90)
    def test_nyquist(self):
        r=self.run_signal('square', cycles=1,samples_per_cycle=102); self.assertAlmostEqual(r.fft[-1].peak_voltage,5/51)
    def test_validation(self):
        with self.assertRaises(ValidationError): SpectrumRequest(signal=SignalRequest(),harmonics=101)
    def test_serialization(self):
        r=self.run_signal('pwm'); self.assertTrue(r.model_dump_json()); self.assertEqual(len(r.fft),401)

if __name__=='__main__': unittest.main()
