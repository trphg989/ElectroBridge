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
