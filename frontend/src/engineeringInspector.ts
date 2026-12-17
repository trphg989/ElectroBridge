import { parseCapacitance, capacitorKind } from './arduinoRc'
import { parsePotentiometer, potentiometerKind } from './arduinoPotentiometer'
import {arduinoUnoKind,unoConnections,unoGroundError} from './arduinoCircuitPins'
import {library,analogModels,semiconductorModels,isDigitalKind,digitalInputKind,modelStatus} from './virtualLabLibrary'
import {dcKinds,quantity} from './virtualLabNetlist'
import type {DCResult} from './virtualLabNetlist'
import type {Design} from './workspaceProject'
import type {DigitalResult} from './digitalLogic'
import type {SpiceResult} from './spiceMeasurements'
export type Engine='dc'|'spice'|'digital'|'mcu'
export function selectEngine(engine:Engine|'auto', kinds:number[], needsSpice:boolean):Engine {return engine!=='auto'?engine:kinds.includes(arduinoUnoKind)?'mcu':kinds.some(isDigitalKind)?'digital':needsSpice?'spice':'dc'}
export type Finding={code:string;severity:'error'|'warning'|'info';title:string;evidence:string;repair:string;partId?:number}
export type Evidence={dc?:DCResult;digital?:DigitalResult;spice?:SpiceResult;error?:string;protection?:Finding[];mcu?:{result:DCResult;driverIds:Record<number,string>;protection?:Finding[]}}
export function inspect(d:Design,engine:Engine,e:Evidence={}):Finding[]{
 const f:Finding[]=[]
 const add=(code:string,severity:Finding['severity'],title:string,evidence:string,repair:string,partId?:number)=>f.push({code,severity,title,evidence,repair,...(partId===undefined?{}:{partId})})
 const label=(p:Design['parts'][number])=>`${library[p.kind].prefix}${p.id}`
 if(!d.parts.length){add('empty','info','Empty workspace','No components placed.','Place components and connect their terminals.');return f}
 const parent=new Map<string,string>(),used=new Set<string>(),key=(id:number,pin:number)=>`${id}:${pin}`
 for(const p of d.parts)library[p.kind].pins.forEach((_,i)=>parent.set(key(p.id,i),key(p.id,i)))
 for(const j of d.junctions)parent.set(key(j.id,0),key(j.id,0))
 const root=(k:string):string=>{const p=parent.get(k);if(p===undefined)throw Error('Invalid endpoint');if(p===k)return k;const r=root(p);parent.set(k,r);return r}
 const join=(a:string,b:string)=>parent.set(root(a),root(b))
 for(const w of d.wires){const a=key(w.a.id,w.a.pin),b=key(w.b.id,w.b.pin);join(a,b);used.add(a);used.add(b)}
 const grounds=d.parts.filter(p=>p.kind===1)
 for(const p of grounds.slice(1))join(key(grounds[0].id,0),key(p.id,0))
 const anyDigital=d.parts.some(p=>isDigitalKind(p.kind)),anyAnalog=d.parts.some(p=>!isDigitalKind(p.kind))
 if(anyDigital&&anyAnalog)add('mixed','error','Mixed analog and digital circuit','Both electrical and abstract logic models are present.','Separate into analog and digital designs; use Logic Input 0/1 for digital supplies.')
 if(engine!=='digital'&&engine!=='mcu'&&!grounds.length)add('ground','error','Missing ground reference','No Ground symbol is present.','Connect a Ground symbol to the intended reference node.')
 if(engine==='dc'&&!d.parts.some(p=>p.kind===0))add('source','error','Missing DC source','Live DC requires a DC source.','Add and wire a DC source or select the appropriate engine.')
 if(engine==='mcu'){
  const boards=d.parts.filter(p=>p.kind===arduinoUnoKind)
  if(boards.length!==1)add('mcu-count','error','Exactly one Uno required',`Found ${boards.length} Arduino Uno boards.`, 'Use one Arduino Uno R3.')
  for(const p of boards){
   const pins=unoConnections(p,d.wires)
   const groundError=unoGroundError(p,d.parts,d.wires)
   if(groundError)add('mcu-ground','error','Arduino GND disconnected',`${label(p)}: ${groundError}`, 'Wire Uno GND to a Ground symbol on the circuit return.',p.id)
   for(const pin of pins)if(pin.connected&&pin.gpio===null&&!['5V','GND'].includes(pin.name))add('mcu-header','error','Unsupported Arduino header',`${label(p)}.${pin.name} is connected.`, 'Use only 5V, GND and GPIO headers in this model.',p.id)
   const g=root(key(p.id,2)),v=root(key(p.id,0))
   if(g===v||grounds.some(q=>root(key(q.id,0))===v))add('mcu-rail-short','error','USB rail shorted to ground',`${label(p)}.5V shares the ground net.`, 'Remove the direct short.',p.id)
  }
 }
 for(const p of d.parts){
  const def=library[p.kind],id=label(p),net=(i:number)=>root(key(p.id,i))
  const supported=engine==='mcu'?[arduinoUnoKind,1,2,5,6,7,potentiometerKind,capacitorKind].includes(p.kind):engine==='digital'?isDigitalKind(p.kind):engine==='dc'?dcKinds.has(p.kind):[0,1,2,3,4,5,16].includes(p.kind)||!!semiconductorModels[p.kind]||!!analogModels[p.kind]
  if(!supported)add('unsupported','error','Unsupported model',`${id} ${def.name}: ${modelStatus(p.kind)}.`,`Choose a compatible engine or remove/replace ${id}.`,p.id)
  if(!(engine==='mcu'&&p.kind===arduinoUnoKind))def.pins.forEach((pin,i)=>{
   const optional=analogModels[p.kind]?.optional?.includes(pin.name)
   if(optional&&used.has(key(p.id,i)))add('optional-pin','error','Unsupported offset connection',`${id}.${pin.name} is wired.`,`Disconnect ${pin.name}; offset trim is not modeled.`,p.id)
   else if(!optional&&!used.has(key(p.id,i))&&!(isDigitalKind(p.kind)&&pin.x>0&&p.kind!==digitalInputKind))add('unwired','warning','Unwired terminal',`${id}.${pin.name} has no wire.`,`Connect ${id}.${pin.name} to the intended net.`,p.id)
  })
  if([0,2,3,4,5,6,7,16,17,18,19,20].includes(p.kind)&&net(0)===net(1))add('shorted',p.kind===0||p.kind===16?'error':'warning','Both terminals on the same net',`${id} terminals are electrically joined.`,`Remove the unintended bypass or short; verify the connection.`,p.id)
  if(p.kind===0||p.kind===2){try{const n=quantity(p.value,p.kind===0?'V':'Ω');if(p.kind===2&&n<=0)throw Error('Resistance must be positive')}catch{add('invalid-value','error','Invalid component value',`${id}: ${p.value}`,p.kind===2?'Enter a positive resistance, e.g. 1 kΩ.':'Enter a valid voltage, e.g. 5 V.',p.id)}}
  if(engine==='mcu'&&p.kind===capacitorKind){try{parseCapacitance(p.value)}catch{add('invalid-cap','error','Invalid capacitance',`${id}: ${p.value}`,'Enter a positive capacitance, e.g. 100 uF.',p.id)}}
  if(engine==='mcu'&&p.kind===potentiometerKind){try{parsePotentiometer(p.value)}catch{add('invalid-pot','error','Invalid potentiometer',`${id}: ${p.value}`,'Use a positive resistance and 0–100% position.',p.id)}}
  if(p.kind===5&&!/^(open|closed)$/i.test(p.value.trim()))add('invalid-switch','error','Invalid switch state',`${id}: ${p.value}`,'Set Open or Closed.',p.id)
  if(p.kind===digitalInputKind&&!/^[01]$/.test(p.value.trim()))add('invalid-logic','error','Invalid logic input',`${id}: ${p.value}`,'Set Logic Input to 0 or 1.',p.id)
  if(p.kind===7&&d.parts.some(q=>q.kind===0&&root(key(q.id,0))!==root(key(q.id,1))&&[net(0),net(1)].includes(root(key(q.id,0)))&&[net(0),net(1)].includes(root(key(q.id,1)))&&net(0)!==net(1)))add('led-direct','warning','LED directly across ideal DC source',`${id} shares both source terminals. No series current limiter on this connection.`,'Add a suitable series resistor using the LED datasheet and supply voltage; do not assume a universal safe current.',p.id)
 }
 if(engine==='mcu'&&e.mcu){
  for(const issue of e.mcu.result.issues)add('mcu-solver',issue.severity==='error'?'error':'warning','GPIO solver diagnostic',issue.message,'Check circuit connections and model limits.',d.parts.find(p=>label(p)===issue.component_id)?.id)
  const uno=d.parts.find(p=>p.kind===arduinoUnoKind)
  if(e.mcu.protection)f.push(...e.mcu.protection)
  else for(const [gpio,id] of Object.entries(e.mcu.driverIds)){
   const current=e.mcu.result.component_results.find(r=>r.component_id===id)?.current
   if(current!=null&&Math.abs(current)>.02)add('mcu-current','warning','GPIO driver exceeds 20 mA',`GPIO ${gpio}: ${(Math.abs(current)*1000).toFixed(3)} mA in the educational model.`, 'Stop and check the load and series resistance. No protection model.',uno?.id)
  }
 }
 if(engine==='mcu'&&e.protection)f.push(...e.protection)
 if(e.error)add('solver-error','error','Simulation did not complete',e.error,'Resolve the reported issue and rerun the selected engine.')
 if(e.digital){
  for(const p of d.parts.filter(p=>p.kind===39||p.kind===40)){
   const supply=p.kind===39?['VCC','GND']:['VDD','VSS']
   const pinValue=(name:string)=>e.digital!.pins[`${p.id}:${library[p.kind].pins.findIndex(pin=>pin.name===name)}`]
   if(pinValue(supply[0])!=='1'||pinValue(supply[1])!=='0')add('logic-supply','error','Invalid logic supply',`${label(p)}: ${supply[0]}=${pinValue(supply[0])??'unavailable'}, ${supply[1]}=${pinValue(supply[1])??'unavailable'}.`,`Drive ${supply[0]} with Logic Input 1 and ${supply[1]} with Logic Input 0.`,p.id)
  }
  for(const issue of e.digital.issues)add('digital-issue',/multiple drivers|feedback/i.test(issue)?'error':'warning','Logic engine diagnostic',issue,'Check the named input, driver or supply; remove competing drivers or unintended feedback.')
  for(const p of e.digital.probes)if(p.value==='X'||p.value==='Z')add('logic-'+p.value,'warning',p.value==='X'?'Unknown logic state':'Undriven or high-impedance probe',`P${p.id} = ${p.value}`,p.value==='X'?'Check conflicting drivers, floating inputs and IC supply states.':'Check the intended driver and output enable; Z can be intentional.',p.id)
 }
 if(e.dc){
  for(const issue of e.dc.issues)add('dc-issue',issue.severity==='error'?'error':'warning','Live DC diagnostic',issue.message,'Review component values, connections and solver assumptions.',d.parts.find(p=>label(p)===issue.component_id)?.id)
  if(e.dc.success)for(const r of e.dc.component_results){
   const p=d.parts.find(p=>label(p)===r.component_id)
   if(p?.kind===5&&p.value.trim().toLowerCase()==='open')add('open-switch','info','Open switch',`${r.component_id}: open; modeled current ${r.current===null?'unavailable':r.current+' A'}.`,'Close the switch if conduction is intended.',p.id)
   if(p?.kind===7&&r.current!==null&&Number.isFinite(r.current)&&Math.abs(r.current)<1e-6)add('led-off','info','LED current near zero',`${r.component_id}: ${r.current} A.`, 'Check polarity, source and series path if illumination is intended.',p.id)
  }
 }
 if(e.spice){
  for(const warning of e.spice.warnings??[])add('spice-warning','warning','SPICE diagnostic',warning,'Inspect the named net and verify a valid reference or bias path.')
  if(e.spice.mode==='op')for(const m of e.spice.measurements??[]){
   const p=d.parts.filter(p=>p.kind!==1)[m.element_index]
   if(p?.kind===7&&m.conducting===false)add('led-off','info','LED not conducting',`${label(p)}: model region ${m.region}.`,'Check polarity, source and series path if illumination is intended.',p.id)
  }
 }
 return f
}
export function evidenceSummary(e:Evidence):string{
 if(e.protection?.length)return 'Electrical protection stopped simulation. Fault evidence: '+e.protection.map(f=>`${f.title}: ${f.evidence}`).join('; ')
 if(e.error)return 'Simulation error: '+e.error
 if(e.mcu)return `Arduino GPIO sampled operating point: ${e.mcu.result.success?'solved':'not solved'}. Educational USB 5 V / 25 ohm / 30 kohm model; not continuous-time or safety certification. Components (V, A): ${e.mcu.result.component_results.map(r=>`${r.component_id} [${r.voltage??'unavailable'}, ${r.current??'unavailable'}]`).join('; ')}.`
 if(e.digital)return `Digital result: ${e.digital.probes.map(p=>`P${p.id}=${p.value}`).join(', ')||'no probes'}`
 if(e.dc)return e.dc.success?`Live DC operating point solved. Nodes (V): ${Object.entries(e.dc.node_voltages).map(([n,v])=>`${n}=${v}`).join(', ')}. Components (V, A, W): ${e.dc.component_results.map(r=>`${r.component_id} [${r.voltage??'unavailable'}, ${r.current??'unavailable'}, ${r.power??'unavailable'}]`).join('; ')}.`:'Live DC operating point not solved.'
 if(e.spice)return `SPICE ${e.spice.mode}: ${e.spice.points} points returned.`+(e.spice.mode==='op'?` Nodes (V): ${e.spice.series.map(s=>`${s.node}=${s.values[0]??'unavailable'}`).join(', ')}. Measured device terminal currents (A): ${(e.spice.measurements??[]).map(m=>`element index ${m.element_index} ${m.model}: ${m.terminals.map(t=>`${t.pin}=${t.current}`).join(', ')}`).join('; ')||'unavailable'}.`:' Waveform data is available in the analysis panel; samples are not included in this review.')
 return 'No current simulation result. Run the engine to obtain measurement evidence.'
}
