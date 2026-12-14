import json
import unittest
from circuit_knowledge import list_concepts, get_concept
from circuit_models import CircuitTutorRequest
from circuit_templates import create_led_circuit, create_rc_circuit
from circuit_tutor import explain_circuit, SYSTEM
from circuit_solver import solve_circuit

class MathTests(unittest.TestCase):
    def test_catalog(self):
        concepts = list_concepts()
        self.assertEqual(len(concepts), 13)
        self.assertTrue(all(c['formula_latex'] and c['formula'] for c in concepts))
        self.assertEqual(get_concept('ohm')['formula'], 'V = I * R')
    def test_offline_led(self):
        circuit = create_led_circuit()
        for beginner in (True, False):
            result = explain_circuit(CircuitTutorRequest(circuit=circuit, beginner_mode=beginner), api_key='')
            steps = '\n'.join(result.explanation.steps)
            self.assertIn(r'\frac{V_s-V_f}{R}', steps)
            self.assertIn(r'$P=I^2R$', steps)
            self.assertIn('$$\nV=IR\n$$', steps)
            self.assertFalse(result.simulation_performed)
            self.assertEqual(result.tutor_version, '0.2.2')
    def test_rc(self):
        result = explain_circuit(CircuitTutorRequest(circuit=create_rc_circuit()), api_key='')
        self.assertIn(r'$\tau=RC$', '\n'.join(result.explanation.steps))
    def test_ai_math_preserved(self):
        text = r'Apply $I=\frac{V_R}{R}$.'
        payload = json.dumps(dict(summary=text, steps=[text], cautions=[], follow_up_questions=[]))
        c = create_led_circuit()
        result = explain_circuit(CircuitTutorRequest(circuit=c), api_key='mock', generator=lambda *_:payload, simulation=solve_circuit(c))
        self.assertEqual(result.explanation.summary, text)
        self.assertEqual(result.response_source, 'gemini')
        self.assertTrue(result.simulation_performed)
        self.assertEqual(result.verification_status, 'unverified')
    def test_prompt(self):
        self.assertIn('$...$', SYSTEM)
        self.assertIn('$$ on separate lines', SYSTEM)
        self.assertIn('assumed or supplied rating', SYSTEM)

if __name__ == '__main__': unittest.main(verbosity=2)
