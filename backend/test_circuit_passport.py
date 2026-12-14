import json
import unittest
from unittest.mock import patch
from circuit_templates import create_led_circuit
from circuit_models import CircuitTutorRequest
from circuit_passport import resolve_passports
from circuit_tutor import explain_circuit
from circuit_solver import solve_circuit

class PassportTests(unittest.TestCase):
    def setUp(self):
        self.req = CircuitTutorRequest(circuit=create_led_circuit())
        self.req.circuit.components[-1].passport_id = 'private-id'
        self.req.circuit.components[-1].part_number = 'LED-X'
        self.p = dict(part_number='LED-X', category='LED', manufacturer='Example', sources=[{'payload':'secret evidence'}])
    def test_identity(self):
        items, notices = resolve_passports(self.req, lambda _: self.p)
        self.assertEqual(len(items),1); self.assertFalse(notices)
        self.assertNotIn('secret evidence',str(items)); self.assertNotIn('private-id',str(items))
    def test_wrong_type(self):
        self.p['category']='diode'; self.assertFalse(resolve_passports(self.req,lambda _:self.p)[0])
    def test_wrong_part(self):
        self.p['part_number']='other'; self.assertFalse(resolve_passports(self.req,lambda _:self.p)[0])
    def test_missing(self):
        self.assertFalse(resolve_passports(self.req,lambda _:None)[0])
    def test_disabled(self):
        self.req.include_passport_context=False
        self.assertEqual(resolve_passports(self.req,lambda _:self.fail('lookup called')),([],[]))
    def test_failure(self):
        def fail(_): raise RuntimeError('private')
        self.assertFalse(resolve_passports(self.req,fail)[0])
    def test_no_mutation(self):
        before=self.req.model_dump_json(); result=solve_circuit(self.req.circuit)
        resolve_passports(self.req,lambda _:self.p)
        self.assertEqual(before,self.req.model_dump_json()); self.assertEqual(result,solve_circuit(self.req.circuit))
    def test_ai(self):
        def gen(prompt,*_):
            d=json.loads(prompt); self.assertTrue(d['passport_context_used']); self.assertEqual(d['passport_context'][0]['part_number'],'LED-X'); self.assertNotIn('private-id',prompt)
            return json.dumps(dict(summary='Example',steps=['Example'],cautions=[],follow_up_questions=[]))
        with patch('circuit_tutor.resolve_passports',return_value=resolve_passports(self.req,lambda _:self.p)):
            self.assertTrue(explain_circuit(self.req,api_key='mock',generator=gen).passport_context_used)
            self.assertFalse(explain_circuit(self.req,api_key='').passport_context_used)
if __name__=='__main__': unittest.main(verbosity=2)
