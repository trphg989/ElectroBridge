"""Offline retry/identification regression tests. No live Gemini requests."""
import json
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

import cv2
import numpy as np
from google import genai

# Avoid needing a real API key when the module is imported in isolation.
with patch.object(genai, 'Client'):
    import component_finder as finder
import gemini_retry as retry


class FakeAPIError(Exception):
    def __init__(self, code):
        self.code = code
        super().__init__(f'HTTP {code}')


class FinderReliabilityTests(unittest.TestCase):
    def setUp(self):
        self.client = Mock()
        self.generate = self.client.models.generate_content
        for p in (patch.object(finder, 'client', self.client),
                  patch.object(retry.errors, 'APIError', FakeAPIError),
                  patch.object(retry.time, 'sleep'),
                  patch.object(retry.random, 'uniform', return_value=0),
                  patch.object(retry, 'FALLBACK_MODELS', ['fallback-a', 'fallback-b', 'fallback-c'])):
            p.start()
            self.addCleanup(p.stop)
        self.payload = dict(identified=True, name='Diode', category='Diode',
            description='Rectifier diode', working_principle='Conducts in one direction',
            terminals=['Anode', 'Cathode'], applications=['Rectification'],
            possible_candidates=[], warnings=[], identification_level='exact',
            part_number='1N4007', visible_markings=['1N4007'],
            visual_evidence=['Axial body'], package='DO-41', needs_confirmation=False)
        self.response = SimpleNamespace(text=json.dumps(self.payload))

    def models(self):
        return [c.kwargs['model'] for c in self.generate.call_args_list]

    def test_primary_success(self):
        self.generate.return_value = self.response
        result = finder.identify_component(query='1N4007')
        self.assertEqual(self.models(), [finder.MODEL])
        self.assertEqual(result['part_number'], '1N4007')
        self.assertEqual(result['verification_status'], 'unverified')
        self.assertEqual(result['visible_markings'], [])
        self.assertEqual(result['visual_evidence'], [])
        self.assertIsNone(result['image_quality'])

    def test_retry_503(self):
        self.generate.side_effect = [FakeAPIError(503), self.response]
        finder.identify_component(query='1N4007')
        self.assertEqual(self.models(), [finder.MODEL] * 2)
        retry.time.sleep.assert_called_once_with(2)

    def test_retry_500_and_504(self):
        for status in (500, 504):
            with self.subTest(status=status):
                self.generate.reset_mock()
                self.generate.side_effect = [FakeAPIError(status), self.response]
                finder.identify_component(query='1N4007')
                self.assertEqual(self.models(), [finder.MODEL] * 2)

    def test_fallback_after_two_failures(self):
        self.generate.side_effect = [FakeAPIError(503), FakeAPIError(503), self.response]
        finder.identify_component(query='1N4007')
        self.assertEqual(self.models(), [finder.MODEL, finder.MODEL, 'fallback-a'])
        a, b, c = [x.kwargs for x in self.generate.call_args_list]
        self.assertIs(a['contents'], b['contents'])
        self.assertIs(a['contents'], c['contents'])
        self.assertIs(a['config'], c['config'])

    def test_404_skips_primary_retry(self):
        self.generate.side_effect = [FakeAPIError(404), self.response]
        finder.identify_component(query='1N4007')
        self.assertEqual(self.models(), [finder.MODEL, 'fallback-a'])

    def test_quota_stops_immediately(self):
        self.generate.side_effect = FakeAPIError(429)
        with self.assertRaises(FakeAPIError) as ctx:
            finder.identify_component(query='1N4007')
        self.assertEqual(ctx.exception.code, 429)
        self.assertEqual(self.models(), [finder.MODEL])
        retry.time.sleep.assert_not_called()

    def test_quota_on_fallback_stops(self):
        self.generate.side_effect = [FakeAPIError(404), FakeAPIError(429)]
        with self.assertRaises(FakeAPIError) as ctx:
            finder.identify_component(query='1N4007')
        self.assertEqual(ctx.exception.code, 429)
        self.assertEqual(self.models(), [finder.MODEL, 'fallback-a'])

    def test_invalid_auth_and_permission_not_retried(self):
        for status in (400, 401, 403):
            with self.subTest(status=status):
                self.generate.reset_mock()
                self.generate.side_effect = FakeAPIError(status)
                with self.assertRaises(FakeAPIError):
                    finder.identify_component(query='1N4007')
                self.assertEqual(self.models(), [finder.MODEL])

    def test_all_models_fail_no_fabricated_result(self):
        self.generate.side_effect = FakeAPIError(503)
        with self.assertRaises(FakeAPIError):
            finder.identify_component(query='1N4007')
        self.assertEqual(self.models(), [finder.MODEL, finder.MODEL, 'fallback-a', 'fallback-b', 'fallback-c'])

    def test_image_payload_preserved_on_fallback(self):
        ok, image = cv2.imencode('.png', np.full((48, 64, 3), 120, dtype=np.uint8))
        self.assertTrue(ok)
        self.generate.side_effect = [FakeAPIError(404), self.response]
        result = finder.identify_component(image_bytes=image.tobytes(), mime_type='image/png')
        self.assertTrue(result['image_quality']['enhancement_applied'])
        first, second = [x.kwargs['contents'] for x in self.generate.call_args_list]
        self.assertIs(first, second)
        parts = [x for x in first if not isinstance(x, str)]
        self.assertEqual(len(parts), 2)
        self.assertEqual(parts[0].inline_data.data, image.tobytes())
        self.assertEqual(parts[1].inline_data.mime_type, 'image/png')

    def test_partial_identification_remains_unverified(self):
        self.payload.update(identification_level='partial', needs_confirmation=False)
        self.generate.return_value = SimpleNamespace(text=json.dumps(self.payload))
        result = finder.identify_component(query='unknown diode')
        self.assertIsNone(result['part_number'])
        self.assertTrue(result['needs_confirmation'])
        self.assertEqual(result['verification_status'], 'unverified')

    def test_empty_response_not_fabricated(self):
        self.generate.return_value = SimpleNamespace(text='')
        with self.assertRaises(RuntimeError):
            finder.identify_component(query='1N4007')
        self.assertEqual(len(self.models()), 1)


if __name__ == '__main__':
    unittest.main()
