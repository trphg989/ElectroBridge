import { useEffect, useRef, useState } from 'react'
import { ArduinoEngine, CLOCK_HZ } from './arduinoEngine'
import ArduinoSketchEditor from './ArduinoSketchEditor'
import { BLINK_HEX } from './arduinoHex'
import { buildGpioCircuit, readGpioInputs } from './arduinoCircuitBridge'
import { simulateDC, type DCResult } from './virtualLabNetlist'
import './ArduinoCircuitPanel.css'
import { arduinoUnoKind, unoGroundError } from './arduinoCircuitPins'
import { library } from './virtualLabLibrary'
import type { Design } from './workspaceProject'

type Status = 'ready' | 'running' | 'step' | 'paused' | 'error'
export type Sample = { signature:string; cycles:number; result:DCResult; gpioNodes:Record<number,string>; pins:ReturnType<ArduinoEngine['snapshot']>['pins']; driverIds:Record<number,string>; currents:(number|null)[]; voltages:(number|null)[]; running:boolean }

export default function ArduinoCircuitPanel({design,active,onSample,onError}:{design:Design;active:boolean;onSample:(sample:Sample|null)=>void;onError?:(error:string|null)=>void}) {
  const engine = useRef<ArduinoEngine|null>(null)
  const [status,setStatus] = useState<Status>('ready')
  const [compiling,setCompiling] = useState(false)
  const [firmware,setFirmware] = useState(BLINK_HEX)
  const [sample,setSample] = useState<Sample|null>(null)
  const [error,setError] = useState('')
  useEffect(()=>{onError?.(active&&error?error:null);return()=>onError?.(null)},[active,error,onError])
  const signature=JSON.stringify({parts:design.parts.map(({id,kind,value})=>({id,kind,value})),wires:design.wires.map(({a,b})=>({a,b,points:[]})),junctions:design.junctions.map(({id})=>({id}))})
  const uno=design.parts.find(p=>p.kind===arduinoUnoKind)
  const groundError=uno?unoGroundError(uno,design.parts,design.wires):'Missing Uno GND reference.'
  useEffect(()=>{if(groundError){setSample(null);setError('');if(status==='running'||status==='step')setStatus('paused')}},[groundError,status])
  useEffect(()=>{onSample(active&&!groundError&&sample?.signature===signature?{...sample,running:status==='running'}:null)},[active,groundError,sample,signature,status,onSample])
  useEffect(()=>()=>onSample(null),[onSample])
  function load(hex:string,run=false) {
    const next=new ArduinoEngine(hex)
    engine.current=next;setFirmware(hex);setSample(null);setError('');setStatus(run&&!groundError?'running':'ready')
  }
  function start(mode:'running'|'step') {
    if(groundError)return
    try{if(!engine.current)engine.current=new ArduinoEngine(firmware);setError('');setStatus(mode)}catch(e){setError(String(e));setStatus('error')}
  }
  useEffect(()=>{
    if(!active||groundError||compiling||(status!=='running'&&status!=='step'))return
    const controller=new AbortController()
    let timer:number|undefined
    async function tick(){
      try{
        const runner=engine.current
        if(!runner)throw Error('Load firmware first.')
        const circuitDesign=JSON.parse(signature) as Design
        // Fixed simulated-time slices. No concurrent solves; feedback is applied before the next slice.
        runner.runCycles(500000)
        const snap=runner.snapshot()
        const bridge=buildGpioCircuit(circuitDesign.parts,circuitDesign.wires,circuitDesign.junctions,snap.pins)
        const result=await simulateDC(bridge.circuit,controller.signal)
        if(controller.signal.aborted||engine.current!==runner)return
        if(!result.success)throw Error(result.issues.map(i=>i.message).join('; ')||'No DC solution.')
        const drives=readGpioInputs(snap.pins,bridge.gpioNodes,result)
        for(let i=0;i<20;i++)runner.setDrive(i,drives[i]??'auto')
        setSample({signature,cycles:snap.cycles,result,gpioNodes:bridge.gpioNodes,pins:runner.snapshot().pins,driverIds:bridge.driverIds,running:status==='running',...bridge.canvasValues(result)})
        if(status==='step')setStatus('paused')
        else timer=window.setTimeout(()=>void tick(),80)
      }catch(e){if(!controller.signal.aborted){setSample(null);setError(e instanceof Error?e.message:String(e));setStatus('error')}}
    }
    void tick()
    return()=>{controller.abort();if(timer!==undefined)window.clearTimeout(timer)}
  },[active,groundError,compiling,status,signature])
  const current=!groundError&&sample?.signature===signature?sample:null
  const busy=status==='running'||status==='step'
  const physicalIds=new Set(design.parts.filter(p=>p.kind!==41&&p.kind!==1).map(p=>`${library[p.kind].prefix}${p.id}`))
  return <section className="arduino-lab arduino-circuit-panel" aria-label="Experimental Arduino GPIO circuit bridge">
    <h2>Arduino circuit bridge · experimental GPIO</h2>
    <p>Single USB-powered Uno. Fixed 5 V rail, approximate 25 Ω output and 30 kΩ pull-up. DC samples every 500,000 AVR cycles; input feedback applies to the next slice. Not real time. ADC, PWM electrical integration and protection are not implemented here. Canvas values are sampled, not continuous-time measurements.</p>
    <ArduinoSketchEditor disabled={busy||compiling||!active} onStart={()=>{setCompiling(true);setStatus('paused')}} onFinish={()=>setCompiling(false)} onCompiled={(hex,run)=>load(hex,run)}/>
    <div className="arduino-controls"><button disabled={busy||compiling||!active} onClick={()=>load(BLINK_HEX)}>Native Blink</button><button disabled={busy||compiling||!active||!!groundError||status==='error'} onClick={()=>start('running')}>Run GPIO bridge</button><button disabled={busy||compiling||!active||!!groundError||status==='error'} onClick={()=>start('step')}>Step 31.25 ms</button><button disabled={!busy} onClick={()=>setStatus('paused')}>Pause</button><button disabled={compiling} onClick={()=>load(firmware)}>Reset firmware</button></div>
    <p role="status">{groundError?'Simulation blocked':!active&&busy?'Suspended':status}{current?` · ${(current.cycles/CLOCK_HZ).toFixed(3)} simulated s`:''}</p>
    {groundError&&<p role="alert">{groundError}</p>}
    {error&&!groundError&&<p role="alert">{error}</p>}
    {current&&<><h3>Sampled GPIO voltages</h3><div className="vl-results-scroll"><table><thead><tr><th>Pin</th><th>Mode</th><th>Logic</th><th className="mcu-number">V (V)</th><th className="mcu-number">Driver I (mA)</th></tr></thead><tbody>{Object.entries(current.gpioNodes).map(([raw,node])=>{const i=Number(raw),p=current.pins[i],r=current.result.component_results.find(c=>c.component_id===current.driverIds[i]);return <tr key={i}><td>{p.name}</td><td>{['OUT LOW','OUT HIGH','IN','PULLUP'][p.state]}</td><td className={p.level?'mcu-high':'mcu-low'}>{p.level?'HIGH':'LOW'}</td><td className="mcu-number">{current.result.node_voltages[node].toFixed(3)}</td><td className="mcu-number">{r?.current==null?'—':(Math.abs(r.current)*1000).toFixed(3)}</td></tr>})}</tbody></table></div><h3>Circuit operating point</h3><div className="vl-results-scroll"><table><thead><tr><th>Component</th><th className="mcu-number">V (V)</th><th className="mcu-number">I (mA)</th><th>State</th></tr></thead><tbody>{current.result.component_results.filter(r=>physicalIds.has(r.component_id)).map(r=><tr key={r.component_id}><td>{r.component_id}</td><td className="mcu-number">{r.voltage?.toFixed(3)??'—'}</td><td className="mcu-number">{r.current==null?'—':(r.current*1000).toFixed(3)}</td><td>{r.operating_state??'—'}</td></tr>)}</tbody></table></div>{Object.values(current.driverIds).some(id=>Math.abs(current.result.component_results.find(r=>r.component_id===id)?.current??0)>.02)&&<p role="alert">Educational driver current exceeds 20 mA. Stop and check the circuit; no protection model.</p>}</>}
    <p>Use Inspector to change switch status. Ordinary Live DC and SPICE remain separate; do not use their results to infer firmware behavior.</p>
  </section>
}
