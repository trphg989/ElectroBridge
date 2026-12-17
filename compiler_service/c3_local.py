"""Loopback-only compiler service. Trusted developer sketches only."""
import os
import uvicorn
from fastapi.responses import JSONResponse
from compiler_service.app import create_app
from compiler_service.sandbox_runner import compile_isolated
from compiler_service.runtime_guard import RuntimeGuard, preflight

if __name__ == '__main__':
    token = os.environ.get('ELECTROBRIDGE_COMPILER_TOKEN','')
    guard = RuntimeGuard(compile_isolated)
    app = create_app(token, guard)
    try:
        preflight(guard.marker)
    except Exception:
        raise SystemExit('Compiler startup refused: check Linux Docker, C2 image, pending marker and C2 containers.') from None

    @app.get('/readyz')
    def readiness():
        # Logical readiness, not a continuous Docker daemon probe.
        ready = not guard.faulted and (guard.busy or not guard.marker.exists())
        return JSONResponse({'ready': ready, 'busy': guard.busy}, status_code=200 if ready else 503)

    uvicorn.run(app,host='127.0.0.1',port=8769,workers=1,access_log=False,
                limit_concurrency=16,backlog=16,timeout_keep_alive=2,timeout_graceful_shutdown=175)
