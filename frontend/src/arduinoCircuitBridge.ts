import { capacitorKind, capacitorCompanion, type CapacitorMapping } from './arduinoRc'
import { potentiometerKind, parsePotentiometer } from './arduinoPotentiometer'
import { wireCurrents, wireVoltages } from './virtualLabFlow'
import { arduinoUnoKind, unoConnections, unoGroundError } from './arduinoCircuitPins'
import { buildNetlist, type LabPart, type DCResult } from './virtualLabNetlist'
import type { Endpoint, Wire } from './junctionGeometry'
import type { Drive } from './arduinoSignals'

// PinState values used by the existing GpioMonitor: 0/1 output, 2 input, 3 pull-up.
export type GpioSnapshot = { state: number; level: boolean }[]
export const OUTPUT_OHMS = 25
export const PULLUP_OHMS = 30000
const key = (e: Endpoint) => `${e.id}:${e.pin}`
export function buildGpioCircuit(parts: LabPart[], wires: Wire[], junctions: {id:number}[], pins: GpioSnapshot, rc?:{dt:number; voltages:Record<number,number>}) {
  const boards = parts.filter(p => p.kind === arduinoUnoKind)
  if (boards.length !== 1) throw Error('GPIO bridge requires exactly one Uno.')
  if (pins.length !== 20 || pins.some(p => ![0,1,2,3].includes(p.state) || typeof p.level !== 'boolean')) throw Error('Invalid GPIO snapshot.')
  const uno = boards[0], connections = unoConnections(uno, wires)
  const groundError = unoGroundError(uno, parts, wires)
  if (groundError) throw Error(groundError)
  if (parts.some(p => ![arduinoUnoKind,1,2,5,6,7,potentiometerKind,...(rc?[capacitorKind]:[])].includes(p.kind))) throw Error('GPIO bridge supports only USB-powered resistors, switches, diodes, LEDs, potentiometers, ground and capacitors in RC mode.')
  if (connections.some(p => p.connected && p.gpio === null && !['5V','GND'].includes(p.name))) throw Error('Only 5V, GND and GPIO headers are supported.')
  const capacitors=parts.filter(p=>p.kind===capacitorKind)
  if(capacitors.length>4)throw Error('RC mode supports up to four capacitors.')
  const expanded = parts.filter(p=>p.id!==uno.id&&p.kind!==potentiometerKind&&p.kind!==capacitorKind).map(p=>({...p}))
  const joins = junctions.map(j=>({...j})), links: Wire[] = []
  let next = Math.max(0,...parts.map(p=>p.id))+1
  let nextJ = Math.min(0,...junctions.map(j=>j.id))-1
  const part = (kind:number,value:string) => {const id=next++;expanded.push({id,kind,value});return id}
  const junction = ():Endpoint => {const id=nextJ--;joins.push({id});return {id,pin:0}}
  const connect = (a:Endpoint,b:Endpoint) => links.push({a,b,points:[]})
  const gnd = {id:part(1,'0 V'),pin:0}, supply = part(0,'5 V'), vcc = {id:supply,pin:0}
  connect({id:supply,pin:1},gnd)
  // A junction on the positive rail keeps the source valid even when all pins are LOW.
  connect(vcc,junction())
  const mapped = new Map<number,Endpoint>([[0,vcc],[2,gnd]])
  const driverIds:Record<number,string> = {}
  for (const p of connections) {
    if (!p.connected || p.gpio===null) continue
    const s=pins[p.gpio], endpoint=junction();mapped.set(p.terminal,endpoint)
    if(s.state===2) continue // ideal high-impedance; floating nets are rejected by DC solver
    const r=part(2,`${s.state===3?PULLUP_OHMS:OUTPUT_OHMS} Ω`)
    connect(endpoint,{id:r,pin:0});connect({id:r,pin:1},s.state===3||s.level?vcc:gnd)
    driverIds[p.gpio]=`R${r}`
  }
  const potTerminals=new Map<string,Endpoint>(), potLabels:Record<string,string>={}
  for(const p of parts.filter(p=>p.kind===potentiometerKind)){
    const {lower,upper}=parsePotentiometer(p.value)
    for(let i=0;i<3;i++)if(!wires.some(w=>key(w.a)===`${p.id}:${i}`||key(w.b)===`${p.id}:${i}`))throw Error(`RV${p.id}: connect all three terminals.`)
    const lo=part(2,`${lower} Ω`), hi=part(2,`${upper} Ω`), wiper=junction()
    connect({id:lo,pin:1},wiper);connect({id:hi,pin:0},wiper)
    potTerminals.set(`${p.id}:0`,{id:lo,pin:0});potTerminals.set(`${p.id}:1`,wiper);potTerminals.set(`${p.id}:2`,{id:hi,pin:1})
    potLabels[`R${lo}`]=`RV${p.id}.1-W`;potLabels[`R${hi}`]=`RV${p.id}.W-2`
  }
  const capTerminals=new Map<string,Endpoint>(), capPending:{id:number;resistor:number;source:number;previous:number;capacitance:number;dt:number}[]=[]
  for(const p of capacitors){
    if(!rc)throw Error('Capacitors require RC transient mode.')
    for(let i=0;i<2;i++)if(!wires.some(w=>key(w.a)===`${p.id}:${i}`||key(w.b)===`${p.id}:${i}`))throw Error(`C${p.id}: connect both terminals.`)
    const {resistance,capacitance,previous}=capacitorCompanion(p.value,rc.voltages[p.id]??0,rc.dt)
    const resistor=part(2,`${resistance} Ω`),source=part(0,`${previous} V`)
    connect({id:resistor,pin:1},{id:source,pin:0})
    capTerminals.set(`${p.id}:0`,{id:resistor,pin:0});capTerminals.set(`${p.id}:1`,{id:source,pin:1})
    capPending.push({id:p.id,resistor,source,previous,capacitance,dt:rc.dt})
  }
  const translate=(e:Endpoint)=>{if(e.id!==uno.id)return potTerminals.get(key(e))??capTerminals.get(key(e))??e;const target=mapped.get(e.pin);if(!target)throw Error('Unsupported Uno terminal.');return target}
  for(const w of wires)connect(translate(w.a),translate(w.b))
  const {circuit,pinNodes}=buildNetlist(expanded,links,joins)
  // Resolve synthetic junctions through wires to solver nodes; no geometric crossings.
  const nodes={...pinNodes}
  for(let pass=0;pass<=links.length;pass++){
    let changed=false
    for(const w of links){const a=key(w.a),b=key(w.b);if(nodes[a]!==undefined&&nodes[b]===undefined){nodes[b]=nodes[a];changed=true}else if(nodes[b]!==undefined&&nodes[a]===undefined){nodes[a]=nodes[b];changed=true}}
    if(!changed)break
  }
  const gpioNodes:Record<number,string>={}
  for(const p of connections){if(!p.connected||p.gpio===null)continue;const n=nodes[key(mapped.get(p.terminal)!)];if(n===undefined)throw Error(`${p.name}: floating input or missing electrical component.`);gpioNodes[p.gpio]=n}
  // Original wires are appended last, in their original order and orientation.
  const originalOffset=links.length-wires.length
  const canvasValues=(result:DCResult)=>({
    currents:wireCurrents(expanded,links,result,pinNodes).slice(originalOffset),
    voltages:wireVoltages(links,pinNodes,result).slice(originalOffset),
  })
  const capMappings:CapacitorMapping[]=capPending.map(c=>({id:c.id,resistor:`R${c.resistor}`,source:`V${c.source}`,nodes:[pinNodes[`${c.resistor}:0`],pinNodes[`${c.source}:1`]],previous:c.previous,capacitance:c.capacitance,dt:c.dt}))
  return {circuit,gpioNodes,driverIds,canvasValues,potLabels,capMappings}
}

