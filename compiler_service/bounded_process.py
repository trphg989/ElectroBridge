"""Portable bounded subprocess I/O; kill the local CLI on overflow or timeout."""
import subprocess
import threading
import time

class OutputLimitError(RuntimeError):
    pass

def run_bounded(args, *, input_data=None, timeout=20, stdout_limit=1_000_000, stderr_limit=65_536):
    deadline = time.monotonic() + timeout
    proc = subprocess.Popen(args, stdin=subprocess.PIPE if input_data is not None else subprocess.DEVNULL,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    overflow = threading.Event()
    errors = threading.Event()
    out, err = bytearray(), bytearray()
    def read(stream, buf, limit):
        try:
            while True:
                chunk = stream.read1(8192)
                if not chunk:
                    return
                if len(buf) + len(chunk) > limit:
                    overflow.set()
                    return
                buf.extend(chunk)
        except OSError:
            errors.set()
    def write():
        try:
            with proc.stdin as stream:
                stream.write(input_data)
        except (BrokenPipeError, OSError):
            pass
    threads = [threading.Thread(target=read,args=(proc.stdout,out,stdout_limit),daemon=True),
               threading.Thread(target=read,args=(proc.stderr,err,stderr_limit),daemon=True)]
    if input_data is not None:
        threads.append(threading.Thread(target=write,daemon=True))
    for thread in threads:
        thread.start()
    try:
        while proc.poll() is None or any(t.is_alive() for t in threads):
            if overflow.is_set():
                raise OutputLimitError('Process output limit exceeded.')
            if errors.is_set():
                raise RuntimeError('Process output read failed.')
            if time.monotonic() >= deadline:
                raise subprocess.TimeoutExpired(args, timeout)
            time.sleep(.01)
        if overflow.is_set():
            raise OutputLimitError('Process output limit exceeded.')
        if errors.is_set():
            raise RuntimeError('Process output read failed.')
        return subprocess.CompletedProcess(args, proc.returncode, bytes(out), bytes(err))
    finally:
        if proc.poll() is None:
            proc.kill()
        proc.wait(timeout=5)
        for thread in threads:
            thread.join(timeout=.2)
        for stream in (proc.stdin, proc.stdout, proc.stderr):
            if stream is not None and not any(t.is_alive() for t in threads):
                stream.close()
