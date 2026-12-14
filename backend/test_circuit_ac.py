import math
import unittest
from pydantic import ValidationError
from circuit_ac_models import ACSeriesRequest
from circuit_ac_solver import solve_ac_series


class ACSeriesTests(unittest.TestCase):
    def solve(self, **kw):
        return solve_ac_series(ACSeriesRequest(**kw))

    def test_default(self):
        a=self.solve()
        self.assertAlmostEqual(a.current.magnitude, .05)
        self.assertAlmostEqual(a.real_power, .25)
        self.assertEqual(a.power_factor, 1)

    def test_rc(self):
        a=self.solve(topology='rc', capacitance=100e-6)
        self.assertAlmostEqual(a.capacitive_reactance, 1/(2*math.pi*50*100e-6))
        self.assertGreater(a.current.phase_degrees, 0)
        self.assertLess(a.reactive_power, 0)

    def test_rl(self):
        a=self.solve(topology='rl', inductance=.1)
        self.assertAlmostEqual(a.inductive_reactance, 10*math.pi)
        self.assertLess(a.current.phase_degrees, 0)
        self.assertGreater(a.reactive_power, 0)

    def test_resonance(self):
        l,c=.1,100e-6
        f=1/(2*math.pi*math.sqrt(l*c))
        a=self.solve(topology='rlc', inductance=l, capacitance=c, frequency_hz=f)
        self.assertAlmostEqual(a.impedance.magnitude,100)
        self.assertAlmostEqual(a.reactive_power,0)
        self.assertAlmostEqual(a.power_factor,1)
        self.assertAlmostEqual(a.resonant_frequency_hz,f)

    def test_kvl(self):
        for topology,kw in [('r',{}),('rc',{'capacitance':1e-4}),('rl',{'inductance':.1}),('rlc',{'capacitance':1e-4,'inductance':.1})]:
            a=self.solve(topology=topology,**kw)
            v=sum(complex(p.real,p.imaginary) for p in [a.resistor_voltage,a.inductor_voltage,a.capacitor_voltage] if p is not None)
            self.assertAlmostEqual(v.real,5)
            self.assertAlmostEqual(v.imag,0)

    def test_power(self):
        a=self.solve(topology='rlc', inductance=.2, capacitance=.0001)
        self.assertAlmostEqual(a.real_power,a.current.magnitude**2*100)
        self.assertAlmostEqual(a.apparent_power,math.hypot(a.real_power,a.reactive_power))

    def test_zero_source(self):
        a=self.solve(source_voltage_rms=0)
        self.assertIsNone(a.current.phase_degrees)
        self.assertIsNone(a.power_factor)
        self.assertEqual(a.apparent_power,0)

    def test_period(self):
        self.assertAlmostEqual(self.solve().period_seconds,.02)

    def test_invalid_elements(self):
        for kw in [{'topology':'rc'},{'topology':'rl'},{'topology':'rlc','inductance':.1},{'topology':'r','capacitance':.1}]:
            with self.subTest(kw=kw), self.assertRaises(ValidationError): ACSeriesRequest(**kw)

    def test_invalid_values(self):
        for kw in [{'frequency_hz':0},{'resistance':0},{'source_voltage_rms':-1},{'frequency_hz':float('nan')},{'resistance':float('inf')},{'topology':'parallel'},{'current':5}]:
            with self.subTest(kw=kw), self.assertRaises(ValidationError): ACSeriesRequest(**kw)

    def test_no_mutation(self):
        q=ACSeriesRequest(topology='rc',capacitance=.0001)
        before=q.model_dump()
        solve_ac_series(q)
        self.assertEqual(q.model_dump(),before)

    def test_extreme_bounds(self):
        for f in [.01,1e7]:
            a=self.solve(topology='rlc', frequency_hz=f, resistance=1e-6, inductance=1000, capacitance=1e-12, source_voltage_rms=1000)
            self.assertTrue(math.isfinite(a.impedance.magnitude))
            self.assertTrue(math.isfinite(a.apparent_power))
            self.assertTrue(a.model_dump_json())
