import type { Circuit, Simulation } from './circuitApi'
export const switchTemplate = {id:'switch_series_demo',name:'Interactive Switch Circuit',description:'Ideal source, resistor and series switch.',analysis_type:'dc' as const}
export function switchCircuit(): Circuit {
  return {name:switchTemplate.name,description:switchTemplate.description,analysis_type:'dc',nodes:[{id:'N1',label:null,is_ground:false},{id:'N2',label:null,is_ground:false},{id:'GND',label:null,is_ground:true}],components:[
    {id:'V1',type:'dc_source',label:null,part_number:null,passport_id:null,terminals:['N1','GND'],parameters:{voltage:5}},
    {id:'R1',type:'resistor',label:null,part_number:null,passport_id:null,terminals:['N1','N2'],parameters:{resistance:1000,max_power:.25}},
    {id:'S1',type:'switch',label:null,part_number:null,passport_id:null,terminals:['N2','GND'],parameters:{switch_closed:true}}]}
}
export function toggleSwitch(circuit:Circuit,id:string):Circuit {
  return {...circuit,components:circuit.components.map(c=>c.id===id&&c.type==='switch'?{...c,parameters:{...c.parameters,switch_closed:!c.parameters.switch_closed}}:c)}
}
export function powerSummary(result:Simulation|null) {
  if(!result?.success)return null
  const values=result.component_results.flatMap(c=>typeof c.power==='number'&&Number.isFinite(c.power)?[c.power]:[])
  if(!values.length)return null
  const supplied=values.reduce((sum,v)=>sum+Math.max(0,-v),0), absorbed=values.reduce((sum,v)=>sum+Math.max(0,v),0)
  return {supplied,absorbed,residual:absorbed-supplied,max:Math.max(...values.map(Math.abs))}
}
export function powerDuration(relative:number,speed:number) {return (2.4-1.6*Math.sqrt(Math.max(0,Math.min(1,relative))))/speed}
