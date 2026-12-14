import json
import os
import unittest
from unittest.mock import patch
from circuit_models import CircuitTutorRequest
from circuit_templates import create_led_circuit
from circuit_tutor import explain_circuit, RESPONSE_SCHEMA

GOOD = json.dumps(dict(summary='A series circuit.', steps=['Apply KVL symbolically.'], cautions=[], follow_up_questions=[]))
class APIError(Exception):
    def __init__(self, code): self.code = code

class TutorTests(unittest.TestCase):
    def setUp(self):
        self.req = CircuitTutorRequest(circuit=create_led_circuit())
        self.env = patch.dict(os.environ, {'CIRCUIT_TUTOR_MODEL':'primary','CIRCUIT_TUTOR_FALLBACK_MODEL':'backup'})
        self.env.start(); self.addCleanup(self.env.stop)
    def run_tutor(self, generator):
        return explain_circuit(self.req, api_key='fake', generator=generator, sleep=lambda _: None)
    def test_offline(self):
        result = explain_circuit(self.req, api_key='')
        self.assertEqual(result.response_source,'offline')
    def test_ai(self):
        self.assertEqual(self.run_tutor(lambda *_: GOOD).response_source,'gemini')
    def test_invalid_json(self):
        self.assertEqual(self.run_tutor(lambda *_: 'oops').response_source,'offline')
    def test_extra_fields(self):
        self.assertEqual(self.run_tutor(lambda *_: GOOD[:-1]+',"current":5}').response_source,'offline')
    def test_flags(self):
        result = self.run_tutor(lambda *_: GOOD)
        self.assertFalse(result.simulation_performed); self.assertFalse(result.passport_context_used)
        self.assertEqual(result.verification_status,'unverified')
    def test_advanced(self):
        self.req.beginner_mode=False
        self.assertEqual(explain_circuit(self.req, api_key='').mode,'advanced')
    def test_retry(self):
        calls=[]
        def gen(*args):
            calls.append(args[1])
            if len(calls)==1: raise APIError(503)
            return GOOD
        self.assertEqual(self.run_tutor(gen).response_source,'gemini'); self.assertEqual(calls,['primary','primary'])
    def test_missing_model(self):
        calls=[]
        def gen(prompt, model, key):
            calls.append(model)
            if model=='primary': raise APIError(404)
            return GOOD
        self.assertEqual(self.run_tutor(gen).model,'backup'); self.assertEqual(calls,['primary','backup'])
    def test_rate_limit(self):
        calls=[]
        def gen(*args):
            calls.append(1); raise APIError(429)
        self.assertEqual(self.run_tutor(gen).response_source,'offline'); self.assertEqual(len(calls),1)
    def test_context(self):
        def gen(prompt, model, key):
            data=json.loads(prompt); self.assertIn('concepts',data['knowledge']); self.assertFalse(data['simulation_performed']); return GOOD
        self.assertEqual(self.run_tutor(gen).response_source,'gemini')
    def test_no_mutation(self):
        before=self.req.model_dump_json(); self.run_tutor(lambda *_: GOOD); self.assertEqual(before,self.req.model_dump_json())
    def test_no_passport_id(self):
        self.req.circuit.components[0].passport_id='private-id'
        def gen(prompt,*args):
            self.assertNotIn('private-id',prompt); return GOOD
        self.assertEqual(self.run_tutor(gen).response_source,'gemini')

    def test_remote_schema_compatibility(self):
        self.assertNotIn('additionalProperties', RESPONSE_SCHEMA)
        self.assertEqual(set(RESPONSE_SCHEMA['required']), set(RESPONSE_SCHEMA['properties']))
    def test_json_diagnostic(self):
        with self.assertLogs('circuit_tutor', level='WARNING') as logs:
            result = self.run_tutor(lambda *_: 'private-response-text')
        self.assertEqual(result.fallback_reason, 'invalid_ai_json')
        self.assertNotIn('private-response-text', ' '.join(logs.output))
    def test_http_diagnostic(self):
        def gen(*args): raise APIError(429)
        with self.assertLogs('circuit_tutor', level='WARNING'):
            result = self.run_tutor(gen)
        self.assertEqual(result.fallback_reason, 'gemini_http_429')
    def test_schema_diagnostic(self):
        with self.assertLogs('circuit_tutor', level='WARNING'):
            result = self.run_tutor(lambda *_: '{}')
        self.assertEqual(result.fallback_reason, 'invalid_ai_schema')

if __name__=='__main__': unittest.main(verbosity=2)
