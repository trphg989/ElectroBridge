import type { DCResult, LabPart } from './virtualLabNetlist'
import type { Wire } from './junctionGeometry'
import { library } from './virtualLabLibrary'
const key = (e:{id:number;pin:number}) => `${e.id}:${e.pin}`
// A bridge in the ideal-wire graph has a uniquely determined current by KCL.
// Cyclic paths have indeterminate current sharing. Multiple ground symbols
// may hide return paths, so omit current on their entire reference net.
export function wireCurrents(parts:LabPart[], wires:Wire[], result:DCResult, pinNodes:Record<string,string>): (number|null)[] {
 const unknown=wires.map(()=>null)
 if(!result.success)return unknown
 const pinCurrents:Record<string,number>={}
 const results=new Map(result.component_results.map(r=>[r.component_id,r]))
 for(const p of parts){
  if(p.kind===1)continue
  const r=results.get(`${library[p.kind].prefix}${p.id}`)
  if(!r||r.current===null||!Number.isFinite(r.current)||library[p.kind].pins.length!==2)return unknown
  pinCurrents[`${p.id}:0`]=r.current;pinCurrents[`${p.id}:1`]=-r.current
 }
 return wireCurrentsFromPins(parts,wires,pinCurrents,pinNodes)
}
// Positive terminal current enters a component; wire injection has opposite sign.
export function wireCurrentsFromPins(parts:LabPart[],wires:Wire[],pinCurrents:Record<string,number>,pinNodes:Record<string,string>):(number|null)[]{
 const unknown=wires.map(()=>null);const injection=new Map<string,number>();
 for(const p of parts){if(p.kind===1)continue;for(let i=0;i<library[p.kind].pins.length;i++){const k=`${p.id}:${i}`,v=pinCurrents[k];if(!Number.isFinite(v))return unknown;injection.set(k,-v)}}
 const graph=new Map<string,{to:string;index:number}[]>()
 function add(a:string,b:string,index:number){const list=graph.get(a)??[];list.push({to:b,index});graph.set(a,list)}
 wires.forEach((w,i)=>{add(key(w.a),key(w.b),i);add(key(w.b),key(w.a),i)})
 function visit(start:string,skip:number){const seen=new Set<string>(),todo=[start];while(todo.length){const k=todo.pop()!;if(seen.has(k))continue;seen.add(k);for(const e of graph.get(k)??[])if(e.index!==skip)todo.push(e.to)}return seen}
 const sum=(s:Set<string>)=>[...s].reduce((v,k)=>v+(injection.get(k)??0),0)
 const multiGround=parts.filter(p=>p.kind===1).length>1
 return wires.map((w,i)=>{const a=key(w.a),b=key(w.b);const full=visit(a,-1);if(multiGround&&[...full].some(k=>pinNodes[k]==='0'))return null;const side=visit(a,i);if(side.has(b))return null;const total=sum(full);const scale=[...full].reduce((v,k)=>v+Math.abs(injection.get(k)??0),0);if(Math.abs(total)>1e-9+scale*1e-6)return null;const current=sum(side);return Math.abs(current)<1e-10?0:current})
}
export function wireVoltages(wires:Wire[],pinNodes:Record<string,string>,result:DCResult): (number|null)[]{
 if(!result.success)return wires.map(()=>null);
 return wireVoltagesFromNodes(wires,pinNodes,result.node_voltages)
}
export function wireVoltagesFromNodes(wires:Wire[],pinNodes:Record<string,string>,nodeVoltages:Record<string,number>): (number|null)[]{
 const nodes=new Map<string,string>(Object.entries(pinNodes));let changed=true
 while(changed){changed=false;for(const w of wires){const a=key(w.a),b=key(w.b);if(nodes.has(a)&&!nodes.has(b)){nodes.set(b,nodes.get(a)!);changed=true}else if(nodes.has(b)&&!nodes.has(a)){nodes.set(a,nodes.get(b)!);changed=true}}}
 return wires.map(w=>{const n=nodes.get(key(w.a));const v=n===undefined?undefined:nodeVoltages[n];return typeof v==='number'&&Number.isFinite(v)?v:null})
}
