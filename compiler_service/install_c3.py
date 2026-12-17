from pathlib import Path
p=Path(__file__).resolve().parent.parent/'backend/arduino_compile_api.py'
old="""def compile_endpoint(sketch: SketchRequest, request: Request):
    local_only(request)
    return compile_sketch(sketch.source)"""
new="""def compile_endpoint(sketch: SketchRequest, request: Request):
    local_only(request)
    if os.getenv('ELECTROBRIDGE_COMPILER_MODE') == 'isolated-local':
        from isolated_compile_client import compile_via_service
        return compile_via_service(sketch.source)
    return compile_sketch(sketch.source)"""
text=p.read_text(encoding='utf-8')
if new in text: print('C3 route already installed')
else:
    if text.count(old)!=1: raise SystemExit('Unexpected compiler route; no changes made')
    updated=text.replace(old,new,1); compile(updated,str(p),'exec'); p.write_text(updated,encoding='utf-8'); print('C3 route installed')
