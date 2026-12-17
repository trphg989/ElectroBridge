"""Loopback-only C3 service for trusted developer sketches; not a public worker."""
import os
import uvicorn
from compiler_service.app import create_app
from compiler_service.sandbox_runner import compile_isolated

if __name__ == '__main__':
    token = os.environ.get('ELECTROBRIDGE_COMPILER_TOKEN','')
    app = create_app(token, compile_isolated)
    uvicorn.run(app,host='127.0.0.1',port=8769,workers=1,access_log=False)
