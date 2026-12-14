import unittest
from circuit_templates import *
from circuit_solver import solve_circuit
from circuit_models import CircuitDefinition

class SolverTests(unittest.TestCase):
    def run_template(self,f):
        r=solve_circuit(f()); self.assertTrue(r.success,r.issues); return r
    def branch(self,r,id): return next(c for c in r.component_results if c.component_id==id)
    def modified(self,f,edit):
        d=f().model_dump(); edit(d); return solve_circuit(CircuitDefinition.model_validate(d))
    def test_ohm(self): self.assertAlmostEqual(self.branch(self.run_template(create_ohms_law_circuit),'R1').current,.005)
    def test_source_sign(self): self.assertAlmostEqual(self.branch(self.run_template(create_ohms_law_circuit),'V1').power,-.025)
    def test_divider(self): self.assertAlmostEqual(self.run_template(create_voltage_divider_circuit).node_voltages['OUT'],5)
    def test_parallel(self): self.assertAlmostEqual(self.branch(self.run_template(create_parallel_resistor_circuit),'V1').current,-.009)
    def test_led(self): self.assertAlmostEqual(self.branch(self.run_template(create_led_circuit),'D1').current,3/220)
    def test_led_off(self):
        r=self.modified(create_led_circuit,lambda d:d['components'][0]['parameters'].update(voltage=1)); self.assertTrue(r.success); self.assertAlmostEqual(self.branch(r,'D1').current,0)
    def test_reverse_led(self):
        r=self.modified(create_led_circuit,lambda d:d['components'][2].update(terminals=['GND','N2'])); self.assertTrue(r.success); self.assertAlmostEqual(self.branch(r,'D1').current,0)
    def test_rating(self):
        r=self.modified(create_led_circuit,lambda d:d['components'][2]['parameters'].update(max_current=.001)); self.assertTrue(any(i.code=='current_rating_exceeded' for i in r.issues))
    def test_power_rating(self):
        r=self.modified(create_ohms_law_circuit,lambda d:d['components'][1]['parameters'].update(max_power=.001)); self.assertTrue(any(i.code=='power_rating_exceeded' for i in r.issues))
    def test_floating(self):
        r=self.modified(create_ohms_law_circuit,lambda d:d['nodes'].append({'id':'FLOAT'})); self.assertFalse(r.success)
    def test_short(self):
        r=self.modified(create_ohms_law_circuit,lambda d:d['components'].append({'id':'W1','type':'wire','terminals':['N1','GND']})); self.assertFalse(r.success)
    def test_rc(self): self.assertFalse(solve_circuit(create_rc_circuit()).supported)
    def test_ac(self): self.assertFalse(self.modified(create_ohms_law_circuit,lambda d:d.update(analysis_type='ac')).supported)
    def test_dc_capacitor(self): self.assertFalse(self.modified(create_rc_circuit,lambda d:d.update(analysis_type='dc')).supported)
    def test_switch(self):
        for closed in [True,False]:
            def edit(d): d['components'][2].update(type='switch',parameters={'switch_closed':closed})
            r=self.modified(create_led_circuit,edit); self.assertTrue(r.success); self.assertAlmostEqual(self.branch(r,'D1').current,5/220 if closed else 0)
    def test_balance(self):
        for f in [create_led_circuit,create_parallel_resistor_circuit,create_voltage_divider_circuit]: self.assertAlmostEqual(sum(c.power for c in self.run_template(f).component_results),0)
    def test_no_mutation(self):
        c=create_led_circuit(); before=c.model_dump(); solve_circuit(c); self.assertEqual(before,c.model_dump())
    def test_range(self): self.assertFalse(self.modified(create_ohms_law_circuit,lambda d:d['components'][1]['parameters'].update(resistance=1e-12)).supported)

if __name__=='__main__': unittest.main(verbosity=2)
