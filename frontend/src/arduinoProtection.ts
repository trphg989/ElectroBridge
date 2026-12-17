import type { Design } from './workspaceProject'
import type { GpioSnapshot } from './arduinoCircuitBridge'
import type { DCResult } from './virtualLabNetlist'
import type { Finding } from './engineeringInspector'
import { arduinoUnoKind, unoConnections } from './arduinoCircuitPins'

// Educational stop policy; not a device damage or current-limiting model.
export const GPIO_WARN_MA=20, GPIO_STOP_MA=40, TOTAL_STOP_MA=200
const name=(i:number)=>i<14?`D${i}`:`A${i-14}`
const finding=(code:string,severity:Finding['severity'],title:string,evidence:string,repair:string,partId?:number):Finding=>({code,severity,title,evidence,repair,partId})
export function topologyProtection(design:Design,pins:GpioSnapshot):Finding[]{
 const uno=design.parts.find(p=>p.kind===arduinoUnoKind);if(!uno)return []
 const parent=new Map<string,string>(),key=(id:number,pin:number)=>`${id}:${pin}`
 function root(k:string):string{const p=parent.get(k);if(!p||p===k)return k;const r=root(p);parent.set(k,r);return r}
 function join(a:string,b:string){parent.set(root(a),root(b))}
 for(const w of design.wires)join(key(w.a.id,w.a.pin),key(w.b.id,w.b.pin))
 for(const p of design.parts){if(p.kind===1)join(key(uno.id,2),key(p.id,0));if(p.kind===5&&p.value.trim().toLowerCase()==='closed')join(key(p.id,0),key(p.id,1))}
 const g=root(key(uno.id,2)),v=root(key(uno.id,0)),outputs=unoConnections(uno,design.wires).filter(p=>p.connected&&p.gpio!==null&&pins[p.gpio].state<2).map(p=>({pin:p.gpio!,net:root(key(uno.id,p.terminal)),high:pins[p.gpio!].level}))
 const f:Finding[]=[]
 if(g===v)f.push(finding('mcu-rail-short','error','USB rail short', '5V and GND share a conducting path.','Remove the short.',uno.id))
 for(const o of outputs){if(o.net===(o.high?g:v))f.push(finding('mcu-output-short','error','GPIO output short',`${name(o.pin)} ${o.high?'HIGH to GND':'LOW to 5V'}.`,'Remove the direct short; use a suitable load.',uno.id))}
 for(let i=0;i<outputs.length;i++)for(let j=i+1;j<outputs.length;j++){const a=outputs[i],b=outputs[j];if(a.net===b.net&&a.high!==b.high)f.push(finding('mcu-output-conflict','error','GPIO output conflict',`${name(a.pin)} and ${name(b.pin)} drive opposite levels on the same net.`,'Separate the outputs or configure one as input.',uno.id))}
 const rails=new Set([g,v,...outputs.map(o=>o.net)])
 for(const p of design.parts.filter(p=>p.kind===7)){const a=root(key(p.id,0)),b=root(key(p.id,1));if(a!==b&&rails.has(a)&&rails.has(b))f.push(finding('mcu-led-direct','warning','LED without series current limiter',`D${p.id} directly joins two driven nets.`,'Add a series resistor sized for the LED and output.',p.id))}
 return f
}
export function currentProtection(result:DCResult,driverIds:Record<number,string>,gpioNodes:Record<number,string>,partId?:number):Finding[]{
 const f:Finding[]=[];let source=0,sink=0
 for(const [raw,id] of Object.entries(driverIds)){const i=Number(raw),r=result.component_results.find(c=>c.component_id===id);if(r?.current==null||!Number.isFinite(r.current))continue;const m=r.current*1000,a=Math.abs(m);if(m<0)source+=a;else sink+=a
 if(a>GPIO_WARN_MA)f.push(finding('mcu-current',a>=GPIO_STOP_MA?'error':'warning',a>=GPIO_STOP_MA?'Critical GPIO overcurrent':'GPIO overcurrent',`${name(i)}: ${a.toFixed(3)} mA in a sampled phase (warning > ${GPIO_WARN_MA} mA; stop ≥ ${GPIO_STOP_MA} mA).`, 'Increase series resistance or use an external driver.',partId))}
 if(Math.max(source,sink)>=TOTAL_STOP_MA)f.push(finding('mcu-total-current','error','Aggregate GPIO current limit',`Source ${source.toFixed(3)} mA; sink ${sink.toFixed(3)} mA in one phase.`, 'Reduce simultaneous GPIO loads; use external drivers.',partId))
 for(const [raw,node] of Object.entries(gpioNodes)){const i=Number(raw),voltage=result.node_voltages[node];if(Number.isFinite(voltage)&&(voltage< -1e-6||voltage>5+1e-6))f.push(finding('mcu-pin-voltage','error','GPIO outside modeled supply rails',`${name(i)}: ${voltage.toFixed(3)} V.`, 'Keep pin voltage within the modeled 0–5 V rails.',partId))}
 return f
}
export function uniqueProtection(findings:Finding[]):Finding[]{return findings.filter((f,i)=>findings.findIndex(g=>g.code===f.code&&g.evidence===f.evidence&&g.partId===f.partId)===i)}
export class ProtectionStop extends Error {
 readonly findings: Finding[]
 constructor(findings:Finding[]){super('Electrical protection stopped simulation: '+findings.filter(f=>f.severity==='error').map(f=>`${f.title}: ${f.evidence} ${f.repair}`).join(' | '));this.name='ProtectionStop';this.findings=uniqueProtection(findings)}
}
export function stopOnProtection(findings:Finding[]){if(findings.some(f=>f.severity==='error'))throw new ProtectionStop(findings)}
