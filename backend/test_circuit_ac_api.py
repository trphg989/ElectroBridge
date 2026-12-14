"""Offline API contract and backward compatibility tests."""
import math
import unittest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from circuit_ac_api import router
from circuit_api import router as dc_router
from circuit_transient_api import router as rc_router

app = FastAPI()
for r in (router, dc_router, rc_router):
    app.include_router(r)
client = TestClient(app)
URL = '/api/circuit/ac/simulate'


class ACAPITests(unittest.TestCase):
    def simulate(self, **payload):
        response = client.post(URL, json=payload)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def test_default(self):
        result = self.simulate()
        self.assertAlmostEqual(result['current']['magnitude'], .05)
        self.assertAlmostEqual(result['real_power'], .25)
        self.assertEqual(result['impedance']['imaginary'], 0)

    def test_rc(self):
        result = self.simulate(topology='rc', capacitance=1e-4)
        self.assertGreater(result['current']['phase_degrees'], 0)
        self.assertLess(result['reactive_power'], 0)
        self.assertIsNone(result['inductor_voltage'])

    def test_rl(self):
        result = self.simulate(topology='rl', inductance=.1)
        self.assertLess(result['current']['phase_degrees'], 0)
        self.assertGreater(result['reactive_power'], 0)

    def test_resonance(self):
        result = self.simulate(topology='rlc', inductance=.1, capacitance=1e-4,
                               frequency_hz=1/(2*math.pi*math.sqrt(.1*1e-4)))
        self.assertAlmostEqual(result['impedance']['magnitude'], 100)
        self.assertAlmostEqual(result['reactive_power'], 0)

    def test_zero_source(self):
        result = self.simulate(source_voltage_rms=0)
        self.assertIsNone(result['current']['phase_degrees'])
        self.assertIsNone(result['power_factor'])

    def test_invalid_inputs(self):
        for data in ({'frequency_hz':0}, {'resistance':0}, {'topology':'parallel'},
                     {'topology':'rc'}, {'inductance':.1}, {'source_voltage_rms':-1}):
            with self.subTest(data=data):
                self.assertEqual(client.post(URL,json=data).status_code,422)

    def test_forged_result(self):
        self.assertEqual(client.post(URL,json={'current':{'magnitude':99}}).status_code,422)

    def test_openapi(self):
        paths = client.get('/openapi.json').json()['paths']
        self.assertIn(URL,paths)
        self.assertIn('/api/circuit/simulate',paths)
        self.assertIn('/api/circuit/transient/simulate',paths)
        self.assertIn('/api/circuit/transient/explain',paths)

    def test_dc_unchanged(self):
        circuit = client.get('/api/circuit/templates/ohms_law').json()
        response = client.post('/api/circuit/simulate',json=circuit)
        self.assertEqual(response.status_code,200,response.text)
        self.assertTrue(response.json()['success'])

    def test_rc_unchanged(self):
        circuit = client.get('/api/circuit/templates/rc_charging').json()
        response = client.post('/api/circuit/transient/simulate',json={'circuit':circuit})
        self.assertEqual(response.status_code,200,response.text)
        self.assertAlmostEqual(response.json()['time_constant'],.1)


if __name__ == '__main__':
    unittest.main()
