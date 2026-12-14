import unittest
from circuit_templates import create_led_circuit, create_rc_circuit, create_parallel_resistor_circuit
from circuit_models import CircuitTutorRequest
from circuit_solver import solve_circuit
from circuit_tutor import explain_circuit
class LessonTests(unittest.TestCase):
    def lesson(self,c,beginner=True):
        return explain_circuit(CircuitTutorRequest(circuit=c,beginner_mode=beginner,include_passport_context=False),api_key='',simulation=solve_circuit(c))
    def test_led(self):
        d=self.lesson(create_led_circuit());self.assertIn('13.6364',' '.join(d.explanation.steps));self.assertTrue(d.simulation_performed)
    def test_changed(self):
        c=create_led_circuit();c.components[1].parameters.resistance=100;d=self.lesson(c);self.assertIn('30',' '.join(d.explanation.steps));self.assertTrue(any('HIGH' in x for x in d.explanation.cautions))
    def test_modes(self):
        c=create_led_circuit();self.assertNotEqual(self.lesson(c).explanation.steps,self.lesson(c,False).explanation.steps)
    def test_unsupported(self):
        self.assertFalse(self.lesson(create_rc_circuit()).simulation_performed)
    def test_parallel(self):
        d=self.lesson(create_parallel_resistor_circuit());self.assertIn('R2',' '.join(d.explanation.steps))
if __name__=='__main__':unittest.main(verbosity=2)
