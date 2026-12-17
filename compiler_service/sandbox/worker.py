"""One-shot worker. No HTTP listener, no host mounts, no credentials."""
import json
import os
from pathlib import Path
import subprocess
import sys


def probe():
    status = dict(line.split(':', 1) for line in Path('/proc/self/status').read_text().splitlines() if ':' in line)
    mounts = [line.split() for line in Path('/proc/mounts').read_text().splitlines()]
    root = next(m for m in mounts if m[1] == '/')
    cg = Path('/sys/fs/cgroup')
    checks = {
        'non_root': os.getuid() == 10001,
        'no_capabilities': int(status['CapEff'].strip(), 16) == 0,
        'no_new_privileges': status['NoNewPrivs'].strip() == '1',
        'root_read_only': 'ro' in root[3].split(','),
        'network_none': set(os.listdir('/sys/class/net')) == {'lo'},
        'memory_512m': (cg / 'memory.max').read_text().strip() == '536870912',
        'swap_zero': (cg / 'memory.swap.max').read_text().strip() == '0',
        'cpu_one': (cg / 'cpu.max').read_text().split()[0] == (cg / 'cpu.max').read_text().split()[1],
        'pids_64': (cg / 'pids.max').read_text().strip() == '64',
        'no_secret_env': not any(k for k in os.environ if any(s in k.upper() for s in ('API_KEY', 'TOKEN', 'PASSWORD', 'SECRET'))),
        'temporary_work': any(m[1] == '/work' and m[2] == 'tmpfs' for m in mounts),
    }
    print(json.dumps(checks))
    return 0 if all(checks.values()) else 1


def compile_source(source):
    if not isinstance(source, str) or not source.strip() or len(source) > 32000 or '\x00' in source:
        raise ValueError('Invalid sketch')
    root = Path('/work')
    sketch = root / 'Sketch'
    sketch.mkdir()
    (sketch / 'Sketch.ino').write_text(source, encoding='utf-8')
    for name in ('output', 'build', 'cache', 'user', 'downloads'):
        (root / name).mkdir(exist_ok=True)
    log = root / 'compile.log'
    args = ['arduino-cli', '--config-file', '/opt/arduino/config.yaml', 'compile', '--fqbn', 'arduino:avr:uno', '--jobs', '1', '--build-path', '/work/build', '--output-dir', '/work/output', '/work/Sketch']
    with log.open('wb') as stream:
        result = subprocess.run(args, stdin=subprocess.DEVNULL, stdout=stream, stderr=subprocess.STDOUT, timeout=90, check=False)
    with log.open('rb') as stream:
        stream.seek(max(0, log.stat().st_size - 24000))
        diagnostics = stream.read().decode('utf-8', errors='replace')[-24000:]
    diagnostics = diagnostics.replace('/work/', '[workspace]/').replace('/opt/arduino/data/', '[toolchain]/')
    if result.returncode:
        return {'success': False, 'hex': None, 'diagnostics': diagnostics or 'Compilation failed.'}
    firmware = root / 'output/Sketch.ino.hex'
    if not firmware.is_file() or not 0 < firmware.stat().st_size <= 500000:
        raise ValueError('Invalid firmware artifact')
    return {'success': True, 'hex': firmware.read_text(encoding='ascii'), 'diagnostics': diagnostics}


if __name__ == '__main__':
    if sys.argv[1:] == ['--probe']:
        sys.exit(probe())
    try:
        raw = sys.stdin.buffer.read(200001)
        if len(raw) > 200000:
            raise ValueError('Request too large')
        payload = json.loads(raw)
        if not isinstance(payload, dict) or set(payload) != {'source'}:
            raise ValueError('Invalid request')
        print(json.dumps(compile_source(payload['source']), ensure_ascii=True))
    except subprocess.TimeoutExpired:
        print('Worker compilation timed out.', file=sys.stderr)
        sys.exit(124)
    except Exception:
        print('Worker failed; no internal details returned.', file=sys.stderr)
        sys.exit(1)
