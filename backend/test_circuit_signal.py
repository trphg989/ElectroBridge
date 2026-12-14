import math
import unittest
from pydantic import ValidationError
from circuit_signal_models import SignalRequest
from circuit_signal_solver import generate_signal

class SignalTests(unittest.TestCase):
    def run_signal(self, **kwargs):
        return generate_signal(SignalRequest(**kwargs))
    def test_sine(self):
        r=self.run_signal(); self.assertAlmostEqual(r.rms_voltage,5/math.sqrt(2)); self.assertAlmostEqual(r.samples[100].voltage,5)
    def test_square(self):
        r=self.run_signal(waveform='square'); self.assertEqual(r.rms_voltage,5); self.assertEqual(r.samples[200].voltage,-5)
    def test_triangle(self):
        r=self.run_signal(waveform='triangle'); self.assertAlmostEqual(r.rms_voltage,5/math.sqrt(3)); self.assertEqual(r.samples[200].voltage,5)
    def test_sawtooth(self):
        r=self.run_signal(waveform='sawtooth'); self.assertAlmostEqual(r.rms_voltage,5/math.sqrt(3)); self.assertEqual(r.samples[400].voltage,-5)
    def test_pwm(self):
        r=self.run_signal(waveform='pwm',duty_cycle=.3); self.assertAlmostEqual(r.average_voltage,1.5); self.assertAlmostEqual(r.rms_voltage,5*math.sqrt(.3)); self.assertAlmostEqual(r.pulse_width_seconds,.006)
    def test_pwm_offset(self):
        r=self.run_signal(waveform='pwm',dc_offset=-2,duty_cycle=.3); self.assertAlmostEqual(r.rms_voltage,math.sqrt(.3*9+.7*4)); self.assertEqual(r.minimum_voltage,-2)
    def test_offset(self):
        r=self.run_signal(dc_offset=2); self.assertAlmostEqual(r.rms_voltage,math.sqrt(4+12.5)); self.assertEqual(r.peak_absolute_voltage,7)
    def test_zero(self):
        r=self.run_signal(amplitude=0,dc_offset=-3); self.assertEqual(r.rms_voltage,3); self.assertEqual(r.peak_to_peak_voltage,0)
    def test_time(self):
        r=self.run_signal(frequency_hz=100,cycles=3,samples_per_cycle=100); self.assertEqual(len(r.samples),301); self.assertAlmostEqual(r.samples[-1].time_seconds,.03); self.assertEqual(r.sample_rate_hz,10000)
    def test_endpoint(self):
        for kind in ['sine','square','triangle','sawtooth','pwm']:
            r=self.run_signal(waveform=kind); self.assertEqual(r.samples[0].voltage,r.samples[-1].voltage)
    def test_bad_input(self):
        for kwargs in [dict(frequency_hz=0),dict(amplitude=-1),dict(duty_cycle=1),dict(cycles=11),dict(samples_per_cycle=99),dict(dc_offset=float('nan')),dict(waveform='noise'),dict(forged=1),dict(cycles=1.5)]:
            with self.subTest(kwargs=kwargs), self.assertRaises(ValidationError): SignalRequest(**kwargs)
    def test_bounds(self):
        r=self.run_signal(frequency_hz=1e6,cycles=10,samples_per_cycle=2000,amplitude=1e4); self.assertEqual(len(r.samples),20001); self.assertTrue(math.isfinite(r.rms_voltage))
    def test_statistics_independent_of_sampling(self):
        a=self.run_signal(waveform='pwm',duty_cycle=.137,samples_per_cycle=100); b=self.run_signal(waveform='pwm',duty_cycle=.137,samples_per_cycle=2000); self.assertEqual(a.rms_voltage,b.rms_voltage)
    def test_json(self):
        r=self.run_signal(); self.assertIn('samples',r.model_dump_json())

if __name__=='__main__': unittest.main()
