import type { ACRequest } from './acWaveform'
export type Output = 'R' | 'L' | 'C'
export function outputs(q: ACRequest): Output[] { return ['R', ...(q.inductance !== null ? ['L' as const] : []), ...(q.capacitance !== null ? ['C' as const] : [])] }
export function response(q: ACRequest, output: Output, frequency: number) {
  if (!Number.isFinite(frequency) || frequency <= 0 || !outputs(q).includes(output)) throw new Error('Invalid frequency or output.')
  const w = 2 * Math.PI * frequency
  const xl = w * (q.inductance ?? 0), xc = q.capacitance === null ? 0 : 1 / (w * q.capacitance)
  const x = xl - xc, z = Math.hypot(q.resistance, x)
  const numerator = output === 'R' ? q.resistance : output === 'L' ? xl : xc
  const gain = numerator / z
  const phase = (output === 'R' ? 0 : output === 'L' ? 90 : -90) - Math.atan2(x, q.resistance) * 180 / Math.PI
  return {frequency, gain, db: 20 * Math.log10(gain), phase}
}
export function characteristic(q: ACRequest) {
  if (q.inductance !== null && q.capacitance !== null) return {label:'Series resonance', frequency:1/(2*Math.PI*Math.sqrt(q.inductance*q.capacitance))}
  if (q.capacitance !== null) return {label:'Cutoff frequency', frequency:1/(2*Math.PI*q.resistance*q.capacitance)}
  if (q.inductance !== null) return {label:'Cutoff frequency', frequency:q.resistance/(2*Math.PI*q.inductance)}
  return null
}
export function sweep(q: ACRequest, output: Output, lo: number, hi: number) {
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo < .01 || hi > 1e7 || hi <= lo) throw new Error('Use 0.01–10,000,000 Hz, with end above start.')
  const frequencies = Array.from({length:301},(_,i)=>lo*Math.exp(Math.log(hi/lo)*i/300))
  frequencies[0]=lo; frequencies[300]=hi
  const mark=characteristic(q)?.frequency
  for (const f of [q.frequency_hz,mark]) if (f!==undefined && f>lo && f<hi) frequencies.push(f)
  return [...new Set(frequencies)].sort((a,b)=>a-b).map(f=>response(q,output,f))
}
