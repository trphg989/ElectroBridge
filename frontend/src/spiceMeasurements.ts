import type {Design} from './workspaceProject'
import {library,semiconductorModels} from './virtualLabLibrary'
export type Measurement={element_index:number;model:string;terminals:{pin:string;voltage:number;current:number}[];power_w:number;region:string;conducting:boolean|null;metrics:Record<string,number>}
export type SpiceResult={mode:'op'|'tran'|'ac'|'dc';axis:number[];series:{node:string;values:number[];phase_deg:number[]|null}[];points:number;measurements?:Measurement[];element_currents?:{element_index:number;currents:number[]}[];warnings?:string[];sweep_source?:number;sweep_devices?:{element_index:number;samples:Measurement[]}[]}
export type SpiceOverlay={signature:string;pinNodes:Record<string,string>;nodeVoltages:Record<string,number>;pinCurrents:Record<string,number>;devices:Record<number,Measurement>}
export const electricalSignature=(d:Design)=>JSON.stringify([d.parts.map(({id,kind,value})=>({id,kind,value})),d.wires.map(({a,b})=>({a,b})),d.junctions.map(({id})=>id)])
export function operatingOverlay(design:Design,pinNodes:Record<string,string>,result:SpiceResult):SpiceOverlay|null {
 if(result.mode!=='op'||!result.element_currents||!result.measurements)return null
 const parts=design.parts.filter(p=>p.kind!==1);const pinCurrents:Record<string,number>={},devices:Record<number,Measurement>={};
 if(result.element_currents.length!==parts.length)return null
 const seen=new Set<number>();
 for(const entry of result.element_currents){
  const p=parts[entry.element_index];if(!p||seen.has(entry.element_index))return null;seen.add(entry.element_index);
  const pins=library[p.kind].pins, order=semiconductorModels[p.kind]?.order??pins.map(pin=>pin.name);
  if(entry.currents.length!==order.length||entry.currents.some(v=>!Number.isFinite(v)))return null;
  for(let i=0;i<order.length;i++){const pin=pins.findIndex(q=>q.name===order[i]);if(pin<0)return null;pinCurrents[`${p.id}:${pin}`]=entry.currents[i]}
 }
 for(const m of result.measurements){const p=parts[m.element_index];if(!p||semiconductorModels[p.kind]?.model!==m.model)return null;devices[p.id]=m}
 const nodeVoltages:Record<string,number>={'0':0};for(const s of result.series){if(!Number.isFinite(s.values[0]))return null;nodeVoltages[s.node]=s.values[0]}
 if(Object.values(pinNodes).some(n=>nodeVoltages[n]===undefined))return null;
 return {signature:electricalSignature(design),pinNodes,nodeVoltages,pinCurrents,devices};
}
export function danglingNets(design:Design,pinNodes:Record<string,string>){
 const groups:Record<string,string[]>={};for(const p of design.parts){if(p.kind===1)continue;const d=library[p.kind];d.pins.forEach((pin,i)=>{const n=pinNodes[`${p.id}:${i}`];if(n&&n!=='0')(groups[n]??=[]).push(`${d.prefix}${p.id}.${pin.name}`)})}
 return Object.entries(groups).filter(([,pins])=>pins.length===1).map(([n,pins])=>`${n} (${pins[0]}): possible floating or dangling net.`)
}
