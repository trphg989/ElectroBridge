import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { UIEvent } from 'react'
import './ArduinoSketchEditor.css'
import ArduinoDebugger from './ArduinoDebugger'
import { verifyAiFix, type FixVerification } from './verifyAiFix'
import { verifyBrowserFix } from './verifyBrowserFix'
import { getSharedFirmware, publishFirmware, subscribeFirmware, invalidateSharedFirmware, acquireCompile, releaseCompile } from './sharedFirmware'
import { browserCompilerEnabled, makeBrowserCompiler } from './browserCompiler'
import { BLINK, getSketch, setSketch, subscribeSketch } from './sharedSketch'

const INPUT = `void setup() {
  pinMode(2, INPUT);
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_BUILTIN, digitalRead(2));
}
`
const PWM = `void setup() {
  pinMode(9, OUTPUT);
  analogWrite(9, 128);
}
void loop() {}
`
const PULLUP = `void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(LED_BUILTIN, OUTPUT);
}
void loop() {
  digitalWrite(LED_BUILTIN, !digitalRead(2));
}
`
const ANALOG = `void setup() {
  pinMode(9, OUTPUT);
}
void loop() {
  int reading = analogRead(A0);
  analogWrite(9, reading / 4);
  delay(10);
}
`
const SERIAL = `void setup() {
  Serial.begin(9600);
  Serial.println("Ready");
}
void loop() {
  Serial.println(analogRead(A0));
  delay(100);
}
`
const ECHO = `void setup() {
  Serial.begin(9600);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.println("Send 1 or 0");
}
void loop() {
  if (Serial.available()) {
    int c = Serial.read();
    if (c == '1' || c == '0') {
      digitalWrite(LED_BUILTIN, c == '1');
    }
    Serial.write(c);
  }
}
`
const TOKENS = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:void|int|bool|char|long|float|double|unsigned|const|if|else|while|for|return|true|false)\b|\b(?:setup|loop|pinMode|digitalWrite|digitalRead|analogRead|analogReference|analogWrite|delay|millis|HIGH|LOW|OUTPUT|INPUT|INPUT_PULLUP|LED_BUILTIN)\b|\b(?:0x[\da-fA-F]+|\d+(?:\.\d+)?)\b)/g
function highlight(source:string){
 return source.split(TOKENS).map((s,i)=>i%2===0?s:<span key={i} className={s.startsWith('//')||s.startsWith('/*')?'cpp-comment':s.startsWith('"')||s.startsWith("'")?'cpp-string':/^\d/.test(s)?'cpp-number':'cpp-keyword'}>{s}</span>)
}
interface CompileResult {success:boolean;hex:string|null;diagnostics:string}
export default function ArduinoSketchEditor({onCompiled, onStart, onFinish, disabled, debugContext}:{onCompiled:(hex:string,run:boolean)=>void;onStart:()=>void;onFinish:()=>void;disabled:boolean;debugContext?:object}){
 const source=useSyncExternalStore(subscribeSketch,getSketch)
 const shared=useSyncExternalStore(subscribeFirmware,getSharedFirmware)
 const [checking,setChecking]=useState(false)
 const checkingRef=useRef(false)
 const [busy,setBusy]=useState(false),[log,setLog]=useState(''),[result,setResult]=useState<'idle'|'ok'|'error'>('idle')
 const codeRef=useRef<HTMLPreElement>(null),gutter=useRef<HTMLPreElement>(null),inFlight=useRef(false)
 const [mode,setMode]=useState<'browser'|'local'>(browserCompilerEnabled?'browser':'local')
 const browser=useRef<ReturnType<typeof makeBrowserCompiler>|null>(null), abort=useRef<AbortController|null>(null), revision=useRef(0), mounted=useRef(false)
 useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;browser.current?.cancel();abort.current?.abort()}},[])
 const effectiveResult=result==='idle'&&shared?.source===source?'ok':result
 const [repairBackup,setRepairBackup]=useState<{before:string;after:string}|null>(null)
 useEffect(()=>subscribeSketch(()=>{revision.current++;browser.current?.cancel();abort.current?.abort();setResult('idle');setLog('')}),[])
 function update(text:string){setSketch(text);setResult('idle');setLog('')}
 function sync(e:UIEvent<HTMLTextAreaElement>){const t=e.currentTarget;if(codeRef.current){codeRef.current.scrollTop=t.scrollTop;codeRef.current.scrollLeft=t.scrollLeft}if(gutter.current)gutter.current.scrollTop=t.scrollTop}
 async function compile(run:boolean){
  if(inFlight.current||checkingRef.current||disabled)return;if(!acquireCompile()){setLog('Another lab is compiling. Try again.');return}inFlight.current=true;setBusy(true);setResult('idle');setLog('Compiling for Arduino Uno…');invalidateSharedFirmware();onStart()
  const captured=revision.current
  try{
   let output:CompileResult
   if(mode==='browser'){
    browser.current??=makeBrowserCompiler()
    output=await browser.current.compile(source)
   }else{
    abort.current=new AbortController()
    const response=await fetch('/api/arduino/compile',{method:'POST',headers:{'Content-Type':'application/json','X-ElectroBridge-Local':'1'},body:JSON.stringify({source}),signal:AbortSignal.any([abort.current.signal,AbortSignal.timeout(210000)])})
    const data=await response.json()
    if(!response.ok)throw new Error(typeof data.detail==='string'?data.detail:`Compiler API HTTP ${response.status}`)
    output=data as CompileResult
   }
   if(!mounted.current)return
   if(revision.current!==captured||getSketch()!==source){setResult('idle');setLog('Sketch changed during compilation. Compile again.');return}
   if(!output.success||!output.hex){setResult('error');setLog(output.diagnostics||'Compilation failed.');return}
   onCompiled(output.hex,run);publishFirmware(source,output.hex);setResult('ok');setLog(output.diagnostics||'Compilation succeeded.')
  }catch(e){if(mounted.current){setResult('error');setLog(String(e))}}finally{releaseCompile();abort.current=null;inFlight.current=false;if(mounted.current){setBusy(false);onFinish()}}
 }
 async function verifyFix(code:string,signal:AbortSignal):Promise<FixVerification>{
  if(disabled||inFlight.current||checkingRef.current||!acquireCompile())return {status:'unavailable',detail:'Another compilation is active.'}
  checkingRef.current=true;setChecking(true)
  try{return await (mode==='browser'?verifyBrowserFix(code,signal,makeBrowserCompiler):verifyAiFix(code,signal))}
  finally{releaseCompile();checkingRef.current=false;if(mounted.current)setChecking(false)}
 }
 function loadShared(){
  if(inFlight.current||checkingRef.current||disabled)return
  const artifact=getSharedFirmware()
  if(!artifact||artifact.source!==getSketch())return
  try{onCompiled(artifact.hex,false);setResult('ok');setLog('Shared compiled firmware loaded. Local simulation reset; not running.')}
  catch(e){setResult('error');setLog(String(e))}
 }
 function download(){const url=URL.createObjectURL(new Blob([source],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='Sketch.ino';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 return <article className="arduino-sketch"><h2>Arduino C++ Sketch</h2><p>Uno R3 · Shared source between both labs, saved in this browser. Remove secrets before exporting or sharing. Compile once, then explicitly load the shared firmware in either lab. Loading resets the local simulator without running. CPU, GPIO and capacitor state are independent; source edits invalidate the shared artifact. Trusted sketches only. Compile does not upload to hardware.</p>
 {browserCompilerEnabled&&<div className="arduino-controls"><label>Compiler engine <select value={mode} disabled={checking||busy||disabled} onChange={e=>{setMode(e.target.value==='browser'?'browser':'local');setResult('idle');setLog('')}}><option value="browser">Browser (WebAssembly)</option>{import.meta.env.DEV&&<option value="local">Local (Docker / CLI)</option>}</select></label><span>{mode==='browser'?'PCBKit WASM (Arduino core only) · C++ header injected; declare functions before use. AI Verify uses the selected compiler.':'Local compiler API'}</span>{!import.meta.env.DEV&&<a href="/__eb_wasm/SOURCE_AND_LICENSES.txt" target="_blank" rel="noreferrer">Toolchain source &amp; licenses</a>}</div>}
 <div className="arduino-controls"><button disabled={checking||busy} onClick={()=>update(BLINK)}>C++ Blink</button><button disabled={checking||busy} onClick={()=>update(INPUT)}>C++ Digital Input</button><button disabled={checking||busy} onClick={()=>update(PWM)}>C++ PWM D9</button><button disabled={checking||busy} onClick={()=>update(PULLUP)}>C++ Pull-up Button</button><button disabled={checking||busy} onClick={()=>update(ANALOG)}>C++ ADC to PWM</button><button disabled={checking||busy} onClick={()=>update(SERIAL)}>C++ Serial ADC</button><button disabled={checking||busy} onClick={()=>update(ECHO)}>C++ Serial Echo</button><label>Import .ino <input disabled={checking||busy} type="file" accept=".ino" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{if(file.size>128000)throw new Error('Sketch too large');const text=await file.text();if(text.length>32000)throw new Error('Sketch too large');if(!inFlight.current&&!checkingRef.current)update(text)}catch(err){setResult('error');setLog(String(err))}}}/></label><button onClick={download}>Export .ino</button></div>
 <div className="cpp-editor"><pre ref={gutter} className="cpp-gutter" aria-hidden="true">{source.split('\n').map((_,i)=>i+1).join('\n')}</pre><div className="cpp-code"><pre ref={codeRef} aria-hidden="true">{highlight(source)}{'\n'}</pre><textarea aria-label="Arduino C++ source" wrap="off" spellCheck={false} autoCapitalize="off" autoCorrect="off" value={source} disabled={checking||busy} maxLength={32000} onScroll={sync} onChange={e=>update(e.target.value)}/></div></div>
 <div className="arduino-controls"><button disabled={checking||busy||disabled||!source.trim()} onClick={()=>void compile(false)}>Compile</button><button disabled={checking||busy||disabled||!source.trim()} onClick={()=>void compile(true)}>Compile &amp; Run</button>{browserCompilerEnabled&&mode==='browser'&&<button disabled={!busy} onClick={()=>browser.current?.cancel()}>Cancel</button>}<button disabled={checking||busy||disabled||!shared} onClick={loadShared}>Load shared firmware</button></div><p role="status">{shared?'Shared Uno firmware available for current sketch.':'No shared firmware for current sketch. Compile first.'}</p>
 <p role="status">{busy?'Compiling…':effectiveResult==='ok'?(result==='idle'?'Compiled shared firmware available (not necessarily loaded)':'Compiled successfully'):result==='error'?'Compilation failed':'Compile to load the current sketch.'}</p>{log&&<pre role={result==='error'?'alert':undefined} className={`cpp-console ${result==='error'?'arduino-error':''}`}>{log}</pre>}
 <ArduinoDebugger source={source} diagnostics={log} compileStatus={busy?'idle':effectiveResult} context={debugContext} compilerMode={mode} verifyFix={verifyFix} repairDisabled={busy||disabled} canUndo={repairBackup!==null&&source===repairBackup.after} onApply={(code,original)=>{if(inFlight.current||checkingRef.current||disabled||source!==original)return;setRepairBackup({before:source,after:code});update(code)}} onUndo={()=>{if(inFlight.current||checkingRef.current||disabled||repairBackup===null||source!==repairBackup.after)return;update(repairBackup.before);setRepairBackup(null)}} onVerify={()=>void compile(false)}/>
 </article>
}
