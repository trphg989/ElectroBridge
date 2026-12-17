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
