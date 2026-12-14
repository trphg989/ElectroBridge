"""Run: python test_circuit_models.py. No database, network or Gemini calls."""
import unittest
from pydantic import ValidationError
from circuit_models import CircuitDefinition, CircuitTutorRequest, ComponentParameters
from circuit_templates import TEMPLATES, get_template, list_templates


class CircuitModelTests(unittest.TestCase):
    def setUp(self):
        self.data = get_template('led_series').model_dump(mode='json')

    def reject(self):
        with self.assertRaises(ValidationError):
            CircuitDefinition.model_validate(self.data)

    def test_all_templates(self):
        self.assertEqual(len(list_templates()), 5)
        for key in TEMPLATES:
            with self.subTest(key=key):
                circuit = get_template(key)
                self.assertEqual(circuit, CircuitDefinition.model_validate_json(circuit.model_dump_json()))

    def test_fresh_templates(self):
        c = get_template('led_series')
        c.components[1].parameters.resistance = 999
        self.assertEqual(get_template('led_series').components[1].parameters.resistance, 220)

    def test_duplicate_node(self):
        self.data['nodes'].append(self.data['nodes'][1].copy())
        self.reject()

    def test_duplicate_component(self):
        self.data['components'].append(self.data['components'][1].copy())
        self.reject()

    def test_no_ground(self):
        self.data['nodes'][0]['is_ground'] = False
        self.reject()

    def test_two_grounds(self):
        self.data['nodes'][1]['is_ground'] = True
        self.reject()

    def test_unknown_node(self):
        self.data['components'][1]['terminals'][0] = 'missing'
        self.reject()

    def test_terminal_count(self):
        self.data['components'][1]['terminals'] = ['N1']
        self.reject()

    def test_same_node(self):
        self.data['components'][1]['terminals'] = ['N1', 'N1']
        self.reject()

    def test_missing_resistance(self):
        self.data['components'][1]['parameters']['resistance'] = None
        self.reject()

    def test_zero_resistance(self):
        self.data['components'][1]['parameters']['resistance'] = 0
        self.reject()

    def test_negative_resistance(self):
        self.data['components'][1]['parameters']['resistance'] = -1
        self.reject()

    def test_nonfinite(self):
        for x in [float('nan'), float('inf'), -float('inf')]:
            with self.subTest(x=x), self.assertRaises(ValidationError):
                ComponentParameters(voltage=x)

    def test_unknown_field(self):
        self.data['unexpected'] = True
        self.reject()

    def test_ground_marker(self):
        self.data['components'].append(dict(id='G1', type='ground', terminals=['N1']))
        self.reject()

    def test_open_switch(self):
        self.data['components'].append(dict(id='S1', type='switch', terminals=['N1','GND'], parameters=dict(switch_closed=False)))
        self.assertFalse(CircuitDefinition.model_validate(self.data).components[-1].parameters.switch_closed)

    def test_passport_reference(self):
        self.data['components'][2]['passport_id'] = 'example-passport'
        self.assertEqual(CircuitDefinition.model_validate(self.data).components[2].passport_id, 'example-passport')

    def test_tutor_request(self):
        request = CircuitTutorRequest(circuit=get_template('ohms_law'))
        self.assertTrue(request.beginner_mode)
        self.assertTrue(request.include_passport_context)

    def test_rc_analysis_type(self):
        self.assertEqual(get_template('rc_charging').analysis_type.value, 'transient')

    def test_unknown_template(self):
        with self.assertRaises(KeyError):
            get_template('missing')


if __name__ == '__main__':
    unittest.main(verbosity=2)
