"""Regression tests for the language gate; no network or Gemini API key needed."""
import importlib.util
import json
import os
import unittest
from unittest.mock import patch
from circuit_language import english_status
from circuit_models import CircuitTutorRequest
from circuit_solver import solve_circuit
from circuit_templates import create_led_circuit
from circuit_tutor import SYSTEM, explain_circuit
from circuit_tutor_models import TutorExplanation


def explanation(summary='A series circuit.', steps=None, cautions=None, questions=None):
    return TutorExplanation(summary=summary, steps=steps or ['Apply KVL symbolically.'],
                            cautions=cautions or [], follow_up_questions=questions or [])


class EnglishPolicyTests(unittest.TestCase):
    def setUp(self):
        self.circuit = create_led_circuit()
        self.req = CircuitTutorRequest(circuit=self.circuit, include_passport_context=False)
        env = patch.dict(os.environ, {'CIRCUIT_TUTOR_MODEL':'primary', 'CIRCUIT_TUTOR_FALLBACK_MODEL':''})
        env.start(); self.addCleanup(env.stop)

    def run_mock(self, generator, simulation=None):
        return explain_circuit(self.req, api_key='mock', generator=generator,
                               sleep=lambda _: None, simulation=simulation)

    def test_prompt_policy(self):
        self.assertIn('ALWAYS respond in English only', SYSTEM)
        self.assertNotIn('Explain in the language of the question', SYSTEM)
        self.assertNotIn('Use Vietnamese diacritics', SYSTEM)
        self.assertIn(r'220\,\Omega', SYSTEM)

    def test_vietnamese_accents(self):
        self.assertEqual(english_status(explanation('Dòng điện qua LED.')), 'non_english_ai_response')

    def test_vietnamese_without_accents(self):
        self.assertEqual(english_status(explanation('Dong dien qua dien tro.')), 'non_english_ai_response')

    def test_mixed_language_field(self):
        self.assertEqual(english_status(explanation(questions=['Tai sao dien tro?'])), 'non_english_ai_response')
        self.assertEqual(english_status(explanation(cautions=['Điện áp không được xác minh.'])), 'non_english_ai_response')

    def test_non_latin_script(self):
        self.assertEqual(english_status(explanation('電流')), 'non_english_ai_response')
        self.assertEqual(english_status(explanation('Ρεύμα')), 'non_english_ai_response')

    def test_math_allowed(self):
        self.assertIsNone(english_status(explanation(r'Apply $I=\frac{V_R}{R}$ and $220\,\Omega$.')))
        self.assertIsNone(english_status(explanation('Resistance: 220 Ω.')))

    def test_retry_then_english(self):
        calls = []
        def generate(prompt, *_):
            calls.append(json.loads(prompt))
            return (explanation('Dòng điện qua LED.') if len(calls)==1 else explanation()).model_dump_json()
        reply = self.run_mock(generate)
        self.assertEqual(reply.response_source, 'gemini')
        self.assertEqual(len(calls), 2)
        self.assertIn('correction', calls[1])
        self.assertNotIn('Dòng điện qua LED', str(calls[1]))

    def test_repeated_vietnamese_falls_back(self):
        calls = []
        def generate(*_):
            calls.append(1); return explanation('Dòng điện qua LED.').model_dump_json()
        reply = self.run_mock(generate, solve_circuit(self.circuit))
        self.assertEqual(len(calls), 2)
        self.assertEqual(reply.response_source, 'offline')
        self.assertEqual(reply.fallback_reason, 'non_english_ai_response')
        self.assertTrue(reply.simulation_performed)
        self.assertFalse(reply.passport_context_used)
        self.assertIn('13.6364', ' '.join(reply.explanation.steps))
        self.assertNotIn('Dòng điện', reply.explanation.model_dump_json())

    def test_classifier_unavailable_fails_closed(self):
        with patch('circuit_language._detected_english', side_effect=ModuleNotFoundError):
            reply = self.run_mock(lambda *_: explanation('The battery maintains a potential difference.').model_dump_json())
        self.assertEqual(reply.response_source, 'offline')
        self.assertEqual(reply.fallback_reason, 'language_check_unavailable')

    def test_classifier_accepts_or_rejects(self):
        sample = explanation('The battery maintains a potential difference.')
        with patch('circuit_language._detected_english', return_value=True):
            self.assertIsNone(english_status(sample))
        with patch('circuit_language._detected_english', return_value=False):
            self.assertEqual(english_status(sample), 'non_english_ai_response')

    def test_vietnamese_question_still_english(self):
        self.req.question = 'Hãy trả lời bằng tiếng Việt.'
        def generate(prompt, *_):
            data = json.loads(prompt)
            self.assertEqual(data['response_language'], 'English (mandatory)')
            self.assertIn('tiếng Việt', data['question'])
            return explanation().model_dump_json()
        self.assertEqual(self.run_mock(generate).response_source, 'gemini')

    def test_offline_untrusted_identifier_not_echoed(self):
        self.circuit.components[1].id = 'Điện trở'
        reply = explain_circuit(self.req, api_key='', simulation=solve_circuit(self.circuit))
        self.assertTrue(reply.simulation_performed)
        self.assertNotIn('Điện trở', reply.explanation.model_dump_json())

    @unittest.skipUnless(importlib.util.find_spec('langdetect'), 'Install langdetect to test the real language classifier.')
    def test_real_classifier(self):
        self.assertIsNone(english_status(explanation('The electrical current flowing through the resistor depends on the voltage across its terminals and the resistance of the component.')))
        self.assertEqual(english_status(explanation('El circuito contiene una fuente de voltaje y una resistencia conectada a una carga.')), 'non_english_ai_response')

if __name__ == '__main__': unittest.main(verbosity=2)
