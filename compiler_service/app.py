"""C1 protocol prototype. Never expose the trusted local runner to the Internet."""
import secrets
import threading
from typing import Callable
from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from compiler_service.request_guard import CompileIngress

class CompileRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    source: str = Field(min_length=1, max_length=32000)

class CompileResult(BaseModel):
    model_config = ConfigDict(extra='forbid')
    success: bool
    hex: str | None = Field(max_length=500000)
    diagnostics: str = Field(max_length=24000)

def create_app(token: str, runner: Callable | None = None):
    if len(token) < 32 or not token.isascii() or any(c.isspace() for c in token):
        raise ValueError('Use a random service token of at least 32 characters.')
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(CompileIngress, token=token)
    lock = threading.Lock()

    @app.get('/healthz')
    def health():
        return {'status': 'ok', 'compiler_enabled': runner is not None}

    @app.post('/compile', response_model=CompileResult)
    def compile_endpoint(payload: CompileRequest, request: Request):
        supplied = request.headers.get('authorization', '')
        if not secrets.compare_digest(supplied.encode(), ('Bearer ' + token).encode()):
            raise HTTPException(401, 'Compiler authentication required.')
        if runner is None:
            raise HTTPException(503, 'Compiler execution disabled.')
        if not payload.source.strip() or '\x00' in payload.source:
            raise HTTPException(422, 'Invalid sketch.')
        if not lock.acquire(blocking=False):
            raise HTTPException(429, 'Compiler busy.')
        try:
            result = CompileResult.model_validate(runner(payload.source))
            if result.success != bool(result.hex):
                raise ValueError('Invalid compiler result')
            return result
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(502, 'Compiler returned an invalid result.') from None
        finally:
            lock.release()
    return app
