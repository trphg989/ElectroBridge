import type { Component, Simulation } from './circuitApi'

type Reading = Simulation['component_results'][number]
type Issue = Simulation['issues'][number]
export type ComponentState = {label:string; tone:'neutral'|'active'|'source'|'danger'; detail:string; warnings:Issue[]}
const finite = (v:unknown):v is number => typeof v==='number' && Number.isFinite(v)
export function componentState(c:Component, reading:Reading|undefined, issues:Issue[]):ComponentState {
  const warnings=issues.filter(i=>i.component_id===c.id && ['high','critical','error'].includes(i.severity.toLowerCase()))
  const make=(label:string,tone:ComponentState['tone'],detail:string):ComponentState=>({label,tone:warnings.length?'danger':tone,detail,warnings})
  if (!reading) return make('Not solved','neutral','No successful solver measurement is available.')
  const state=reading.operating_state?.toLowerCase()
  if (state==='off') return make('Off','neutral','The ideal diode model is not conducting.')
  if (state==='conducting') return make('Conducting','active','The solver reports a conducting diode. This is not a brightness or damage prediction.')
  if (state==='open') return make('Open switch','neutral','The solver reports an open switch.')
  if (state==='closed') return make('Closed switch','active','The solver reports a closed switch; current depends on the circuit.')
  if (finite(reading.power) && reading.power<0) return make('Supplying energy','source','Negative signed power indicates energy supplied to the circuit.')
  if (finite(reading.power) && reading.power>0) return make('Absorbing energy','active','Positive signed power indicates energy absorbed by this component.')
  if (finite(reading.current) && reading.current===0) return make('No current','neutral','The solved branch current is zero. This alone does not establish a fault.')
  if (finite(reading.current)) return make('Current flowing','active','Nonzero signed branch current; no physical damage is inferred.')
  return make(state?state.replace(/_/g,' '):'Unavailable','neutral','No additional operating state is established by the solver.')
}
