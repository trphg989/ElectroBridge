"""Trusted local smoke test adapter; NOT an isolated cloud worker."""
import sys
from pathlib import Path
from compiler_service.app import create_app

def local_app(token):
    backend = Path(__file__).resolve().parent.parent / 'backend'
    sys.path.insert(0, str(backend))
    from arduino_compile_api import compile_sketch
    return create_app(token, compile_sketch)

if __name__ == '__main__':
    import secrets
    from fastapi.testclient import TestClient
    token = secrets.token_urlsafe(32)
    with TestClient(local_app(token)) as client:
        headers = {'Authorization': 'Bearer ' + token}
        good = 'void setup(){pinMode(9,OUTPUT);} void loop(){digitalWrite(9,HIGH);delay(500);digitalWrite(9,LOW);delay(500);}'
        for label, source, expected in [('Blink', good, True), ('Syntax error', good.replace('pinMode(9,OUTPUT);','pinMode(9,OUTPUT)'), False)]:
            r = client.post('/compile', json={'source':source}, headers=headers)
            if r.status_code != 200:
                raise SystemExit(f'{label}: HTTP {r.status_code}: {r.json().get("detail")}')
            data = r.json()
            if data['success'] is not expected or (expected and not data['hex'].startswith(':')):
                raise SystemExit(f'{label}: unexpected compiler result')
            print(f'{label}: PASS (HEX length {len(data["hex"] or "")})')
