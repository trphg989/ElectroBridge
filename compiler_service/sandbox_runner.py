"""Trusted local C2 harness. Do not expose Docker access through an HTTP service."""
import json
import subprocess
import threading
import uuid
from compiler_service.app import CompileResult

IMAGE = 'electrobridge-arduino-c2:local'
LOCK = threading.Lock()


def container_args(name, probe=False):
    return ['docker', 'create', '-i', '--name', name, '--pull', 'never',
            '--network', 'none', '--read-only', '--user', '10001:10001',
            '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges=true',
            '--cpus', '1', '--memory', '512m', '--memory-swap', '512m',
            '--pids-limit', '64', '--ulimit', 'core=0:0', '--ulimit', 'fsize=33554432:33554432',
            '--tmpfs', '/work:rw,nosuid,nodev,noexec,size=256m,uid=10001,gid=10001,mode=0700',
            '--tmpfs', '/tmp:rw,nosuid,nodev,noexec,size=64m,uid=10001,gid=10001,mode=0700',
            '--log-driver', 'none', IMAGE] + (['--probe'] if probe else [])


def run_job(payload=None, probe=False):
    if not LOCK.acquire(blocking=False):
        raise RuntimeError('Sandbox busy')
    name = 'eb-c2-' + uuid.uuid4().hex
    try:
        created = subprocess.run(container_args(name, probe), capture_output=True, timeout=20)
        if created.returncode:
            raise RuntimeError('Docker create failed: ' + created.stderr.decode(errors='replace')[-1000:])
        result = subprocess.run(['docker', 'start', '-ai', name], input=json.dumps(payload).encode('utf-8'), capture_output=True, timeout=100)
        if result.returncode:
            raise RuntimeError('Worker failed: ' + result.stderr.decode(errors='replace')[-1000:] + ' ' + result.stdout.decode(errors='replace')[-1000:])
        if len(result.stdout) > 4000000:
            raise RuntimeError('Worker output too large')
        return json.loads(result.stdout)
    finally:
        try:
            subprocess.run(['docker', 'rm', '-f', name], capture_output=True, timeout=20)
        finally:
            LOCK.release()


def compile_isolated(source):
    if not isinstance(source, str) or not source.strip() or len(source) > 32000 or '\x00' in source:
        raise ValueError('Invalid sketch')
    result = CompileResult.model_validate(run_job({'source': source}))
    if result.success != bool(result.hex):
        raise ValueError('Inconsistent result')
    if result.hex:
        validate_hex(result.hex)
    return result.model_dump()


def validate_hex(text):
    eof = False
    data = False
    for line in text.splitlines():
        if eof or not line.startswith(':'):
            raise ValueError('Invalid HEX record')
        record = bytes.fromhex(line[1:])
        if len(record) < 5 or len(record) != record[0] + 5 or sum(record) % 256:
            raise ValueError('Invalid HEX checksum or length')
        if record[3] == 0 and record[0]:
            data = True
        if record[3] == 1:
            if record[0] or record[1] or record[2]:
                raise ValueError('Invalid EOF')
            eof = True
    if not eof or not data:
        raise ValueError('Missing HEX data or EOF')


if __name__ == '__main__':
    checks = run_job(probe=True)
    for key, value in checks.items():
        print(f'{key}: {"PASS" if value else "FAIL"}')
    if not checks or not all(checks.values()):
        raise SystemExit('Sandbox probe failed')
    good = 'void setup(){pinMode(9,OUTPUT);} void loop(){digitalWrite(9,HIGH);delay(500);digitalWrite(9,LOW);delay(500);}'
    for label, source, expected in [('Blink', good, True), ('Syntax error', good.replace('pinMode(9,OUTPUT);','pinMode(9,OUTPUT)'), False)]:
        result = compile_isolated(source)
        if result['success'] is not expected:
            print(result['diagnostics'])
            raise SystemExit(label + ': FAIL')
        print(f'{label}: PASS (HEX length {len(result["hex"] or "")})')
