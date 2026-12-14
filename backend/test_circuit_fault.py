import unittest
from circuit_fault_models import FaultRequest
from circuit_fault_engine import run_fault
from circuit_templates import create_led_circuit, create_ohms_law_circuit, create_rc_circuit

class FaultTests(unittest.TestCase):
    def run_case(self,kind,target='R1',circuit=None,**kwargs):
        return run_fault(FaultRequest(circuit=circuit or create_led_circuit(),fault=dict(kind=kind,component_id=target,**kwargs)))
    def current(self,result,id='D1'):
        return next(r.current for r in result.component_results if r.component_id==id)
    def test_overcurrent(self):
        r=self.run_case('overcurrent',value=100,observed_component_id='D1')
        self.assertAlmostEqual(self.current(r.faulty),.03)
        self.assertTrue(r.fault_observed)
        self.assertTrue(r.repair_verified)
    def test_drift(self):
        r=self.run_case('resistance_drift',value=440)
        self.assertAlmostEqual(self.current(r.faulty),3/440)
    def test_open(self):
        r=self.run_case('open_circuit',circuit=create_ohms_law_circuit())
        self.assertEqual(self.current(r.faulty,'R1'),0)
    def test_short_conflict(self):
        r=self.run_case('short_circuit',circuit=create_ohms_law_circuit())
        self.assertFalse(r.faulty.success)
        self.assertEqual(r.faulty.component_results,[])
    def test_reverse(self):
        r=self.run_case('reverse_polarity','D1')
        self.assertEqual(self.current(r.faulty),0)
    def test_voltage(self):
        r=self.run_case('overvoltage','V1',circuit=create_ohms_law_circuit(),value=8,observed_component_id='R1',voltage_limit=6)
        self.assertTrue(r.fault_observed)
        self.assertTrue(r.repair_verified)
    def test_power(self):
        r=self.run_case('power_overload','V1',circuit=create_ohms_law_circuit(),value=20,observed_component_id='R1')
        self.assertTrue(r.fault_observed)
    def test_no_stress(self):
        r=self.run_case('overcurrent',value=330,observed_component_id='D1')
        self.assertFalse(r.fault_observed)
    def test_unchanged_input(self):
        c=create_led_circuit(); before=c.model_dump()
        self.run_case('resistance_drift',circuit=c,value=440)
        self.assertEqual(c.model_dump(),before)
    def test_missing_rating(self):
        with self.assertRaises(ValueError): self.run_case('overcurrent',value=100,observed_component_id='R1')
    def test_missing_target(self):
        with self.assertRaises(ValueError): self.run_case('open_circuit','X')
    def test_unsupported(self):
        with self.assertRaises(ValueError): self.run_case('open_circuit',circuit=create_rc_circuit())
    def test_invalid_resistance(self):
        with self.assertRaises(ValueError): self.run_case('resistance_drift',value=0)
    def test_baseline_warning(self):
        c=create_led_circuit(); c.components[1].parameters.resistance=100
        r=self.run_case('resistance_drift',circuit=c,value=440)
        self.assertFalse(r.repair_verified)
    def test_short_led(self):
        r=self.run_case('short_circuit','D1')
        self.assertTrue(r.faulty.success)
        self.assertAlmostEqual(self.current(r.faulty),5/220)
    def test_open_led_floating(self):
        r=self.run_case('open_circuit','R1')
        self.assertTrue(any(issue.code == 'singular_candidate' for issue in r.faulty.issues))
        self.assertEqual(self.current(r.faulty),0)
        self.assertTrue(r.repair_verified)

if __name__ == '__main__': unittest.main()
