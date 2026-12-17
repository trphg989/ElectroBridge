import type { DCResult } from './virtualLabNetlist'
import { PWM_PINS } from './arduinoSignals'
import type { GpioSnapshot } from './arduinoCircuitBridge'
export type PwmMeasurement = {kind:'pulse'|'steady'|'pending'; duty:number|null; hz:number|null}
export type PwmRow = PwmMeasurement & {pin:number}
export function wiredPwm(pins:GpioSnapshot,nodes:Record<number,string>,measure:(pin:number)=>PwmMeasurement):PwmRow[]{
  return PWM_PINS.filter(pin=>nodes[pin]!==undefined&&pins[pin].state<2).map(pin=>({pin,...measure(pin)}))
}
// Only fast periodic waveforms qualify. Slow Blink remains instantaneous GPIO.
export function averagedPwm(rows:PwmRow[]):PwmRow|null {
  const pulses=rows.filter(r=>r.kind==='pulse'&&r.hz!==null&&r.hz>=100&&r.duty!==null&&r.duty>0&&r.duty<1)
  return pulses.length===1?pulses[0]:null
}
export function weighted(low:number|null,high:number|null,duty:number):number|null{
  if(!Number.isFinite(duty)||duty<0||duty>1)throw Error('Invalid PWM duty')
  return low===null||high===null||!Number.isFinite(low)||!Number.isFinite(high)?null:low*(1-duty)+high*duty
}
export function pwmAverage(low:DCResult,high:DCResult,duty:number){
  if(!low.success||!high.success)throw Error('PWM phase has no valid operating point')
  return low.component_results.map(a=>{const b=high.component_results.find(r=>r.component_id===a.component_id);if(!b)throw Error('PWM phase component mismatch');return {component_id:a.component_id,voltage:weighted(a.voltage,b.voltage,duty),current:weighted(a.current,b.current,duty),power:weighted(a.power,b.power,duty),peakCurrent:a.current===null||b.current===null?null:Math.max(Math.abs(a.current),Math.abs(b.current))}})
}

// Joint state occupancy from actual AVR edges; preserve correlation, not independent duty products.
export type JointPhase = {levels:Record<number,boolean>; weight:number}
export type JointTrace = PwmRow & {edges:{cycle:number;level:boolean}[]}
export function jointPwmPhases(rows:JointTrace[],end:number,window:number):JointPhase[] {
  if(rows.length<2||rows.length>3)throw Error('Joint PWM supports two or three fast wired outputs.')
  const start=end-window
  if(!Number.isFinite(start)||!Number.isFinite(end)||window<=0||new Set(rows.map(r=>r.pin)).size!==rows.length)throw Error('Invalid joint PWM window.')
  const levels:Record<number,boolean>={}, events=new Map<number,{pin:number;level:boolean}[]>()
  for(const row of rows){
    const before=row.edges.filter(e=>e.cycle<=start), initial=before[before.length-1]
    if(!initial) return [] // Never extrapolate missing trace history.
    levels[row.pin]=initial.level
    for(const e of row.edges)if(e.cycle>start&&e.cycle<=end){const list=events.get(e.cycle)??[];list.push({pin:row.pin,level:e.level});events.set(e.cycle,list)}
  }
  const phases=new Map<string,JointPhase>()
  let last=start
  function accumulate(t:number){if(t<=last)return;const key=rows.map(r=>levels[r.pin]?'1':'0').join('');const weight=(t-last)/window;const old=phases.get(key);if(old)old.weight+=weight;else phases.set(key,{levels:{...levels},weight});last=t}
  for(const t of [...events.keys()].sort((a,b)=>a-b)){accumulate(t);for(const e of events.get(t)!)levels[e.pin]=e.level}
  accumulate(end)
  return [...phases.values()]
}
export function jointWeighted(values:(number|null)[],weights:number[]):number|null{
  if(values.length!==weights.length||!weights.length||weights.some(w=>!Number.isFinite(w)||w<0)||Math.abs(weights.reduce((a,b)=>a+b,0)-1)>1e-8)throw Error('Invalid joint phase weights')
  return values.some(v=>v===null||!Number.isFinite(v))?null:values.reduce<number>((sum,v,i)=>sum+v!*weights[i],0)
}
export function jointPwmAverage(results:DCResult[],weights:number[]):ReturnType<typeof pwmAverage>{
  if(!results.length||results.some(r=>!r.success))throw Error('Joint PWM phase has no valid operating point')
  return results[0].component_results.map(a=>{const rows=results.map(r=>r.component_results.find(c=>c.component_id===a.component_id));if(rows.some(r=>!r))throw Error('Joint PWM component mismatch');const values=rows.map(r=>r!.current);return {component_id:a.component_id,voltage:jointWeighted(rows.map(r=>r!.voltage),weights),current:jointWeighted(values,weights),power:jointWeighted(rows.map(r=>r!.power),weights),peakCurrent:values.some(v=>v===null||!Number.isFinite(v))?null:Math.max(...values.map(v=>Math.abs(v!)))}})
}
