"""Trusted local C2 harness. Do not expose Docker access through an HTTP service."""
import json
import subprocess
import threading
import time
import uuid
from compiler_service.app import CompileResult
from compiler_service.bounded_process import run_bounded
from fastapi import HTTPException

IMAGE = 'electrobridge-arduino-c2:local'
LOCK = threading.Lock()
CLEANUP_FAILED = False
JOB_BUDGET = 115
CLEANUP_BUDGET = 30


def remaining_time(deadline, cap):
    seconds = min(cap, deadline - time.monotonic())
    if seconds <= 0:
        raise subprocess.TimeoutExpired("sandbox phase", cap)
    return seconds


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
    global CLEANUP_FAILED
    if not LOCK.acquire(blocking=False):
        raise HTTPException(429, 'Sandbox busy.')
    name = 'eb-c2-' + uuid.uuid4().hex
    try:
        if CLEANUP_FAILED:
            raise HTTPException(503, 'Sandbox requires operator cleanup.')
        try:
            deadline = time.monotonic() + JOB_BUDGET
            created = run_bounded(container_args(name, probe), timeout=remaining_time(deadline, 15), stdout_limit=4096)
            if created.returncode:
                raise HTTPException(503, 'Sandbox creation failed.')
            result = run_bounded(['docker', 'start', '-ai', name], input_data=json.dumps(payload, ensure_ascii=False).encode('utf-8'), timeout=remaining_time(deadline, 100))
            if result.returncode == 124:
                raise HTTPException(504, 'Sandbox compilation timed out.')
            if result.returncode:
                raise HTTPException(502, 'Sandbox worker failed.')
            return json.loads(result.stdout)
        except subprocess.TimeoutExpired:
            raise HTTPException(504, 'Sandbox timed out.') from None
        finally:
            try:
                cleanup_deadline = time.monotonic() + CLEANUP_BUDGET
                removed = run_bounded(['docker', 'rm', '-f', name], timeout=remaining_time(cleanup_deadline, 20), stdout_limit=4096)
                if removed.returncode:
                    # Check absence using a successful daemon query, not error text.
                    remaining = run_bounded(['docker','ps','-a','--filter','name=^/'+name+'$','--format','{{.Names}}'], timeout=remaining_time(cleanup_deadline, 10), stdout_limit=4096)
                    if remaining.returncode or remaining.stdout.strip():
                        raise RuntimeError('Cleanup not confirmed')
            except Exception:
                CLEANUP_FAILED = True
                raise HTTPException(503, 'Sandbox cleanup could not be confirmed.') from None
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
