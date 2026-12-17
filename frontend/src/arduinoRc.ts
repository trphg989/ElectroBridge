import type { DCResult } from './virtualLabNetlist'

// Backward Euler companion: Vn = Vprevious + I * dt/C.
// The DC solver sees a series resistor dt/C and an ideal source Vprevious.
export const RC_STEP_CYCLES=500000
export const capacitorKind=3
export function parseCapacitance(raw:string):number {
  const m=/^([+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*([pnumµμ]?)\s*[Ff]$/.exec(raw.trim())
  if(!m)throw Error('Enter capacitance in F, mF, µF, uF, nF or pF.')
  const factors:Record<string,number>={'':1,m:1e-3,u:1e-6,'µ':1e-6,'μ':1e-6,n:1e-9,p:1e-12}
  const c=Number(m[1])*factors[m[2]]
  if(!Number.isFinite(c)||c<=0)throw Error('Capacitance must be positive.')
  return c
}
export function capacitorCompanion(value:string,previous:number,dt:number){
  const capacitance=parseCapacitance(value), resistance=dt/capacitance
  if(!Number.isFinite(previous)||!Number.isFinite(dt)||dt<=0||!Number.isFinite(resistance)||resistance<.001||resistance>1e9)throw Error('RC step outside solver range; choose a compatible capacitance.')
  return {capacitance,resistance,previous}
}
export type CapacitorMapping={id:number; resistor:string; source:string; nodes:[string,string]; previous:number; capacitance:number; dt:number}
export type RcReading={id:number;voltage:number;current:number;capacitance:number}
export function readCapacitors(result:DCResult,mappings:CapacitorMapping[]):RcReading[]{
  if(!result.success)throw Error('RC step has no valid solution.')
  return mappings.map(c=>{
    const voltage=result.node_voltages[c.nodes[0]]-result.node_voltages[c.nodes[1]], current=result.component_results.find(r=>r.component_id===c.resistor)?.current
    if(!Number.isFinite(voltage)||current==null||!Number.isFinite(current))throw Error(`C${c.id}: invalid transient result.`)
    if(Math.abs(voltage-c.previous-current*c.dt/c.capacitance)>1e-6*Math.max(1,Math.abs(voltage),Math.abs(c.previous)))throw Error(`C${c.id}: inconsistent transient solution.`)
    return {id:c.id,voltage,current,capacitance:c.capacitance}
  })
}
export function capacitorDisplay(result:DCResult,mappings:CapacitorMapping[],readings:RcReading[]):DCResult {
  const synthetic=new Set(mappings.flatMap(m=>[m.resistor,m.source]))
  return {...result,component_results:[...result.component_results.filter(r=>!synthetic.has(r.component_id)),...readings.map(r=>({component_id:`C${r.id}`,voltage:r.voltage,current:r.current,power:r.voltage*r.current,operating_state:Math.abs(r.current)<1e-9?'steady':'transient'}))]}
}

export type RcPoint={time:number;voltage:number}
export type RcHistory=Record<number,RcPoint[]>
export function appendRcHistory(history:RcHistory,readings:RcReading[],time:number):RcHistory {
  return Object.fromEntries(readings.map(r=>[r.id,[...(history[r.id]??[{time:0,voltage:0}]),{time,voltage:r.voltage}].slice(-321)]))
}

// Preserve chronological phase order: capacitor state cannot be averaged by logic state.
export function rcPhaseSteps(edges:{cycle:number;level:boolean}[],start:number,end:number,initial?:boolean){
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)throw Error('Invalid RC trace interval.')
  const prior=edges.filter(e=>e.cycle<=start).at(-1)
  if(!prior&&initial===undefined)throw Error('RC PWM trace history incomplete; reset firmware.')
  let level=prior?.level??initial!,cursor=start
  const steps:{end:number;cycles:number;level:boolean}[]=[]
  for(const edge of edges){if(edge.cycle<=start||edge.cycle>end)continue
    if(edge.cycle>cursor)steps.push({end:edge.cycle,cycles:edge.cycle-cursor,level})
    cursor=edge.cycle;level=edge.level
  }
  if(end>cursor)steps.push({end,cycles:end-cursor,level})
  if(steps.length>128)throw Error('RC PWM trace exceeds step budget.')
  return steps
}
export function rcWindowStats(points:{voltage:number;dt:number}[],initial:number){
  const duration=points.reduce((sum,p)=>sum+p.dt,0)
  if(!duration||points.some(p=>p.dt<=0||!Number.isFinite(p.voltage)))throw Error('Invalid RC window.')
  let previous=initial,integral=0,min=initial,max=initial
  for(const p of points){integral+=(previous+p.voltage)*.5*p.dt;previous=p.voltage;min=Math.min(min,p.voltage);max=Math.max(max,p.voltage)}
  return {mean:integral/duration,min,max,ripple:max-min}
}
