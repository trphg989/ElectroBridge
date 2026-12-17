"""C3 local-only adapter. No public cloud access or automatic fallback."""
import json
import os
import httpx
from fastapi import HTTPException
from arduino_log_privacy import sanitize_diagnostics

URL = 'http://127.0.0.1:8769/compile'
MAX_RESPONSE = 1_000_000

def validate_hex(text):
    eof = False
    data = False
    base = 0
    for line in text.splitlines():
        if eof or not line.startswith(':') or len(line) > 521:
            raise ValueError('Invalid HEX record')
        record = bytes.fromhex(line[1:])
        if len(record) < 5 or len(record) != record[0]+5 or sum(record)%256:
            raise ValueError('Invalid HEX checksum')
        count, hi, lo, kind = record[:4]
        address = hi*256+lo
        if kind == 0:
            if base+address+count > 32768:
                raise ValueError('Outside Uno flash')
            data |= count > 0
        elif kind == 1:
            if count or address:
                raise ValueError('Invalid EOF')
            eof = True
        elif kind in (2,4):
            if count != 2 or address:
                raise ValueError('Invalid address record')
            base = int.from_bytes(record[4:6], 'big') << (4 if kind == 2 else 16)
        else:
            raise ValueError('Unsupported HEX record')
    if not eof or not data:
        raise ValueError('Missing HEX data or EOF')

def validate_result(result):
    if not isinstance(result,dict) or set(result) != {'success','hex','diagnostics'}:
        raise ValueError('Invalid result')
    success, firmware, diagnostics = result['success'], result['hex'], result['diagnostics']
    if type(success) is not bool or not isinstance(diagnostics,str) or len(diagnostics)>24000:
        raise ValueError('Invalid result fields')
    if success:
        if not isinstance(firmware,str) or not 0<len(firmware)<=500000:
            raise ValueError('Invalid firmware')
        validate_hex(firmware)
    elif firmware is not None:
        raise ValueError('Unexpected firmware')
    return {'success':success,'hex':firmware,'diagnostics':sanitize_diagnostics(diagnostics)}

def compile_via_service(source):
    token = os.getenv('ELECTROBRIDGE_COMPILER_TOKEN','')
    if len(token)<32 or not token.isascii() or any(c.isspace() for c in token):
        raise HTTPException(503,'Local isolated compiler token is not configured.')
    if not isinstance(source,str) or not source.strip() or len(source)>32000 or '\x00' in source:
        raise HTTPException(422,'Invalid sketch.')
    try:
        with httpx.Client(trust_env=False, follow_redirects=False, timeout=httpx.Timeout(180,connect=3)) as client:
            with client.stream('POST',URL,json={'source':source},headers={'Authorization':'Bearer '+token,'Accept-Encoding':'identity'}) as response:
                if response.status_code != 200:
                    code, detail = {429:(429,'Isolated compiler busy. Try again later.'),
                                    503:(503,'Isolated compiler unavailable or requires operator review.'),
                                    504:(504,'Isolated compiler timed out.')}.get(response.status_code,(502,'Isolated compiler returned an unexpected response.'))
                    raise HTTPException(code,detail)
                if response.headers.get('content-encoding','identity').lower() != 'identity':
                    raise ValueError('Unexpected encoding')
                raw=bytearray()
                for chunk in response.iter_raw():
                    if len(raw)+len(chunk)>MAX_RESPONSE:
                        raise ValueError('Response too large')
                    raw.extend(chunk)
        return validate_result(json.loads(raw))
    except HTTPException:
        raise
    except httpx.TimeoutException:
        raise HTTPException(504,'Isolated compiler timed out.') from None
    except httpx.RequestError:
        raise HTTPException(503,'Local isolated compiler is unavailable.') from None
    except (ValueError,TypeError):
        raise HTTPException(502,'Invalid isolated compiler response.') from None
