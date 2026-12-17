import { library } from './virtualLabLibrary'
import { PWM_PINS } from './arduinoSignals'
import type { LabPart } from './virtualLabNetlist'
import type { Wire } from './junctionGeometry'

export const arduinoUnoKind = 41
export type UnoPin = { name: string; terminal: number; gpio: number | null; adc: number | null; pwm: boolean; serial: 'RX' | 'TX' | null; role: 'gpio' | 'power' | 'control' }

// Terminal order is persisted in workspace JSON. Never reorder these pins.
const header = ['5V','3.3V','GND','VIN','RESET','AREF',...Array.from({length:6},(_,i)=>`A${i}`),...Array.from({length:14},(_,i)=>`D${i}`)]
export function unoPins(): UnoPin[] {
  const definition = library[arduinoUnoKind]
  if (definition?.name !== 'Arduino Uno R3' || definition.pins.map(p=>p.name).join(',') !== header.join(',')) throw Error('Arduino Uno header layout changed')
  return header.map((name,terminal)=>{
    const adc = /^A[0-5]$/.test(name) ? Number(name.slice(1)) : null
    const gpio = /^D\d+$/.test(name) ? Number(name.slice(1)) : adc===null ? null : 14+adc
    return {name,terminal,gpio,adc,pwm:gpio!==null && PWM_PINS.some(pin=>pin===gpio),serial:name==='D0'?'RX':name==='D1'?'TX':null,role:gpio!==null?'gpio':['5V','3.3V','GND','VIN'].includes(name)?'power':'control'}
  })
}

// Topology only: connected means an incident wire, not a valid electrical path.
export function unoConnections(part: LabPart, wires: Wire[]) {
  if (part.kind!==arduinoUnoKind || !Number.isInteger(part.id) || part.id<=0) throw Error('Expected Arduino Uno component')
  const pins=unoPins()
  const connected=new Set<number>()
  for(const wire of wires) for(const endpoint of [wire.a,wire.b]) {
    if(endpoint.id!==part.id) continue
    if(!Number.isInteger(endpoint.pin)||!pins[endpoint.pin]) throw Error('Invalid Arduino terminal')
    connected.add(endpoint.pin)
  }
  return pins.map(pin=>({...pin,connected:connected.has(pin.terminal)}))
}

// The MCU workspace requires an explicit circuit reference connected by wires.
// Do not traverse components or infer connections from geometric crossings.
export function unoGroundError(part: LabPart, parts: LabPart[], wires: Wire[]): string | null {
  const grounds = parts.filter(p => p.kind === 1)
  if (!grounds.length) return 'Missing Ground symbol: connect Uno GND to a circuit Ground reference.'
  const start = `${part.id}:2`
  const adjacent = new Map<string, string[]>()
  for (const w of wires) {
    const a = `${w.a.id}:${w.a.pin}`, b = `${w.b.id}:${w.b.pin}`
    adjacent.set(a, [...(adjacent.get(a) ?? []), b])
    adjacent.set(b, [...(adjacent.get(b) ?? []), a])
  }
  const seen = new Set<string>([start]), queue = [start]
  for (let i = 0; i < queue.length; i++) {
    for (const next of adjacent.get(queue[i]) ?? []) {
      if (!seen.has(next)) { seen.add(next); queue.push(next) }
    }
  }
  return grounds.some(g => seen.has(`${g.id}:0`)) ? null : 'Uno GND is not electrically connected to a Ground symbol.'
}