// Conservative digital thresholds. Mid-band on analog headers uses a documented LOW fallback; ordinary D pins reject it.
export function readGpioInputs(pins:GpioSnapshot, gpioNodes:Record<number,string>, result:DCResult):Record<number,Drive> {
  if(!result.success)throw Error('GPIO circuit has no valid operating point.')
  const drives:Record<number,Drive>={}
  for(const [raw,node] of Object.entries(gpioNodes)){
    const i=Number(raw),v=result.node_voltages[node]
    if(!Number.isFinite(v)||v< -1e-6||v>5+1e-6)throw Error(`GPIO ${i}: invalid voltage.`)
    if(pins[i].state<2)continue
    if(v<=1.5)drives[i]='low';else if(v>=3)drives[i]='high';else if(i>=14)drives[i]='low'; // Analog header: digital mid-band is undefined; use deterministic LOW, not a measured logic level.
    else throw Error(`GPIO ${i}: undefined digital input (${v.toFixed(3)} V).`)
  }
  return drives
}

// Sample all wired ADC channels (including analog pins configured as outputs).
// Unwired channels use the engine's zero-voltage placeholder, not a floating-pin model.
export function readAnalogVoltages(gpioNodes:Record<number,string>, result:DCResult):number[] {
  if(!result.success)throw Error('ADC circuit has no valid operating point.')
  return Array.from({length:6},(_,channel)=>{
    const node=gpioNodes[channel+14]
    if(node===undefined)return 0
    const voltage=result.node_voltages[node]
    if(!Number.isFinite(voltage)||voltage < -1e-6||voltage > 5+1e-6)throw Error(`A${channel}: invalid ADC voltage.`)
    return Math.min(5,Math.max(0,voltage))
  })
}
