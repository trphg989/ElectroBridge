import { library, analogModels } from './virtualLabLibrary'
import type { Wire, Endpoint } from './junctionGeometry'
export type LabPart = {id:number;kind:number;value:string}
export type Circuit = {name:string;analysis_type:'dc';nodes:{id:string;is_ground:boolean}[];components:{id:string;type:string;terminals:string[];parameters:Record<string,number|boolean>}[]}
export const dcKinds = new Set([0,1,2,5,6,7])
const key=(e:Endpoint)=>`${e.id}:${e.pin}`
export function quantity(raw:string, unit:'V'|'Ω'):number {
 const s=raw.trim(); const m=/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*([pnumkKMGTµμ]?)\s*(V|Ω|ohms?)?$/i.exec(s)
 if(!m || (m[3] && (unit==='V'?m[3].toLowerCase()!=='v':!(/^(Ω|ohms?)$/i.test(m[3])))))throw Error(`Invalid ${unit} value: ${raw}`)
 const factors:Record<string,number>={'':1,p:1e-12,n:1e-9,u:1e-6,'µ':1e-6,'μ':1e-6,m:1e-3,k:1e3,K:1e3,M:1e6,G:1e9,T:1e12}
 const n=Number(m[1])*factors[m[2]];if(!Number.isFinite(n))throw Error(`Invalid ${unit} value: ${raw}`);return n
}
export function buildNetlist(parts:LabPart[],wires:Wire[],junctions:{id:number}[]):{circuit:Circuit;pinNodes:Record<string,string>} {
 if(!parts.length)throw Error('Add components first.')
 if(parts.length>50||wires.length>150||junctions.length>100)throw Error('Workspace limit exceeded.')
 const parent=new Map<string,string>(), used=new Set<string>(); const add=(e:Endpoint)=>{const k=key(e);if(parent.has(k))throw Error('Duplicate terminal ID.');parent.set(k,k)}
 function root(k:string):string{const p=parent.get(k);if(p===undefined)throw Error(`Invalid wire endpoint ${k}.`);if(p===k)return k;const r=root(p);parent.set(k,r);return r}
 function join(a:string,b:string){parent.set(root(a),root(b))}
 for(const p of parts){if(!library[p.kind]||p.id<=0||!Number.isInteger(p.id))throw Error('Invalid component.');library[p.kind].pins.forEach((_,pin)=>add({id:p.id,pin}))}
 for(const j of junctions){if(j.id>=0||!Number.isInteger(j.id))throw Error('Invalid junction.');add({id:j.id,pin:0})}
 for(const w of wires){const a=key(w.a),b=key(w.b);join(a,b);used.add(a);used.add(b)}
 const ground=parts.filter(p=>p.kind===1);if(!ground.length)throw Error('Add a ground reference.')
 for(const p of parts){const d=library[p.kind];if(!dcKinds.has(p.kind))throw Error(`${d.prefix}${p.id}: ${d.name} is schematic only in DC mode.`);for(let i=0;i<d.pins.length;i++)if(!used.has(key({id:p.id,pin:i})))throw Error(`${d.prefix}${p.id}.${d.pins[i].name} is unwired.`)}
 // Explicit GND symbols are the same reference net, even without a drawn wire.
 const g=key({id:ground[0].id,pin:0});for(const p of ground)join(g,key({id:p.id,pin:0}))
 const names=new Map<string,string>([[root(g),'0']]);const pinNodes:Record<string,string>={};
 const components:Circuit['components']=parts.map(p=>{const d=library[p.kind],id=`${d.prefix}${p.id}`;const terminals=d.pins.map((_,pin)=>{const k=key({id:p.id,pin}),r=root(k);if(!names.has(r))names.set(r,`N${names.size}`);const n=names.get(r)!;pinNodes[k]=n;return n});if(new Set(terminals).size!==terminals.length)throw Error(`${id}: both terminals are on the same net (shorted component).`)
 let type:string;let parameters:Record<string,number|boolean>={};
 switch(p.kind){case 0:type='dc_source';parameters={voltage:quantity(p.value,'V')};break;case 1:type='ground';break;case 2:type='resistor';parameters={resistance:quantity(p.value,'Ω')};if(Number(parameters.resistance)<=0)throw Error(`${id}: resistance must be positive.`);break;case 5:type='switch';if(!/^(open|closed)$/i.test(p.value.trim()))throw Error(`${id}: enter Open or Closed.`);parameters={switch_closed:p.value.trim().toLowerCase()==='closed'};break;case 6:case 7:type=p.kind===6?'diode':'led';parameters={forward_voltage:p.value==='Generic'?0.7:p.value==='Generic red'?2:quantity(p.value,'V')};if(Number(parameters.forward_voltage)<0)throw Error(`${id}: forward voltage must be nonnegative.`);break;default:throw Error('Unsupported model.')}
 return {id,type,terminals,parameters}})
 if(names.size<2||names.size>100)throw Error('DC solver requires 2–100 electrical nodes.')
 if(!parts.some(p=>p.kind===0))throw Error('Add a DC voltage source.')
 return {circuit:{name:'Virtual Lab schematic',analysis_type:'dc',nodes:[...names.values()].map(id=>({id,is_ground:id==='0'})),components},pinNodes}
}
export type DCResult={success:boolean;supported:boolean;node_voltages:Record<string,number>;component_results:{component_id:string;voltage:number|null;current:number|null;power:number|null;operating_state:string|null}[];issues:{code:string;severity:string;message:string;component_id?:string|null}[];assumptions:string[];solver_name:string}
export async function simulateDC(circuit:Circuit,signal?:AbortSignal):Promise<DCResult>{const r=await fetch('/api/circuit/simulate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(circuit),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000)});if(!r.ok)throw Error(`DC API failed (HTTP ${r.status}). Check backend and component values.`);return await r.json() as DCResult}

export function electricalNodes(parts:LabPart[],wires:Wire[],junctions:{id:number}[]) {
 if(!parts.length)throw Error('Add components first.')
 if(parts.length>50||wires.length>150||junctions.length>100)throw Error('Workspace limit exceeded.')
 const parent=new Map<string,string>(), used=new Set<string>(); const add=(e:Endpoint)=>{const k=key(e);if(parent.has(k))throw Error('Duplicate terminal ID.');parent.set(k,k)}
 function root(k:string):string{const p=parent.get(k);if(p===undefined)throw Error(`Invalid wire endpoint ${k}.`);if(p===k)return k;const r=root(p);parent.set(k,r);return r}
 function join(a:string,b:string){parent.set(root(a),root(b))}
 for(const p of parts){if(!library[p.kind]||p.id<=0||!Number.isInteger(p.id))throw Error('Invalid component.');library[p.kind].pins.forEach((_,pin)=>add({id:p.id,pin}))}
 for(const j of junctions){if(j.id>=0||!Number.isInteger(j.id))throw Error('Invalid junction.');add({id:j.id,pin:0})}
 for(const w of wires){const a=key(w.a),b=key(w.b);join(a,b);used.add(a);used.add(b)}
 const ground=parts.filter(p=>p.kind===1);if(!ground.length)throw Error('Add a ground reference.')
 for(const p of parts){const d=library[p.kind];for(let i=0;i<d.pins.length;i++)if(analogModels[p.kind]?.optional?.includes(d.pins[i].name)){if(used.has(key({id:p.id,pin:i})))throw Error(`${d.prefix}${p.id}.${d.pins[i].name}: leave unconnected; offset trim is not modeled.`);continue}else if(!used.has(key({id:p.id,pin:i})))throw Error(`${d.prefix}${p.id}.${d.pins[i].name} is unwired.`)}
 // Explicit GND symbols are the same reference net, even without a drawn wire.
 const g=key({id:ground[0].id,pin:0});for(const p of ground)join(g,key({id:p.id,pin:0}))
 const names=new Map<string,string>([[root(g),'0']]);const pinNodes:Record<string,string>={};
 for(const p of parts)library[p.kind].pins.forEach((_,pin)=>{if(analogModels[p.kind]?.optional?.includes(library[p.kind].pins[pin].name))return;const k=key({id:p.id,pin}),r=root(k);if(!names.has(r))names.set(r,`N${names.size}`);pinNodes[k]=names.get(r)!});return {pinNodes,nodes:[...names.values()]}
}
