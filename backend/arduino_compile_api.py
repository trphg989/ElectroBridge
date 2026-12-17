"""Local, opt-in Arduino Uno sketch compiler. Not a public sandbox."""
import os
import shutil
import subprocess
import tempfile
import threading
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from arduino_log_privacy import sanitize_diagnostics

router = APIRouter(prefix='/api/arduino', tags=['Arduino Compiler'])
BOARD = 'arduino:avr:uno'
LOCK = threading.Lock()
ORIGINS = {'http://127.0.0.1:5174', 'http://localhost:5174'}


class SketchRequest(BaseModel):
    source: str = Field(min_length=1, max_length=32000)


def enabled():
    return os.getenv('ELECTROBRIDGE_ARDUINO_COMPILE') == '1'


def local_only(request: Request):
    if not enabled():
        raise HTTPException(503, 'Local compiler disabled. Enable ELECTROBRIDGE_ARDUINO_COMPILE=1 in the local backend.')
    if (not request.client or request.client.host not in ('127.0.0.1', '::1')
            or request.headers.get('origin') not in ORIGINS
            or request.headers.get('x-electrobridge-local') != '1'):
        raise HTTPException(403, 'Compiler is restricted to the local development UI.')


def compile_sketch(source: str):
    cli = shutil.which('arduino-cli')
    if not cli:
        raise HTTPException(503, 'Arduino CLI not found on backend PATH.')
    if not source.strip() or '\x00' in source:
        raise HTTPException(422, 'Sketch is empty or invalid.')
    if not LOCK.acquire(blocking=False):
        raise HTTPException(429, 'Compiler busy. Try again after the current build.')
    try:
        with tempfile.TemporaryDirectory(prefix='electrobridge-arduino-') as folder:
            root = Path(folder)
            sketch = root / 'Sketch'
            sketch.mkdir()
            (sketch / 'Sketch.ino').write_text(source, encoding='utf-8')
            output = root / 'output'
            output.mkdir()
            log_path = root / 'compiler.log'
            # No user-supplied arguments, shell, board selection, paths or upload.
            args = [cli, 'compile', '--fqbn', BOARD, '--jobs', '1', '--output-dir', str(output), str(sketch)]
            env = {k: v for k, v in os.environ.items() if not any(s in k.upper() for s in ('API_KEY', 'SECRET', 'TOKEN', 'PASSWORD'))}
            try:
                with log_path.open('wb') as log:
                    result = subprocess.run(args, cwd=root, stdout=log, stderr=subprocess.STDOUT,
                                            timeout=90, check=False, shell=False, env=env)
            except subprocess.TimeoutExpired:
                raise HTTPException(504, 'Arduino compilation timed out (90 seconds).')
            except OSError:
                raise HTTPException(503, 'Unable to start Arduino CLI.')
            with log_path.open('rb') as log:
                if log_path.stat().st_size > 24000:
                    log.seek(-24000, 2)
                diagnostics = log.read().decode('utf-8', errors='replace')
            diagnostics = sanitize_diagnostics(diagnostics)
            if result.returncode != 0:
                return {'success': False, 'hex': None, 'diagnostics': diagnostics or 'Compilation failed.'}
            firmware = output / 'Sketch.ino.hex'
            if not firmware.is_file() or not 0 < firmware.stat().st_size <= 500000:
                raise HTTPException(502, 'Compiler did not produce a valid application HEX artifact.')
            return {'success': True, 'hex': firmware.read_text(encoding='ascii'), 'diagnostics': diagnostics}
    finally:
        LOCK.release()


@router.post('/compile')
def compile_endpoint(sketch: SketchRequest, request: Request):
    local_only(request)
    if os.getenv('ELECTROBRIDGE_COMPILER_MODE') == 'isolated-local':
        from isolated_compile_client import compile_via_service
        return compile_via_service(sketch.source)
    return compile_sketch(sketch.source)


from arduino_debugger import DebugRequest, debug

@router.post('/debug')
def debug_endpoint(payload: DebugRequest, request: Request):
    # Trust only an internal ASGI scope marker from DemoGateway.
    if request.scope.get('electrobridge_hosted_debug') is not True:
        local_only(request)
    return debug(payload)
