import json
import unittest
from unittest.mock import patch
from arduino_debugger import DebugRequest, debug


class DebuggerTests(unittest.TestCase):
    def request(self, **kwargs):
        return DebugRequest(source='void setup() {}', question='Why?', **kwargs)

    @patch.dict('os.environ', {'GEMINI_API_KEY': 'test'}, clear=True)
    def test_no_consent_never_calls_ai(self):
        def forbidden(*args): self.fail('AI called without consent')
        self.assertEqual(debug(self.request(), forbidden)['response_source'], 'offline')

    @patch.dict('os.environ', {}, clear=True)
    def test_missing_key(self):
        self.assertEqual(debug(self.request(use_ai=True))['fallback_reason'], 'missing_api_key')

    def test_ground_and_compiler_evidence(self):
        q = self.request(compile_status='error', context=json.dumps({'groundError':'Missing GND', 'findings':[{'title':'Overcurrent','evidence':'40 mA','repair':'Add resistor'}]}))
        text = ' '.join(debug(q)['explanation']['steps'])
        for term in ('compiler', 'Missing GND', '40 mA', 'Add resistor'):
            self.assertIn(term, text)

    @patch.dict('os.environ', {'GEMINI_API_KEY':'test'}, clear=True)
    def test_valid_ai(self):
        def fake(prompt, model, key):
            self.assertEqual(json.loads(prompt)['question'], 'Why?')
            return json.dumps({'summary':'Check wiring', 'steps':['Inspect D9'], 'cautions':[]})
        self.assertEqual(debug(self.request(use_ai=True), fake)['response_source'], 'gemini')

    @patch.dict('os.environ', {'GEMINI_API_KEY':'test'}, clear=True)
    def test_invalid_ai_fallback(self):
        self.assertEqual(debug(self.request(use_ai=True), lambda *_:'not json')['response_source'], 'offline')

    def test_invalid_context(self):
        self.assertEqual(debug(self.request(context='[]'))['response_source'], 'offline')


if __name__ == '__main__':
    unittest.main()

class PrivacyTests(unittest.TestCase):
    def test_paths_and_ansi(self):
        from arduino_log_privacy import sanitize_diagnostics
        raw = '\x1b[31mC:\\Users\\Example Name\\AppData\\Local\\Temp\\build\\Sketch\\Sketch.ino:3:1: error: missing semicolon\x1b[0m\nPlatform C:\\Users\\Example Name\\Arduino15\\packages\\avr\n/home/example/build/Sketch.ino:4:2: error'
        clean = sanitize_diagnostics(raw)
        self.assertNotIn('Example Name', clean)
        self.assertNotIn('/home/example', clean)
        self.assertNotIn('\x1b', clean)
        self.assertIn('Sketch.ino:3:1: error: missing semicolon', clean)
        self.assertIn('Sketch.ino:4:2: error', clean)

    @patch.dict('os.environ', {'GEMINI_API_KEY':'test'}, clear=True)
    def test_ai_receives_clean_log(self):
        q = DebugRequest(source='void setup() {}', question='Why?', use_ai=True, diagnostics=r'C:\Users\Private Name\Sketch.ino:3: error')
        def fake(prompt, *_):
            self.assertNotIn('Private Name', prompt)
            self.assertIn('Sketch.ino:3: error', prompt)
            return json.dumps({'summary':'Check syntax', 'steps':['Fix it'], 'cautions':[]})
        self.assertEqual(debug(q, fake)['response_source'], 'gemini')

    @patch.dict('os.environ', {'GEMINI_API_KEY':'test'}, clear=True)
    def test_model_not_found(self):
        class Missing(Exception):
            code = 404
        def fake(*_): raise Missing('private details')
        q = DebugRequest(source='void setup() {}', question='Why?', use_ai=True)
        self.assertEqual(debug(q, fake)['fallback_reason'], 'ai_model_not_found')


