import type { Circuit } from './circuitApi'

export interface RCPoint {
  time_seconds: number; capacitor_voltage: number; resistor_voltage: number;
  current: number; capacitor_energy: number; resistor_power: number
}
export interface RCResult {
  solver_version: string; mode: 'charging' | 'discharging' | 'steady' | 'voltage_step';
  source_voltage: number; initial_voltage: number; resistance: number; capacitance: number;
  time_constant: number; duration_seconds: number; source_id: string; resistor_id: string;
  capacitor_id: string; points: RCPoint[]; assumptions: string[]; warnings: string[]
}
export interface RCRequest { circuit: Circuit; initial_voltage: number; samples: number; duration_seconds?: number }
export type RCMode = 'charging' | 'discharging' | 'voltage_step'
export type Metric = 'voltage' | 'current' | 'power' | 'energy'
export const metrics = {
  voltage: {label: 'Capacitor voltage', unit: 'V', key: 'capacitor_voltage', scale: 1},
  current: {label: 'Signed current', unit: 'mA', key: 'current', scale: 1000},
  power: {label: 'Resistor power', unit: 'mW', key: 'resistor_power', scale: 1000},
  energy: {label: 'Stored energy', unit: 'mJ', key: 'capacitor_energy', scale: 1000},
} as const
export function metricValue(p: RCPoint, metric: Metric) {
  const m = metrics[metric]; return p[m.key] * m.scale
}
export function rcRequest(circuit: Circuit, mode: RCMode, voltage: string, resistance: string, microfarads: string, initial: string, duration: string): RCRequest {
  const num = (raw: string, min: number, max: number, label: string) => {
    const n = Number(raw)
    if (!raw.trim() || !Number.isFinite(n) || n < min || n > max) throw new Error(`${label} must be between ${min} and ${max}.`)
    return n
  }
  const v = mode === 'discharging' ? 0 : num(voltage, -1000, 1000, 'Source voltage')
  const r = num(resistance, 0.001, 1e9, 'Resistance')
  const c = num(microfarads, 0.000001, 1e6, 'Capacitance (µF)') / 1e6
  const v0 = mode === 'charging' ? 0 : num(initial, -1000, 1000, 'Initial voltage')
  const time = duration.trim() ? num(duration, Number.MIN_VALUE, 1e10, 'Duration') : undefined
  const ground = circuit.nodes.find(n => n.is_ground)?.id
  return {circuit: {...circuit, components: circuit.components.map(part => ({...part, parameters: {...part.parameters,
    ...(part.type === 'dc_source' ? {voltage: part.terminals[0] === ground ? -v : v} : part.type === 'resistor' ? {resistance: r} : part.type === 'capacitor' ? {capacitance: c} : {})}}))}, initial_voltage: v0, samples: 201, ...(time === undefined ? {} : {duration_seconds: time})}
}
export function graphBounds(values: number[]): [number, number] {
  const low = Math.min(0, ...values), high = Math.max(0, ...values)
  return low === high ? [0, 1] : [low, high]
}
export function validateRCResult(result: RCResult): RCResult {
  const numbers = [result.source_voltage, result.initial_voltage, result.resistance, result.capacitance, result.time_constant, result.duration_seconds]
  if (!numbers.every(Number.isFinite) || result.time_constant <= 0 || result.duration_seconds <= 0 || !Array.isArray(result.points) || result.points.length < 2 || result.points.length > 1001 || !Array.isArray(result.warnings) || !Array.isArray(result.assumptions) || !result.points.every((p,i) => [p.time_seconds,p.capacitor_voltage,p.resistor_voltage,p.current,p.capacitor_energy,p.resistor_power].every(Number.isFinite) && (i === 0 ? p.time_seconds === 0 : p.time_seconds > result.points[i-1].time_seconds))) throw new Error('Invalid transient simulation response.')
  return result
}
