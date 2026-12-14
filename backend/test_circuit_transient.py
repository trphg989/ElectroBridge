import math
import unittest
from pydantic import ValidationError
from circuit_templates import create_rc_circuit, create_led_circuit
from circuit_models import CircuitDefinition
from circuit_transient_models import RCTransientRequest
from circuit_transient_solver import solve_rc_transient, UnsupportedRCError


class RCTransientTests(unittest.TestCase):
    def solve(self, circuit=None, **kwargs):
        return solve_rc_transient(RCTransientRequest(circuit=circuit or create_rc_circuit(), **kwargs))

    def edited(self, edit):
        data = create_rc_circuit().model_dump()
        edit(data)
        return CircuitDefinition.model_validate(data)

    def test_default(self):
        r = self.solve()
        self.assertAlmostEqual(r.time_constant, .1)
        self.assertAlmostEqual(r.duration_seconds, .5)
        self.assertEqual(len(r.points),101)
        self.assertEqual(r.mode,'charging')
        self.assertEqual(r.points[0].capacitor_voltage,0)
        self.assertAlmostEqual(r.points[0].current,.005)

    def test_one_tau(self):
        p = self.solve().points[20]
        self.assertAlmostEqual(p.capacitor_voltage,5*(1-math.exp(-1)))
        self.assertAlmostEqual(p.current,.005/math.e)

    def test_five_tau(self):
        self.assertAlmostEqual(self.solve().points[-1].capacitor_voltage,5*(1-math.exp(-5)))

    def test_discharge(self):
        c = self.edited(lambda d:d['components'][0]['parameters'].update(voltage=0))
        r = self.solve(c,initial_voltage=5)
        self.assertEqual(r.mode,'discharging')
        self.assertAlmostEqual(r.points[20].capacitor_voltage,5/math.e)
        self.assertAlmostEqual(r.points[0].current,-.005)

    def test_nonzero_step(self):
        r = self.solve(initial_voltage=8)
        self.assertEqual(r.mode,'voltage_step')
        self.assertAlmostEqual(r.points[20].capacitor_voltage,5+3/math.e)
        self.assertLess(r.points[0].current,0)

    def test_steady(self):
        r = self.solve(initial_voltage=5)
        self.assertEqual(r.mode,'steady')
        self.assertTrue(all(p.current==0 and p.capacitor_voltage==5 for p in r.points))

    def test_kvl_power(self):
        for p in self.solve().points:
            self.assertAlmostEqual(p.capacitor_voltage+p.resistor_voltage,5)
            self.assertAlmostEqual(5*p.current,p.resistor_power+p.capacitor_voltage*p.current)
            self.assertAlmostEqual(p.capacitor_energy,.5*100e-6*p.capacitor_voltage**2)

    def test_custom_sampling(self):
        r=self.solve(samples=3,duration_seconds=.2)
        self.assertEqual([p.time_seconds for p in r.points],[0,.1,.2])

    def test_reversed_source(self):
        c=self.edited(lambda d:d['components'][0].update(terminals=['GND','N1']))
        self.assertAlmostEqual(self.solve(c).points[0].current,-.005)

    def test_reversed_passives(self):
        def edit(d):
            for p in d['components'][1:]: p['terminals'].reverse()
        self.assertEqual(self.solve(self.edited(edit)).points,self.solve().points)

    def test_wrong_analysis(self):
        with self.assertRaises(UnsupportedRCError): self.solve(create_led_circuit())

    def test_extra_node(self):
        with self.assertRaises(UnsupportedRCError): self.solve(self.edited(lambda d:d['nodes'].append({'id':'extra'})))

    def test_wrong_topology(self):
        with self.assertRaises(UnsupportedRCError): self.solve(self.edited(lambda d:d['components'][1].update(terminals=['N1','GND'])))

    def test_extra_component(self):
        with self.assertRaises(UnsupportedRCError): self.solve(self.edited(lambda d:d['components'].append({'id':'W','type':'wire','terminals':['N1','OUT']})))

    def test_range(self):
        with self.assertRaises(UnsupportedRCError): self.solve(self.edited(lambda d:d['components'][1]['parameters'].update(resistance=1e-12)))

    def test_invalid_request(self):
        for kwargs in ({'samples':1002},{'samples':1},{'samples':True},{'duration_seconds':0},{'initial_voltage':float('nan')},{'duration_seconds':float('inf')}):
            with self.subTest(kwargs=kwargs), self.assertRaises(ValidationError): self.solve(**kwargs)

    def test_rating(self):
        c=self.edited(lambda d:d['components'][1]['parameters'].update(max_current=.001,max_power=.001))
        self.assertEqual(len(self.solve(c).warnings),2)

    def test_no_mutation(self):
        c=create_rc_circuit(); before=c.model_dump(); self.solve(c); self.assertEqual(before,c.model_dump())

    def test_extreme_time(self):
        r=self.solve(duration_seconds=1e10)
        self.assertEqual(r.points[-1].capacitor_voltage,5)
        self.assertEqual(r.points[-1].current,0)


if __name__=='__main__': unittest.main()
