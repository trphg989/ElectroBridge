import {library,semiconductorModels,analogModels} from './virtualLabLibrary'
import type {Design} from './workspaceProject'
import type {SpiceResult} from './spiceMeasurements'
import type {Logic} from './digitalLogic'
import type {State} from './sequentialLogic'
export type MeterReading={id:string;label:string;value:number|null}
export function finite(value:unknown):number|null{return typeof value==='number'&&Number.isFinite(value)?value:null}
export function difference(a:unknown,b:unknown):number|null{const x=finite(a),y=finite(b);return x===null||y===null?null:finite(x-y)}
export function generatorSettings(amplitude:string,frequency:string,duration:string){
 const a=Number(amplitude),f=Number(frequency),d=Number(duration)
 if(!amplitude.trim()||!frequency.trim()||!duration.trim()||!Number.isFinite(a)||a<0||a>1000||!Number.isFinite(f)||f<.01||f>1e6||!Number.isFinite(d)||d<1e-6||d>10)throw Error('Enter 0–1000 V peak, 0.01–1000000 Hz and 0.000001–10 s.')
 return {amplitude:a,frequency:f,duration:d}
}
export function logicRows(history:State['history'],ids:number[]):{tick:number;values:Logic[]}[]{return history.map(h=>({tick:h.tick,values:ids.map(id=>h.result.probes.find(p=>p.id===id)?.value??'X')}))}
export function logicCsv(history:State['history'],ids:number[]){return ['tick,'+ids.map(id=>'P'+id).join(','),...logicRows(history,ids).map(r=>[r.tick,...r.values].join(','))].join('\n')}
export function meterCsv(mode:string,label:string,value:number|null){return 'mode,selection,value,unit\n'+[mode,'"'+label.replace(/"/g,'""')+'"',value??'',mode==='voltage'?'V':'A'].join(',')}

export function spiceMeterCurrents(design:Design,result:SpiceResult):MeterReading[]{
 if(result.mode!=='op')return []
 const parts=design.parts.filter(p=>p.kind!==1)
 return (result.element_currents??[]).flatMap(entry=>{
  const p=parts[entry.element_index]
  if(!p||analogModels[p.kind])return []
  const names=semiconductorModels[p.kind]?.order??library[p.kind].pins.map(pin=>pin.name)
  return entry.currents.length===names.length?entry.currents.map((value,i)=>({id:`${p.id}:${i}`,label:`${library[p.kind].prefix}${p.id}.${names[i]} (into terminal)`,value:finite(value)})):[]
 })
}
