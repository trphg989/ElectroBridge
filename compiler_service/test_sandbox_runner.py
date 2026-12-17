import unittest
from unittest.mock import patch
from compiler_service.sandbox_runner import container_args, compile_isolated, validate_hex

class SandboxRunnerTests(unittest.TestCase):
    def test_flags(self):
        args = container_args('test')
        for flag, value in [('--network','none'),('--user','10001:10001'),('--memory','512m'),('--memory-swap','512m'),('--cpus','1'),('--pids-limit','64'),('--cap-drop','ALL'),('--security-opt','no-new-privileges=true')]:
            self.assertEqual(args[args.index(flag)+1],value)
        self.assertIn('--read-only',args)
        for forbidden in ('--privileged','--mount','-v','--volume','--env','-e','-p','--publish'):
            self.assertNotIn(forbidden,args)
    def test_probe_mode(self):
        self.assertEqual(container_args('test',True)[-1],'--probe')
    def test_invalid_source(self):
        for source in ('',' ','a\x00','x'*32001):
            with self.assertRaises(ValueError):
                compile_isolated(source)
    def test_valid_hex(self):
        validate_hex(':0100000001FE\n:00000001FF\n')
    def test_invalid_hex(self):
        for text in (':0100000001FF\n:00000001FF',':00000001FF',':0100000001FE',':0100000001FE\n:00000001FF\n:00000001FF'):
            with self.assertRaises(ValueError):
                validate_hex(text)
    @patch('compiler_service.sandbox_runner.run_job')
    def test_compile_success(self, job):
        job.return_value = dict(success=True, hex=':0100000001FE\n:00000001FF', diagnostics='')
        self.assertTrue(compile_isolated('void setup(){}')['success'])
    @patch('compiler_service.sandbox_runner.run_job')
    def test_compile_failure(self, job):
        job.return_value = dict(success=False, hex=None, diagnostics='syntax error')
        self.assertFalse(compile_isolated('bad')['success'])
    @patch('compiler_service.sandbox_runner.run_job')
    def test_inconsistent(self, job):
        job.return_value = dict(success=True, hex=None, diagnostics='')
        with self.assertRaises(ValueError):
            compile_isolated('bad')
