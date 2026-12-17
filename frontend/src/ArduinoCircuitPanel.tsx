import { formatMcuBranchValue } from './arduinoPotentiometer'
import { useEffect, useRef, useState } from 'react'
import { ArduinoEngine, CLOCK_HZ } from './arduinoEngine'
import ArduinoSketchEditor from './ArduinoSketchEditor'
import { BLINK_HEX } from './arduinoHex'
import { buildGpioCircuit, readGpioInputs, readAnalogVoltages } from './arduinoCircuitBridge'
import { simulateDC, type DCResult } from './virtualLabNetlist'
import './ArduinoCircuitPanel.css'
import { wiredPwm, averagedPwm, pwmAverage, weighted, type PwmRow } from './arduinoCircuitPwm'
import { arduinoUnoKind, unoGroundError } from './arduinoCircuitPins'
import { library } from './virtualLabLibrary'
import type { Design } from './workspaceProject'

type Status = 'ready' | 'running' | 'step' | 'paused' | 'error'
export type Sample = { signature:string; cycles:number; result:DCResult; gpioNodes:Record<number,string>; pins:ReturnType<ArduinoEngine['snapshot']>['pins']; driverIds:Record<number,string>; analog:ReturnType<ArduinoEngine['snapshot']>['analog']; currents:(number|null)[]; voltages:(number|null)[]; running:boolean; pwm:PwmRow[]; pwmAverage:ReturnType<typeof pwmAverage>|null; pwmPin:number|null; pwmVoltage:number|null }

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
        const pwm=wiredPwm(snap.pins,bridge.gpioNodes,i=>runner.signal(i))
        const pulse=averagedPwm(pwm)
        let averages:ReturnType<typeof pwmAverage>|null=null, pwmVoltage:number|null=null
        let canvas=bridge.canvasValues(result)
        if(pulse&&pulse.duty!==null){
          const duty=pulse.duty, pin=pulse.pin, high=snap.pins[pin].level
          const opposite=snap.pins.map((p,i)=>i===pin?{...p,state:high?0:1,level:!high}:p)
          const other=buildGpioCircuit(circuitDesign.parts,circuitDesign.wires,circuitDesign.junctions,opposite)
          const otherResult=await simulateDC(other.circuit,controller.signal)
          if(controller.signal.aborted||engine.current!==runner)return
          averages=pwmAverage(high?otherResult:result,high?result:otherResult,duty)
          pwmVoltage=weighted(high?otherResult.node_voltages[other.gpioNodes[pin]]:result.node_voltages[bridge.gpioNodes[pin]],high?result.node_voltages[bridge.gpioNodes[pin]]:otherResult.node_voltages[other.gpioNodes[pin]],duty)
          const alt=other.canvasValues(otherResult)
          const avg=(a:(number|null)[],b:(number|null)[])=>a.map((v,i)=>weighted(high?b[i]:v,high?v:b[i],duty))
          canvas={currents:avg(canvas.currents,alt.currents),voltages:avg(canvas.voltages,alt.voltages)}
        }
        const drives=readGpioInputs(snap.pins,bridge.gpioNodes,result)
        const analogVoltages=readAnalogVoltages(bridge.gpioNodes,result)
        for(let i=0;i<20;i++)runner.setDrive(i,drives[i]??'auto')
        analogVoltages.forEach((voltage,channel)=>runner.setAnalogVoltage(channel,voltage))
        const label=(id:string)=>bridge.potLabels[id]??id
        const displayResult={...result,component_results:result.component_results.map(r=>({...r,component_id:label(r.component_id)}))}
        if(averages)averages=averages.map(r=>({...r,component_id:label(r.component_id)}))
        setSample({signature,cycles:snap.cycles,result:displayResult,gpioNodes:bridge.gpioNodes,pins:runner.snapshot().pins,analog:runner.snapshot().analog,driverIds:bridge.driverIds,running:status==='running',pwm,pwmAverage:averages,pwmPin:pulse?.pin??null,pwmVoltage,...canvas})
        if(status==='step')setStatus('paused')
        else timer=window.setTimeout(()=>void tick(),80)
      }catch(e){if(!controller.signal.aborted){setSample(null);setError(e instanceof Error?e.message:String(e));setStatus('error')}}
    }
    void tick()
    return()=>{controller.abort();if(timer!==undefined)window.clearTimeout(timer)}
  },[active,groundError,compiling,status,signature])
  const current=!groundError&&sample?.signature===signature?sample:null
  const busy=status==='running'||status==='step'
  const physicalIds=new Set(design.parts.filter(p=>p.kind!==41&&p.kind!==1).flatMap(p=>p.kind===14?[`RV${p.id}.1-W`,`RV${p.id}.W-2`]:[`${library[p.kind].prefix}${p.id}`]))
  return <section className="arduino-lab arduino-circuit-panel" aria-label="Experimental Arduino GPIO circuit bridge">
    <h2>Arduino circuit bridge · experimental GPIO + ADC + PWM</h2>
    <p>Single USB-powered Uno. Fixed 5 V rail, approximate 25 Ω output and 30 kΩ pull-up. DC samples every 500,000 AVR cycles; input feedback applies to the next slice. Not real time. ADC input voltages feed the next slice; completed conversions may reflect the previous sample. Unwired ADC channels use 0 V as a placeholder. Digital logic in the analog mid-band is undefined (LOW fallback). One wired fast PWM output: two static phase solves, duty-weighted canvas averages. Multiple PWM outputs, reactive loads, phase-resolved input feedback and protection are not modeled. GPIO/ADC feedback remains sampled, not continuous-time.</p>
    <ArduinoSketchEditor disabled={busy||compiling||!active} onStart={()=>{setCompiling(true);setStatus('paused')}} onFinish={()=>setCompiling(false)} onCompiled={(hex,run)=>load(hex,run)}/>
    <div className="arduino-controls"><button disabled={busy||compiling||!active} onClick={()=>load(BLINK_HEX)}>Native Blink</button><button disabled={busy||compiling||!active||!!groundError||status==='error'} onClick={()=>start('running')}>Run GPIO bridge</button><button disabled={busy||compiling||!active||!!groundError||status==='error'} onClick={()=>start('step')}>Step 31.25 ms</button><button disabled={!busy} onClick={()=>setStatus('paused')}>Pause</button><button disabled={compiling} onClick={()=>load(firmware)}>Reset firmware</button></div>
    <p role="status">{groundError?'Simulation blocked':!active&&busy?'Suspended':status}{current?` · ${(current.cycles/CLOCK_HZ).toFixed(3)} simulated s`:''}</p>
    {groundError&&<p role="alert">{groundError}</p>}
    {error&&!groundError&&<p role="alert">{error}</p>}
    {current&&<><h3>Sampled GPIO voltages</h3><div className="vl-results-scroll"><table><thead><tr><th>Pin</th><th>Mode</th><th>Logic</th><th className="mcu-number">V (V)</th><th className="mcu-number">Driver I (mA)</th></tr></thead><tbody>{Object.entries(current.gpioNodes).map(([raw,node])=>{const i=Number(raw),p=current.pins[i],r=current.result.component_results.find(c=>c.component_id===current.driverIds[i]);return <tr key={i}><td>{p.name}</td><td>{['OUT LOW','OUT HIGH','IN','PULLUP'][p.state]}</td><td className={p.level?'mcu-high':'mcu-low'}>{i>=14&&p.state>=2&&current.result.node_voltages[node]>1.5&&current.result.node_voltages[node]<3?'Undefined':p.level?'HIGH':'LOW'}</td><td className="mcu-number">{current.result.node_voltages[node].toFixed(3)}</td><td className="mcu-number">{r?.current==null?'—':(Math.abs(r.current)*1000).toFixed(3)}</td></tr>})}</tbody></table></div>{current.analog.some((_,i)=>current.gpioNodes[i+14]!==undefined)&&<><h3>ADC · completed firmware conversions</h3><div className="vl-results-scroll"><table><thead><tr><th>Channel</th><th className="mcu-number">Input (V)</th><th className="mcu-number">ADC</th><th className="mcu-number">Ref (V)</th><th className="mcu-number">Sample (s)</th></tr></thead><tbody>{current.analog.map((a,i)=>current.gpioNodes[i+14]===undefined?null:<tr key={i}><td>A{i}</td><td className="mcu-number">{a.voltage.toFixed(3)}</td><td className="mcu-number">{a.reading?.value??'—'}</td><td className="mcu-number">{a.reading?.reference.toFixed(3)??'—'}</td><td className="mcu-number">{a.reading?(a.reading.cycle/CLOCK_HZ).toFixed(3):'—'}</td></tr>)}</tbody></table></div><p>ADC shows the last completed AVR conversion, not a computed estimate of the latest DC voltage.</p></>}{current.pwm.length>0&&<><h3>PWM · measured AVR output</h3><div className="vl-results-scroll"><table><thead><tr><th>Pin</th><th>Signal</th><th className="mcu-number">Duty (%)</th><th className="mcu-number">Hz</th><th className="mcu-number">Avg V (V)</th></tr></thead><tbody>{current.pwm.map(p=><tr key={p.pin}><td>D{p.pin}</td><td>{p.kind}</td><td className="mcu-number">{p.duty===null?'—':(p.duty*100).toFixed(2)}</td><td className="mcu-number">{p.hz?.toFixed(2)??'—'}</td><td className="mcu-number">{p.pin===current.pwmPin?current.pwmVoltage?.toFixed(3)??'—':p.kind==='steady'?current.result.node_voltages[current.gpioNodes[p.pin]].toFixed(3):'—'}</td></tr>)}</tbody></table></div>{current.pwmAverage?<><h3>PWM · phase-weighted averages</h3><div className="vl-results-scroll"><table><thead><tr><th>Component</th><th className="mcu-number">Avg V (V)</th><th className="mcu-number">Avg I (mA)</th><th className="mcu-number">Peak I (mA)</th></tr></thead><tbody>{current.pwmAverage.filter(r=>physicalIds.has(r.component_id)).map(r=><tr key={r.component_id}><td>{r.component_id}</td><td className="mcu-number">{formatMcuBranchValue(r.component_id,r.voltage)}</td><td className="mcu-number">{formatMcuBranchValue(r.component_id,r.current,1000)}</td><td className="mcu-number">{r.peakCurrent===null?'—':(r.peakCurrent*1000).toFixed(3)}</td></tr>)}</tbody></table></div></>:<p>Phase averaging requires exactly one wired fast periodic output. Steady outputs use the ordinary DC result.</p>}</>}<h3>Circuit operating point · sampled phase</h3><div className="vl-results-scroll"><table><thead><tr><th>Component</th><th className="mcu-number">V (V)</th><th className="mcu-number">I (mA)</th><th>State</th></tr></thead><tbody>{current.result.component_results.filter(r=>physicalIds.has(r.component_id)).map(r=><tr key={r.component_id}><td>{r.component_id}</td><td className="mcu-number">{formatMcuBranchValue(r.component_id,r.voltage)}</td><td className="mcu-number">{formatMcuBranchValue(r.component_id,r.current,1000)}</td><td>{r.operating_state??'—'}</td></tr>)}</tbody></table></div>{Object.values(current.driverIds).some(id=>Math.max(Math.abs(current.result.component_results.find(r=>r.component_id===id)?.current??0),current.pwmAverage?.find(r=>r.component_id===id)?.peakCurrent??0)>.02)&&<p role="alert">Educational driver current exceeds 20 mA. Stop and check the circuit; no protection model.</p>}</>}
    <p>Use Inspector to change switch or potentiometer position. Potentiometer branches (RV) show voltage and current magnitudes; other component results retain their sign. Ordinary Live DC and SPICE remain separate; do not use their results to infer firmware behavior.</p>
  </section>
}
