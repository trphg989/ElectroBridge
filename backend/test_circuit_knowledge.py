import unittest
from circuit_models import CircuitDefinition
from circuit_templates import (create_ohms_law_circuit, create_led_circuit,
    create_voltage_divider_circuit, create_parallel_resistor_circuit, create_rc_circuit)
from circuit_knowledge import build_knowledge_context, get_concept, list_concepts


def modify(circuit, fn):
    data = circuit.model_dump(mode='json')
    fn(data)
    return CircuitDefinition.model_validate(data)


class KnowledgeTests(unittest.TestCase):
    def context(self, circuit):
        return build_knowledge_context(circuit)

    def ids(self, circuit):
        return {x['id'] for x in self.context(circuit)['concepts']}

    def patterns(self, circuit):
        return {x['type'] for x in self.context(circuit)['patterns']}

    def test_catalog(self):
        self.assertEqual(len(list_concepts()), 13)
        self.assertEqual(get_concept('ohm')['formula'], 'V = I * R')

    def test_ohm(self):
        self.assertTrue({'ohm','kcl','kvl','power'} <= self.ids(create_ohms_law_circuit()))

    def test_led(self):
        self.assertIn('forward_oriented_diode_series', self.patterns(create_led_circuit()))

    def test_reversed_led(self):
        c = modify(create_led_circuit(), lambda d: d['components'][2]['terminals'].reverse())
        self.assertNotIn('forward_oriented_diode_series', self.patterns(c))

    def test_negative_source(self):
        c = modify(create_led_circuit(), lambda d: d['components'][0]['parameters'].update(voltage=-5))
        self.assertNotIn('forward_oriented_diode_series', self.patterns(c))

    def test_divider(self):
        self.assertIn('unloaded_voltage_divider', self.patterns(create_voltage_divider_circuit()))

    def test_loaded_divider(self):
        c = modify(create_voltage_divider_circuit(), lambda d: d['components'].append(dict(id='RL',type='resistor',terminals=['OUT','GND'],parameters={'resistance':1000})))
        self.assertNotIn('unloaded_voltage_divider', self.patterns(c))

    def test_parallel(self):
        self.assertIn('parallel_resistors', self.patterns(create_parallel_resistor_circuit()))

    def test_rc(self):
        self.assertIn('rc', self.ids(create_rc_circuit()))
        self.assertIn('rc_series', self.patterns(create_rc_circuit()))

    def test_dc_rc(self):
        c = modify(create_rc_circuit(), lambda d: d.update(analysis_type='dc'))
        self.assertNotIn('rc', self.ids(c))

    def test_ac(self):
        c = modify(create_ohms_law_circuit(), lambda d: d.update(analysis_type='ac'))
        self.assertIn('ac', self.ids(c))
        self.assertTrue(self.context(c)['notices'])

    def test_passport_reference(self):
        c = modify(create_led_circuit(), lambda d: d['components'][2].update(passport_id='example'))
        self.assertTrue(any('Passport IDs' in n for n in self.context(c)['notices']))

    def test_no_source(self):
        c = modify(create_ohms_law_circuit(), lambda d: d['components'].pop(0))
        self.assertTrue(any('No independent' in n for n in self.context(c)['notices']))

    def test_no_simulation(self):
        result = self.context(create_led_circuit())
        self.assertIs(result['simulation_performed'], False)
        self.assertNotIn('node_voltages', result)

    def test_no_mutation(self):
        c = create_led_circuit()
        before = c.model_dump_json()
        self.context(c)
        self.assertEqual(before, c.model_dump_json())

    def test_unknown_concept(self):
        with self.assertRaises(KeyError):
            get_concept('unknown')

if __name__ == '__main__':
    unittest.main(verbosity=2)
