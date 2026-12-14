import type { Circuit, Simulation } from './circuitApi'
export type SweepTarget = { sourceId: string; branchId: string }
export type SweepPoint = { voltage: number; current: number | null; warning: boolean; reason?: string }
export function graphIntent(question: string, circuit: Circuit): SweepTarget | null {
  if (circuit.analysis_type !== 'dc' || !/\b(graph|plot|chart|draw)\b/i.test(question) || !/\b(currents?|amperage)\b/i.test(question) || !/\b(source|supply|voltage)\b/i.test(question)) return null
  // Do not silently substitute a source-voltage sweep for another requested axis.
  if (/\b(resistance|capacitance|frequency|time|temperature|power)\b/i.test(question)) return null
  const words: string[] = question.toLowerCase().match(/[a-z0-9_]+/g) ?? []
  const sources = circuit.components.filter(c => c.type === 'dc_source')
  const branches = circuit.components.filter(c => c.type !== 'ground')
  const mentioned = branches.filter(c => words.includes(c.id.toLowerCase()))
  const namedSources = sources.filter(c => words.includes(c.id.toLowerCase()))
  const source = namedSources.length === 1 ? namedSources[0] : namedSources.length === 0 && sources.length === 1 ? sources[0] : undefined
  const loads = mentioned.filter(c => c.id !== source?.id)
  if (!source || loads.length !== 1) return null
  return {sourceId: source.id, branchId: loads[0].id}
}
export async function sweepVoltage(circuit: Circuit, target: SweepTarget, maximum: number, simulate: (c:Circuit, signal?:AbortSignal)=>Promise<Simulation>, signal?:AbortSignal, onProgress?:(done:number,total:number)=>void): Promise<SweepPoint[]> {
  if(circuit.analysis_type !== 'dc' || !circuit.components.some(c=>c.id===target.sourceId && c.type==='dc_source') || !circuit.components.some(c=>c.id===target.branchId && c.type!=='ground')) throw new Error('Select a DC source and a valid branch.')
  if(!Number.isFinite(maximum)||maximum<0.1||maximum>1000) throw new Error('Maximum voltage must be between 0.1 and 1000 V.')
  const values=Array.from({length:25},(_,i)=>maximum*i/24)
  const points:SweepPoint[]=[]
  for(const voltage of values){
    if(signal?.aborted) throw new Error('Sweep canceled.')
    const copy={...circuit,components:circuit.components.map(c=>c.id===target.sourceId?{...c,parameters:{...c.parameters,voltage}}:{...c,parameters:{...c.parameters}})}
    const result=await simulate(copy,signal)
    if(signal?.aborted) throw new Error('Sweep canceled.')
    const branch=result.component_results.find(c=>c.component_id===target.branchId)
    const current=result.success && typeof branch?.current==='number' && Number.isFinite(branch.current*1000)?branch.current*1000:null
    points.push({voltage,current,warning:result.issues.some(i=>['high','warning','error','critical'].includes(i.severity.toLowerCase())),...(current===null?{reason:result.issues.map(i=>i.message).join('; ')||'No valid branch result.'}:{})})
    onProgress?.(points.length,values.length)
  }
  return points
}
