import type { ACResult, Phasor } from './acWaveform'
export interface Vector { real: number; imaginary: number }
export function voltageChain(result: ACResult) {
  const entries: { label: string; color: string; phasor: Phasor }[] = [{label:'VR',color:'#fbbf24',phasor:result.resistor_voltage}]
  if(result.inductor_voltage) entries.push({label:'VL',color:'#86efac',phasor:result.inductor_voltage})
  if(result.capacitor_voltage) entries.push({label:'VC',color:'#c4b5fd',phasor:result.capacitor_voltage})
  let end: Vector = {real:0,imaginary:0}
  const segments=entries.map(e=>{const start=end; end={real:start.real+e.phasor.real,imaginary:start.imaginary+e.phasor.imaginary};return {...e,start,end}})
  const residual=Math.hypot(end.real-result.source_voltage.real,end.imaginary-result.source_voltage.imaginary)
  const scale=Math.max(result.source_voltage.magnitude,...entries.map(e=>e.phasor.magnitude))
  return {segments,end,residual,relativeResidual:scale>0?residual/scale:residual}
}
export function unitVector(p: Phasor): Vector { return p.magnitude>0?{real:p.real/p.magnitude,imaginary:p.imaginary/p.magnitude}:{real:0,imaginary:0} }
