const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const ts=require('typescript');const Module=require('node:module');
const old=Module._extensions['.ts'];Module._extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file);
const {verifyBrowserFix}=require('../src/verifyBrowserFix.ts');const {BLINK_HEX}=require('../src/arduinoHex.ts');
if(old)Module._extensions['.ts']=old;else delete Module._extensions['.ts'];
const signal=()=>new AbortController().signal;
const output={success:true,hex:BLINK_HEX,diagnostics:''};
const fake=(compile)=>()=>({compile,cancel(){}});
test('candidate only; result contains no firmware',async()=>{const r=await verifyBrowserFix('candidate',signal(),fake(async s=>{assert.equal(s,'candidate');return output}));assert.equal(r.status,'verified');assert.equal('hex' in r,false)});
test('explicit syntax diagnostic fails',async()=>assert.equal((await verifyBrowserFix('bad',signal(),fake(async()=>{throw Error('[cc1plus] Sketch.ino:3:1: error: expected semicolon')}))).status,'failed'));
for(const error of ['Compilation timed out','Compiler worker failed','Compiler busy','Invalid target or flash overflow'])test(error,async()=>assert.equal((await verifyBrowserFix('code',signal(),fake(async()=>{throw Error(error)}))).status,'unavailable'));
test('bad HEX unavailable',async()=>assert.equal((await verifyBrowserFix('code',signal(),fake(async()=>({...output,hex:'bad'})))).status,'unavailable'));
test('invalid result unavailable',async()=>assert.equal((await verifyBrowserFix('code',signal(),fake(async()=>({...output,success:false})))).status,'unavailable'));
test('invalid source does not create compiler',async()=>{for(const s of ['', 'x'.repeat(32001),'a\0b'])assert.equal((await verifyBrowserFix(s,signal(),()=>{assert.fail('created compiler')})).status,'failed')});
test('already aborted never starts',async()=>{const c=new AbortController();c.abort();assert.equal((await verifyBrowserFix('code',c.signal,()=>{assert.fail('created compiler')})).status,'unavailable')});
test('abort cancels active worker',async()=>{const c=new AbortController();let reject, cancelled=0;const p=verifyBrowserFix('code',c.signal,()=>({compile:()=>new Promise((_,r)=>{reject=r}),cancel(){cancelled++;reject(Error('Compilation cancelled'))}}));c.abort();assert.equal((await p).status,'unavailable');assert.ok(cancelled>=1)});
test('late success after abort never verifies',async()=>{const c=new AbortController();let resolve;const p=verifyBrowserFix('code',c.signal,fake(()=>new Promise(r=>{resolve=r})));c.abort();resolve(output);assert.equal((await p).status,'unavailable')});

test('static SRAM overflow rejects candidate',async()=>assert.equal((await verifyBrowserFix('code',signal(),fake(async()=>{throw Error('Static SRAM overflow or invalid SRAM address')}))).status,'failed'));
test('SRAM diagnostics visible',async()=>assert.match((await verifyBrowserFix('code',signal(),fake(async()=>({...output,diagnostics:'Static SRAM: 30/2048 bytes'})))).detail,/Static SRAM: 30/));
