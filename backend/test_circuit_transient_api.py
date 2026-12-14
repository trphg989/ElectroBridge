"""HTTP contract tests without Gemini, database or network."""
import math
import unittest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from circuit_api import router as circuit_router
from circuit_transient_api import router
from circuit_templates import create_rc_circuit, create_led_circuit

app = FastAPI()
app.include_router(circuit_router)
app.include_router(router)
client = TestClient(app)
URL = '/api/circuit/transient/simulate'

class TransientAPITests(unittest.TestCase):
    def setUp(self):
        self.body = {'circuit': create_rc_circuit().model_dump(mode='json')}

    def test_default(self):
        response = client.post(URL, json=self.body)
        self.assertEqual(response.status_code, 200)
        result = response.json()
        self.assertEqual(len(result['points']), 101)
        self.assertAlmostEqual(result['time_constant'], .1)
        self.assertAlmostEqual(result['points'][20]['capacitor_voltage'], 5*(1-math.exp(-1)))

    def test_discharge(self):
        self.body['circuit']['components'][0]['parameters']['voltage'] = 0
        self.body['initial_voltage'] = 5
        response = client.post(URL, json=self.body)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['mode'], 'discharging')
        self.assertAlmostEqual(response.json()['points'][20]['capacitor_voltage'], 5/math.e)

    def test_sampling(self):
        self.body.update(samples=3, duration_seconds=.2)
        response = client.post(URL, json=self.body)
        self.assertEqual(response.status_code, 200)
        self.assertEqual([p['time_seconds'] for p in response.json()['points']], [0,.1,.2])

    def test_invalid_samples(self):
        for samples in (1,1002,True):
            with self.subTest(samples=samples):
                self.body['samples'] = samples
                self.assertEqual(client.post(URL,json=self.body).status_code,422)

    def test_forged_result(self):
        self.body['points'] = []
        self.assertEqual(client.post(URL,json=self.body).status_code,422)

    def test_wrong_analysis(self):
        self.body['circuit'] = create_led_circuit().model_dump(mode='json')
        response = client.post(URL,json=self.body)
        self.assertEqual(response.status_code,422)
        self.assertIn('transient',response.json()['detail'])

    def test_wrong_topology(self):
        self.body['circuit']['nodes'].append({'id':'extra'})
        response = client.post(URL,json=self.body)
        self.assertEqual(response.status_code,422)
        self.assertIn('series RC',response.json()['detail'])

    def test_openapi(self):
        self.assertIn(URL,client.get('/openapi.json').json()['paths'])

    def test_dc_unchanged(self):
        response = client.post('/api/circuit/simulate',json=create_led_circuit().model_dump(mode='json'))
        self.assertEqual(response.status_code,200)
        self.assertTrue(response.json()['success'])

if __name__ == '__main__':
    unittest.main()
