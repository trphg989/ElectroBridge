export const BLINK = `void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(1000);
  digitalWrite(LED_BUILTIN, LOW);
  delay(1000);
}
`
export const sketchStorageKey='electrobridge.v2.shared-sketch.v1'
export function validateSketch(value:unknown):string {
 if(typeof value!=='string'||value.length>32000)throw Error('Invalid or oversized Arduino sketch.')
 return value
}
function initial(){try{const saved=globalThis.localStorage?.getItem(sketchStorageKey);return saved===null||saved===undefined?BLINK:validateSketch(saved)}catch{return BLINK}}
let source=initial()
const listeners=new Set<()=>void>()
export const getSketch=()=>source
export function subscribeSketch(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener)}}
export function setSketch(value:string){const next=validateSketch(value);if(next===source)return;source=next;try{globalThis.localStorage?.setItem(sketchStorageKey,next)}catch{/* Export project to retain a copy if storage is blocked. */}listeners.forEach(fn=>fn())}
