import unittest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from circuit_fault_api import router

class FaultAPITest(unittest.TestCase):
    def setUp(self):
        app=FastAPI(); app.include_router(router); self.client=TestClient(app)
        self.presets=self.client.get('/api/circuit/fault/presets').json()['items']
    def test_presets(self):
        self.assertEqual(len(self.presets),7)
    def test_all_presets(self):
        for item in self.presets:
            with self.subTest(item=item['id']):
                response=self.client.post('/api/circuit/fault/simulate',json=item['request'])
                self.assertEqual(response.status_code,200,response.text)
                data=response.json(); self.assertTrue(data['baseline']['success']); self.assertTrue(data['repair_verified'])
                if item['id'] in ('overcurrent','overvoltage','power'): self.assertTrue(data['fault_observed'])
    def test_invalid_target(self):
        request=self.presets[0]['request']; request['fault']['component_id']='missing'
        self.assertEqual(self.client.post('/api/circuit/fault/simulate',json=request).status_code,422)
    def test_missing_value(self):
        request=self.presets[0]['request']; del request['fault']['value']
        self.assertEqual(self.client.post('/api/circuit/fault/simulate',json=request).status_code,422)
    def test_missing_rating(self):
        request=self.presets[0]['request']; request['fault']['observed_component_id']='V1'
        self.assertEqual(self.client.post('/api/circuit/fault/simulate',json=request).status_code,422)