class RepairTests(unittest.TestCase):
    @patch.dict('os.environ', {'GEMINI_API_KEY':'test'}, clear=True)
    def test_corrected_source(self):
        q = DebugRequest(source='void setup() {}', question='Fix?', use_ai=True)
        code = 'void setup() {}\nvoid loop() {}'
        result = debug(q, lambda *_: json.dumps(dict(summary='Fix', steps=['Compile'], cautions=[], corrected_source=code)))
        self.assertEqual(result['explanation']['corrected_source'], code)
        self.assertEqual(result['response_source'], 'gemini')

    def test_offline_has_no_repair(self):
        q = DebugRequest(source='void setup() {}', question='Fix?')
        self.assertIsNone(debug(q)['explanation']['corrected_source'])

    @patch.dict('os.environ', {'GEMINI_API_KEY':'test'}, clear=True)
    def test_oversized_repair_rejected(self):
        q = DebugRequest(source='void setup() {}', question='Fix?', use_ai=True)
        result = debug(q, lambda *_: json.dumps(dict(summary='Fix', steps=['Compile'], cautions=[], corrected_source='x'*32001)))
        self.assertEqual(result['response_source'], 'offline')

class ReliabilityTests(unittest.TestCase):
    def request(self):
        return DebugRequest(source='void setup() {}', question='Fix?', use_ai=True)

    @patch.dict('os.environ', {'GEMINI_API_KEY':'test'}, clear=True)
    def test_recovers_after_503(self):
        calls, delays = [], []
        class Unavailable(Exception): code = 503
        def fake(prompt, model, key):
            calls.append(model)
            if len(calls) == 1: raise Unavailable()
            return json.dumps(dict(summary='Fix', steps=['Compile'], cautions=[]))
        result = debug(self.request(), fake, delays.append)
        self.assertEqual(result['response_source'], 'gemini')
        self.assertEqual(result['attempts'], 2)
        self.assertEqual(delays, [1])

    @patch.dict('os.environ', {'GEMINI_API_KEY':'test','ELECTROBRIDGE_DEBUGGER_FALLBACK_MODEL':'configured-fallback'}, clear=True)
    def test_configured_fallback(self):
        calls = []
        class Unavailable(Exception): code = 503
        def fake(prompt, model, key):
            calls.append(model)
            if len(calls) < 3: raise Unavailable()
            return json.dumps(dict(summary='Fix', steps=['Compile'], cautions=[]))
        result = debug(self.request(), fake, lambda _:None)
        self.assertEqual(result['model'], 'configured-fallback')
        self.assertEqual(result['attempts'], 3)

    @patch.dict('os.environ', {'GEMINI_API_KEY':'test'}, clear=True)
    def test_retry_limit(self):
        class Unavailable(Exception): code = 503
        def fake(*_): raise Unavailable('private details')
        result = debug(self.request(), fake, lambda _:None)
        self.assertEqual(result['attempts'], 3)
        self.assertEqual(result['fallback_reason'], 'ai_unavailable')
        self.assertNotIn('private details', str(result))

    @patch.dict('os.environ', {'GEMINI_API_KEY':'test'}, clear=True)
    def test_no_retry_for_permanent_errors(self):
        for status in (400,401,403,404,429):
            class Failure(Exception): code = status
            def fake(*_): raise Failure()
            result = debug(self.request(), fake, lambda _:self.fail('unexpected retry'))
            self.assertEqual(result['attempts'], 1)

class CopilotTests(unittest.TestCase):
    def test_local_mixed_evidence(self):
        q=DebugRequest(source='bad',question='Review',compile_status='error',context=json.dumps({'groundError':'Missing GND'}))
        e=debug(q)['explanation']
        self.assertEqual(e['category'],'mixed')
        self.assertTrue(e['hardware_findings'])
        self.assertTrue(e['software_findings'])

    @patch.dict('os.environ', {'GEMINI_API_KEY':'test'}, clear=True)
    def test_hardware_only_does_not_offer_code(self):
        q=DebugRequest(source='bad',question='Review',use_ai=True)
        e=debug(q,lambda *_:json.dumps(dict(summary='Wiring',steps=['Check wiring'],cautions=[],category='hardware',corrected_source='changed')))['explanation']
        self.assertIsNone(e['corrected_source'])

    def test_no_snapshot_not_verified(self):
        q=DebugRequest(source='ok',question='Review',compile_status='ok')
        e=debug(q)['explanation']
        self.assertEqual(e['category'],'undetermined')
        self.assertEqual(e['hardware_findings'],[])
