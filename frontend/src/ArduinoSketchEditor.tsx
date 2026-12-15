import { useRef, useState } from 'react'
import type { UIEvent } from 'react'
import './ArduinoSketchEditor.css'

const BLINK = `void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(1000);
  digitalWrite(LED_BUILTIN, LOW);
  delay(1000);
}
`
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
export default function ArduinoSketchEditor({onCompiled, onStart, onFinish, disabled}:{onCompiled:(hex:string,run:boolean)=>void;onStart:()=>void;onFinish:()=>void;disabled:boolean}){
 const [source,setSource]=useState(BLINK),[busy,setBusy]=useState(false),[log,setLog]=useState(''),[result,setResult]=useState<'idle'|'ok'|'error'>('idle')
 const codeRef=useRef<HTMLPreElement>(null),gutter=useRef<HTMLPreElement>(null),inFlight=useRef(false)
 function update(text:string){setSource(text);setResult('idle');setLog('')}
 function sync(e:UIEvent<HTMLTextAreaElement>){const t=e.currentTarget;if(codeRef.current){codeRef.current.scrollTop=t.scrollTop;codeRef.current.scrollLeft=t.scrollLeft}if(gutter.current)gutter.current.scrollTop=t.scrollTop}
 async function compile(run:boolean){
  if(inFlight.current||disabled)return;inFlight.current=true;setBusy(true);setResult('idle');setLog('Compiling for Arduino Uno…');onStart()
  try{
   const response=await fetch('/api/arduino/compile',{method:'POST',headers:{'Content-Type':'application/json','X-ElectroBridge-Local':'1'},body:JSON.stringify({source}),signal:AbortSignal.timeout(105000)})
   const data=await response.json()
   if(!response.ok)throw new Error(typeof data.detail==='string'?data.detail:`Compiler API HTTP ${response.status}`)
   const output=data as CompileResult
   if(!output.success||!output.hex){setResult('error');setLog(output.diagnostics||'Compilation failed.');return}
   onCompiled(output.hex,run);setResult('ok');setLog(output.diagnostics||'Compilation succeeded.')
  }catch(e){setResult('error');setLog(String(e))}finally{inFlight.current=false;setBusy(false);onFinish()}
 }
 function download(){const url=URL.createObjectURL(new Blob([source],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='Sketch.ino';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 return <article className="arduino-sketch"><h2>Arduino C++ Sketch</h2><p>Local compiler · Uno R3 · Trusted sketches only. Compile does not upload to hardware.</p>
 <div className="arduino-controls"><button disabled={busy} onClick={()=>update(BLINK)}>C++ Blink</button><button disabled={busy} onClick={()=>update(INPUT)}>C++ Digital Input</button><button disabled={busy} onClick={()=>update(PWM)}>C++ PWM D9</button><button disabled={busy} onClick={()=>update(PULLUP)}>C++ Pull-up Button</button><button disabled={busy} onClick={()=>update(ANALOG)}>C++ ADC to PWM</button><button disabled={busy} onClick={()=>update(SERIAL)}>C++ Serial ADC</button><button disabled={busy} onClick={()=>update(ECHO)}>C++ Serial Echo</button><label>Import .ino <input disabled={busy} type="file" accept=".ino" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{if(file.size>128000)throw new Error('Sketch too large');const text=await file.text();if(text.length>32000)throw new Error('Sketch too large');if(!inFlight.current)update(text)}catch(err){setResult('error');setLog(String(err))}}}/></label><button onClick={download}>Export .ino</button></div>
 <div className="cpp-editor"><pre ref={gutter} className="cpp-gutter" aria-hidden="true">{source.split('\n').map((_,i)=>i+1).join('\n')}</pre><div className="cpp-code"><pre ref={codeRef} aria-hidden="true">{highlight(source)}{'\n'}</pre><textarea aria-label="Arduino C++ source" wrap="off" spellCheck={false} autoCapitalize="off" autoCorrect="off" value={source} disabled={busy} maxLength={32000} onScroll={sync} onChange={e=>update(e.target.value)}/></div></div>
 <div className="arduino-controls"><button disabled={busy||disabled||!source.trim()} onClick={()=>void compile(false)}>Compile</button><button disabled={busy||disabled||!source.trim()} onClick={()=>void compile(true)}>Compile &amp; Run</button></div>
 <p role="status">{busy?'Compiling…':result==='ok'?'Compiled successfully':result==='error'?'Compilation failed':'Compile to load the current sketch.'}</p>{log&&<pre role={result==='error'?'alert':undefined} className={`cpp-console ${result==='error'?'arduino-error':''}`}>{log}</pre>}
 </article>
}
