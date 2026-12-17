"""Conservative recovery guard for the single-user loopback service.

A pending marker survives service crashes; never automatically delete containers
or clear an uncertain job. This is not a public scheduler or distributed lock.
"""
import os
from pathlib import Path
import time
from fastapi import HTTPException
from compiler_service.bounded_process import run_bounded
from compiler_service.sandbox_runner import IMAGE


def state_path():
    base = Path(os.environ['LOCALAPPDATA']) if os.name == 'nt' else Path.home() / '.local' / 'state'
    return base / 'ElectroBridge' / 'compiler-c62' / 'pending-job'


def docker_text(args):
    result = run_bounded(['docker', *args], timeout=8, stdout_limit=65536)
    if result.returncode:
        raise RuntimeError('Docker preflight failed.')
    return result.stdout.decode('utf-8', errors='strict').strip()


def preflight(marker):
    if marker.exists():
        raise RuntimeError('Previous compiler job needs operator review. Pending marker remains.')
    if docker_text(['info', '--format', '{{.OSType}}']) != 'linux':
        raise RuntimeError('Linux Docker Engine required.')
    if docker_text(['image', 'inspect', IMAGE, '--format', '{{.Os}}/{{.Architecture}}']) != 'linux/amd64':
        raise RuntimeError('Expected C2 Linux amd64 image.')
    if docker_text(['ps', '-a', '--filter', 'name=eb-c2-', '--format', '{{.Names}}']):
        raise RuntimeError('Existing C2 containers need operator review.')


class RuntimeGuard:
    def __init__(self, runner, marker=None):
        self.runner = runner
        self.marker = Path(marker) if marker is not None else state_path()
        self.faulted = False
        self.busy = False

    def __call__(self, source):
        if self.faulted:
            raise HTTPException(503, 'Compiler requires operator review.')
        try:
            self.marker.parent.mkdir(parents=True, exist_ok=True)
            # Exclusive creation is atomic on a local filesystem. No source/token.
            with self.marker.open('x', encoding='ascii') as stream:
                stream.write(f'pid={os.getpid()}\n')
                stream.flush()
                os.fsync(stream.fileno())
        except OSError:
            self.faulted = True
            raise HTTPException(503, 'Compiler pending-job guard unavailable.') from None
        self.busy = True
        started = time.monotonic()
        outcome = 'infrastructure_error'
        try:
            result = self.runner(source)
            # compile_isolated validates the result and returns only after cleanup.
            completed = 'success' if result['success'] else 'sketch_error'
            self.marker.unlink()
            outcome = completed
            return result
        except BaseException:
            self.faulted = True
            # On any uncertain result, preserve the marker even if cleanup looked OK.
            raise
        finally:
            self.busy = False
            print(f'compiler_job outcome={outcome} seconds={time.monotonic()-started:.3f}', flush=True)
