"""Real HTTP hop and real Docker compilation, with the actual Arduino route."""
import os, secrets, sys, subprocess, time
from pathlib import Path
import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient

ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'backend'))
from arduino_compile_api import router
from unittest.mock import patch

if __name__=='__main__':
    token=secrets.token_urlsafe(40)
    os.environ.update(ELECTROBRIDGE_COMPILER_TOKEN=token,ELECTROBRIDGE_ARDUINO_COMPILE='1',ELECTROBRIDGE_COMPILER_MODE='isolated-local')
    # Do not reuse or terminate a pre-existing listener.
    import socket
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',8769))
    child_env={k:v for k,v in os.environ.items() if not any(s in k.upper() for s in ('API_KEY','SECRET','TOKEN','PASSWORD'))}
    child_env['ELECTROBRIDGE_COMPILER_TOKEN']=token
    child=subprocess.Popen([sys.executable,'-m','compiler_service.c3_local'],cwd=ROOT,env=child_env)
    try:
        with httpx.Client(trust_env=False,timeout=1) as http:
            for _ in range(100):
                if child.poll() is not None: raise RuntimeError('Service stopped')
                try:
                    if http.get('http://127.0.0.1:8769/healthz').json().get('compiler_enabled'): break
                except (httpx.HTTPError,ValueError): pass
                time.sleep(.1)
            else: raise RuntimeError('Service not ready')
        app=FastAPI(); app.include_router(router)
        with patch('arduino_compile_api.compile_sketch', side_effect=AssertionError('Unexpected direct compiler call')), TestClient(app,client=('127.0.0.1',12345)) as client:
            headers={'Origin':'http://127.0.0.1:5174','X-ElectroBridge-Local':'1'}
            good='void setup(){pinMode(9,OUTPUT);} void loop(){digitalWrite(9,HIGH);delay(500);digitalWrite(9,LOW);delay(500);}'
            for label,source,expected in [('Blink',good,True),('Syntax error',good.replace('pinMode(9,OUTPUT);','pinMode(9,OUTPUT)'),False)]:
                r=client.post('/api/arduino/compile',json={'source':source},headers=headers)
                assert r.status_code==200,(label,r.status_code,r.text[:300])
                result=r.json(); assert result['success'] is expected,label
                print(f'{label}: PASS (HEX length {len(result["hex"] or "")})')
            os.environ['ELECTROBRIDGE_ARDUINO_COMPILE']='0'
            assert client.post('/api/arduino/compile',json={'source':good},headers=headers).status_code==503
            print('Disabled compiler: PASS')
    finally:
        child.terminate()
        try: child.wait(timeout=10)
        except subprocess.TimeoutExpired: child.kill(); child.wait()
