import { namedCircuit } from './copilotEvidence'
import { subscribeSketch } from './sharedSketch'
import { capacitorKind, readCapacitors, capacitorDisplay, appendRcHistory, rcPhaseSteps, rcWindowStats, RC_STEP_CYCLES, type RcReading, type RcHistory } from './arduinoRc'
import CapacitorTrace from './CapacitorTrace'
import { topologyProtection, currentProtection, uniqueProtection, stopOnProtection, ProtectionStop } from './arduinoProtection'
import type { Finding } from './engineeringInspector'
import { formatMcuBranchValue } from './arduinoPotentiometer'
import { useEffect, useRef, useState } from 'react'
import { ArduinoEngine, CLOCK_HZ } from './arduinoEngine'
import ArduinoSketchEditor from './ArduinoSketchEditor'
import { BLINK_HEX } from './arduinoHex'
import { buildGpioCircuit, readGpioInputs, readAnalogVoltages } from './arduinoCircuitBridge'
import { simulateDC, type DCResult } from './virtualLabNetlist'
import './ArduinoCircuitPanel.css'
import { wiredPwm, averagedPwm, pwmAverage, weighted, jointPwmPhases, jointWeighted, jointPwmAverage, type PwmRow } from './arduinoCircuitPwm'
import { arduinoUnoKind, unoGroundError, unoConnections } from './arduinoCircuitPins'
import { library } from './virtualLabLibrary'
import type { Design } from './workspaceProject'

type Status = 'ready' | 'running' | 'step' | 'paused' | 'error'
export type Sample = { signature:string; cycles:number; result:DCResult; gpioNodes:Record<number,string>; pins:ReturnType<ArduinoEngine['snapshot']>['pins']; driverIds:Record<number,string>; analog:ReturnType<ArduinoEngine['snapshot']>['analog']; currents:(number|null)[]; voltages:(number|null)[]; running:boolean; pwm:PwmRow[]; pwmAverage:ReturnType<typeof pwmAverage>|null; pwmVoltages:Record<number,number|null>; pwmNote:string; protection:Finding[]; rc?:{readings:RcReading[]; history:RcHistory; stats?:Record<number,ReturnType<typeof rcWindowStats>>} }

export type ProtectionTrip = {signature:string; cycles:number; findings:Finding[]}

export default function ArduinoCircuitPanel({design,active,onSample,onError,onTrip}:{design:Design;active:boolean;onSample:(sample:Sample|null)=>void;onError?:(error:string|null)=>void;onTrip?:(trip:ProtectionTrip|null)=>void}) {
  const engine = useRef<ArduinoEngine|null>(null)
  const rcState=useRef<{signature:string;cycles:number;voltages:Record<number,number>;history:RcHistory}|null>(null)
  const [status,setStatus] = useState<Status>('ready')
  const [compiling,setCompiling] = useState(false)
  const [firmware,setFirmware] = useState(BLINK_HEX)
  const [sample,setSample] = useState<Sample|null>(null)
  const [error,setError] = useState('')
  const [trip,setTrip] = useState<ProtectionTrip|null>(null)
  const signature=JSON.stringify({parts:design.parts.map(({id,kind,value})=>({id,kind,value})),wires:design.wires.map(({a,b})=>({a,b,points:[]})),junctions:design.junctions.map(({id})=>({id}))})
  const currentTrip=trip?.signature===signature?trip:null
  const visibleError=trip?null:error||null
 useEffect(()=>subscribeSketch(()=>setStatus(s=>s==='running'||s==='step'?'paused':s)),[])
  useEffect(()=>{onError?.(active?visibleError:null);return()=>onError?.(null)},[active,visibleError,onError])
  useEffect(()=>{onTrip?.(active?currentTrip:null);return()=>onTrip?.(null)},[active,currentTrip,onTrip])
  const uno=design.parts.find(p=>p.kind===arduinoUnoKind)
  const groundError=uno?unoGroundError(uno,design.parts,design.wires):'Missing Uno GND reference.'
  useEffect(()=>{if(groundError){setSample(null);setTrip(null);setError('');if(status==='running'||status==='step')setStatus('paused')}},[groundError,status])
  useEffect(()=>{onSample(active&&!groundError&&sample?.signature===signature?{...sample,running:status==='running'}:null)},[active,groundError,sample,signature,status,onSample])
  useEffect(()=>()=>onSample(null),[onSample])
  function load(hex:string,run=false) {
    const next=new ArduinoEngine(hex)
    rcState.current=null;engine.current=next;setFirmware(hex);setSample(null);setTrip(null);setError('');setStatus(run&&!groundError?'running':'ready')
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
      let evaluatedCycles=0
      try{
        const runner=engine.current
        if(!runner)throw Error('Load firmware first.')
        const circuitDesign=JSON.parse(signature) as Design
        // Fixed simulated-time slices. No concurrent solves; feedback is applied before the next slice.
        const hasRc=circuitDesign.parts.some(p=>p.kind===capacitorKind)
        const before=runner.snapshot().cycles
        if(hasRc){
          if(!rcState.current){if(before!==0)throw Error('Reset firmware before starting an RC circuit.');rcState.current={signature,cycles:0,voltages:{},history:{}}}
          if(rcState.current.signature!==signature)throw Error('RC circuit changed. Reset firmware to initialize capacitor state.')
          // If a pause aborted an in-flight solve, finish that slice before advancing AVR again.
          if(before===rcState.current.cycles)runner.runCycles(RC_STEP_CYCLES)
          else if(before<rcState.current.cycles)throw Error('RC state is ahead of firmware; reset required.')
        }else{if(rcState.current)throw Error('RC circuit changed. Reset firmware before running.');runner.runCycles(RC_STEP_CYCLES)}
        const snap=runner.snapshot();evaluatedCycles=snap.cycles
        const rc=hasRc?rcState.current:null
        let protection=topologyProtection(circuitDesign,snap.pins)
        stopOnProtection(protection)
        let bridge!:ReturnType<typeof buildGpioCircuit>,result!:DCResult
        let stats:Record<number,ReturnType<typeof rcWindowStats>>|undefined
        let lastRcPhase:{pin:number;level:boolean}|undefined
        if(rc){
          const outputs=(uno?unoConnections(uno,circuitDesign.wires):[]).filter(p=>p.connected&&p.gpio!==null&&snap.pins[p.gpio].state<2)
          const changing=outputs.filter(p=>{const sig=runner.signal(p.gpio!);return sig.edges.filter(e=>e.cycle>rc.cycles).length>1||(sig.kind==='pulse'&&sig.hz!==null&&sig.hz>15)})
          if(changing.length>1)throw Error('RC e3a supports one rapidly changing output only.')
          const pin=changing[0]?.gpio
          const steps=pin==null?[{end:snap.cycles,cycles:snap.cycles-rc.cycles,level:false}]:rcPhaseSteps(runner.signal(pin).edges,rc.cycles,snap.cycles,rc.cycles===0?runner.signal(pin).edges[0]?.level:undefined)
          let voltages={...rc.voltages}
          const records:Record<number,{voltage:number;dt:number}[]>={}
          for(const step of steps){
            const pins=snap.pins.map((p,i)=>i===pin?{...p,state:step.level?1:0,level:step.level}:p)
            protection.push(...topologyProtection(circuitDesign,pins));stopOnProtection(protection)
            bridge=buildGpioCircuit(circuitDesign.parts,circuitDesign.wires,circuitDesign.junctions,pins,{dt:step.cycles/CLOCK_HZ,voltages})
            result=await simulateDC(bridge.circuit,controller.signal)
            if(controller.signal.aborted||engine.current!==runner)return
            if(!result.success)throw Error(result.issues.map(i=>i.message).join('; ')||'No RC solution.')
            evaluatedCycles=step.end
            if(pin!=null)lastRcPhase={pin,level:step.level}
            protection.push(...currentProtection(result,bridge.driverIds,bridge.gpioNodes,uno?.id));stopOnProtection(protection)
            for(const r of readCapacitors(result,bridge.capMappings)){voltages[r.id]=r.voltage;(records[r.id]??=[]).push({voltage:r.voltage,dt:step.cycles/CLOCK_HZ})}
          }
          if(pin!=null)stats=Object.fromEntries(Object.entries(records).map(([id,points])=>[id,rcWindowStats(points,rc.voltages[Number(id)]??0)]))
        }else{
          bridge=buildGpioCircuit(circuitDesign.parts,circuitDesign.wires,circuitDesign.junctions,snap.pins)
          result=await simulateDC(bridge.circuit,controller.signal)
          if(controller.signal.aborted||engine.current!==runner)return
          if(!result.success)throw Error(result.issues.map(i=>i.message).join('; ')||'No DC solution.')
          protection.push(...currentProtection(result,bridge.driverIds,bridge.gpioNodes,uno?.id));stopOnProtection(protection)
        }
        const pwm=wiredPwm(snap.pins,bridge.gpioNodes,i=>runner.signal(i))
        const pulse=rc?null:averagedPwm(pwm)
        let averages:ReturnType<typeof pwmAverage>|null=null
        const pwmVoltages:Record<number,number|null>={}
        let pwmNote=rc?"RC mode uses chronological substeps; GPIO average voltage is not reported.":"Steady outputs use the ordinary DC result."
        const fast=pwm.filter(p=>p.kind==='pulse'&&p.hz!==null&&p.hz>=100&&p.duty!==null&&p.duty>0&&p.duty<1)
        let canvas=bridge.canvasValues(result)
        if(pulse&&pulse.duty!==null){
          const duty=pulse.duty, pin=pulse.pin, high=snap.pins[pin].level
          const opposite=snap.pins.map((p,i)=>i===pin?{...p,state:high?0:1,level:!high}:p)
          protection.push(...topologyProtection(circuitDesign,opposite))
          stopOnProtection(protection)
          const other=buildGpioCircuit(circuitDesign.parts,circuitDesign.wires,circuitDesign.junctions,opposite)
          const otherResult=await simulateDC(other.circuit,controller.signal)
          if(controller.signal.aborted||engine.current!==runner)return
          if(!otherResult.success)throw Error('PWM alternate phase has no valid operating point.')
          protection.push(...currentProtection(otherResult,other.driverIds,other.gpioNodes,uno?.id))
          stopOnProtection(protection)
          averages=pwmAverage(high?otherResult:result,high?result:otherResult,duty)
          pwmVoltages[pin]=weighted(high?otherResult.node_voltages[other.gpioNodes[pin]]:result.node_voltages[bridge.gpioNodes[pin]],high?result.node_voltages[bridge.gpioNodes[pin]]:otherResult.node_voltages[other.gpioNodes[pin]],duty)
          const alt=other.canvasValues(otherResult)
          const avg=(a:(number|null)[],b:(number|null)[])=>a.map((v,i)=>weighted(high?b[i]:v,high?v:b[i],duty))
          canvas={currents:avg(canvas.currents,alt.currents),voltages:avg(canvas.voltages,alt.voltages)}
        }
        if(!rc&&fast.length>1){
          if(fast.length>3)throw Error('Multi-channel PWM currently supports at most three wired fast outputs.')
          const traces=fast.map(p=>({...p,edges:runner.signal(p.pin).edges}))
          // Common recent history, bounded to the current slice; require at least two periods of the slowest channel.
          const start=Math.max(snap.cycles-500000,...traces.map(t=>t.edges[0]?.cycle??snap.cycles))
          const window=snap.cycles-start
          const phases=window>=2*CLOCK_HZ/Math.min(...fast.map(p=>p.hz!))?jointPwmPhases(traces,snap.cycles,window):[]
          if(!phases.length){pwmNote='Joint PWM history not yet sufficient; only the sampled phase is evaluated.'}
          else{
            const results:DCResult[]=[], overlays:ReturnType<typeof bridge.canvasValues>[]=[], weights:number[]=[]
            for(const phase of phases){
              const pins=snap.pins.map((p,i)=>phase.levels[i]===undefined?p:{...p,state:phase.levels[i]?1:0,level:phase.levels[i]})
              protection.push(...topologyProtection(circuitDesign,pins));stopOnProtection(protection)
              const circuit=buildGpioCircuit(circuitDesign.parts,circuitDesign.wires,circuitDesign.junctions,pins)
              const solved=await simulateDC(circuit.circuit,controller.signal)
              if(controller.signal.aborted||engine.current!==runner)return
              if(!solved.success)throw Error('Joint PWM phase has no valid operating point.')
              protection.push(...currentProtection(solved,circuit.driverIds,circuit.gpioNodes,uno?.id));stopOnProtection(protection)
              results.push(solved);overlays.push(circuit.canvasValues(solved));weights.push(phase.weight)
            }
            averages=jointPwmAverage(results,weights)
            for(const p of fast)pwmVoltages[p.pin]=jointWeighted(results.map(r=>r.node_voltages[bridge.gpioNodes[p.pin]]??null),weights)
            canvas={currents:canvas.currents.map((_,i)=>jointWeighted(overlays.map(o=>o.currents[i]),weights)),voltages:canvas.voltages.map((_,i)=>jointWeighted(overlays.map(o=>o.voltages[i]),weights))}
            pwmNote=`Joint AVR trace: ${fast.length} outputs, ${phases.length} observed states, ${(window/CLOCK_HZ*1000).toFixed(2)} ms window. Averages are finite-window estimates.`
          }
        }
        const drives=readGpioInputs(snap.pins,bridge.gpioNodes,result)
        const analogVoltages=readAnalogVoltages(bridge.gpioNodes,result)
        for(let i=0;i<20;i++)runner.setDrive(i,drives[i]??'auto')
        analogVoltages.forEach((voltage,channel)=>runner.setAnalogVoltage(channel,voltage))
        const readings=rc?readCapacitors(result,bridge.capMappings):[]
        const history=rc?appendRcHistory(rc.history,readings,snap.cycles/CLOCK_HZ):{}
        const shown=rc?capacitorDisplay(result,bridge.capMappings,readings):result
        if(rc)rcState.current={signature,cycles:snap.cycles,voltages:Object.fromEntries(readings.map(r=>[r.id,r.voltage])),history}
        const label=(id:string)=>bridge.potLabels[id]??id
        const displayResult={...shown,component_results:shown.component_results.map(r=>({...r,component_id:label(r.component_id)}))}
        if(averages)averages=averages.map(r=>({...r,component_id:label(r.component_id)}))
        setSample({signature,cycles:snap.cycles,result:displayResult,gpioNodes:bridge.gpioNodes,pins:runner.snapshot().pins.map((p,i)=>lastRcPhase&&i===lastRcPhase.pin?{...p,state:(lastRcPhase.level?1:0) as typeof p.state,level:lastRcPhase.level}:p),analog:runner.snapshot().analog,driverIds:bridge.driverIds,running:status==='running',pwm,pwmAverage:averages,pwmVoltages,pwmNote,protection:uniqueProtection(protection),...(rc?{rc:{readings,history,stats}}:{}),...canvas})
        if(status==='step')setStatus('paused')
        else timer=window.setTimeout(()=>void tick(),80)
      }catch(e){if(!controller.signal.aborted){setSample(null);setTrip(e instanceof ProtectionStop?{signature,cycles:evaluatedCycles,findings:e.findings}:null);setError(e instanceof Error?e.message:String(e));setStatus('error')}}
    }
    void tick()
    return()=>{controller.abort();if(timer!==undefined)window.clearTimeout(timer)}
  },[active,groundError,compiling,status,signature])
  const current=!groundError&&sample?.signature===signature?sample:null
  const busy=status==='running'||status==='step'
  const physicalIds=new Set(design.parts.filter(p=>p.kind!==41&&p.kind!==1).flatMap(p=>p.kind===14?[`RV${p.id}.1-W`,`RV${p.id}.W-2`]:[`${library[p.kind].prefix}${p.id}`]))
  return <section className="arduino-lab arduino-circuit-panel" aria-label="Experimental Arduino GPIO circuit bridge">
    <h2>Arduino circuit bridge · experimental GPIO + ADC + PWM + RC</h2>
    <p>Single USB-powered Uno. Fixed 5 V rail, approximate 25 Ω output and 30 kΩ pull-up. DC samples every 500,000 AVR cycles; input feedback applies to the next slice. Not real time. ADC input voltages feed the next slice; completed conversions may reflect the previous sample. Unwired ADC channels use 0 V as a placeholder. Digital logic in the analog mid-band is undefined (LOW fallback). One fast PWM output uses two static phases; two or three use observed joint AVR states and finite-window averages. RC mode uses backward Euler with up to four initially discharged capacitors and slow GPIO steps or one rapidly changing GPIO with chronological PWM substeps; inductors are not supported. RC edits require reset; startup pin mode and slow output changes are sampled, short time constants and edge timing are approximate. Educational electrical protection checks evaluated phases/steps, not unsampled peaks, hardware damage or current limiting. GPIO/ADC feedback remains sampled, not continuous-time.</p>
    <ArduinoSketchEditor debugContext={{board:"Arduino Uno R3", status, groundError, error:visibleError, ...namedCircuit(design), junctions:design.junctions.map(({id})=>({id})), findings:currentTrip?.findings??current?.protection??[], sample:current?{cycles:current.cycles, pins:current.pins, gpioNodes:current.gpioNodes, analog:current.analog, pwm:current.pwm, pwmNote:current.pwmNote, nodeVoltages:current.result.node_voltages, components:current.result.component_results, rc:current.rc?{readings:current.rc.readings,stats:current.rc.stats}:null}:null}} disabled={busy||compiling||!active} onStart={()=>{setCompiling(true);setStatus('paused')}} onFinish={()=>setCompiling(false)} onCompiled={(hex,run)=>load(hex,run)}/>
    <div className="arduino-controls"><button disabled={busy||compiling||!active} onClick={()=>load(BLINK_HEX)}>Native Blink</button><button disabled={busy||compiling||!active||!!groundError||status==='error'} onClick={()=>start('running')}>Run GPIO bridge</button><button disabled={busy||compiling||!active||!!groundError||status==='error'} onClick={()=>start('step')}>Step 31.25 ms</button><button disabled={!busy} onClick={()=>setStatus('paused')}>Pause</button><button disabled={compiling} onClick={()=>load(firmware)}>Reset firmware</button></div>
    <p role="status">{groundError?'Simulation blocked':trip&&!currentTrip?'Circuit changed · reset firmware required':!active&&busy?'Suspended':status}{current?` · ${(current.cycles/CLOCK_HZ).toFixed(3)} simulated s`:''}</p>
    {groundError&&<p role="alert">{groundError}</p>}
    {currentTrip&&!groundError?<section className="mcu-protection-trip" role="alert"><h3>Electrical protection · STOPPED</h3><p>Fault evidence at {(currentTrip.cycles/CLOCK_HZ).toFixed(3)} simulated s. Not a live measurement.</p>{currentTrip.findings.map((f,i)=><div key={i} className={f.severity==='error'?'mcu-trip-critical':'mcu-trip-warning'}><strong>{f.title}</strong><p>{f.evidence}</p><p>Suggested repair: {f.repair}</p></div>)}<p>Correct the circuit, then reset firmware before running again.</p></section>:visibleError&&!groundError&&<p role="alert">{visibleError}</p>}
    {current&&<><h3>Electrical protection · {current.rc?"sampled steps":"sampled phases"}</h3>{current.protection.length?current.protection.map((f,i)=><p role="alert" className={f.severity==='error'?'mcu-live-critical':f.severity==='warning'?'mcu-live-warning':undefined} key={i}>{f.title}: {f.evidence} {f.repair}</p>):<p>No protection findings in evaluated phases or steps.</p>}<h3>Sampled GPIO voltages</h3><div className="vl-results-scroll"><table><thead><tr><th>Pin</th><th>Mode</th><th>Logic</th><th className="mcu-number">V (V)</th><th className="mcu-number">Driver I (mA)</th></tr></thead><tbody>{Object.entries(current.gpioNodes).map(([raw,node])=>{const i=Number(raw),p=current.pins[i],r=current.result.component_results.find(c=>c.component_id===current.driverIds[i]);return <tr key={i}><td>{p.name}</td><td>{['OUT LOW','OUT HIGH','IN','PULLUP'][p.state]}</td><td className={p.level?'mcu-high':'mcu-low'}>{i>=14&&p.state>=2&&current.result.node_voltages[node]>1.5&&current.result.node_voltages[node]<3?'Undefined':p.level?'HIGH':'LOW'}</td><td className="mcu-number">{current.result.node_voltages[node].toFixed(3)}</td><td className="mcu-number">{r?.current==null?'—':(Math.abs(r.current)*1000).toFixed(3)}</td></tr>})}</tbody></table></div>{current.analog.some((_,i)=>current.gpioNodes[i+14]!==undefined)&&<><h3>ADC · completed firmware conversions</h3><div className="vl-results-scroll"><table><thead><tr><th>Channel</th><th className="mcu-number">Input (V)</th><th className="mcu-number">ADC</th><th className="mcu-number">Ref (V)</th><th className="mcu-number">Sample (s)</th></tr></thead><tbody>{current.analog.map((a,i)=>current.gpioNodes[i+14]===undefined?null:<tr key={i}><td>A{i}</td><td className="mcu-number">{a.voltage.toFixed(3)}</td><td className="mcu-number">{a.reading?.value??'—'}</td><td className="mcu-number">{a.reading?.reference.toFixed(3)??'—'}</td><td className="mcu-number">{a.reading?(a.reading.cycle/CLOCK_HZ).toFixed(3):'—'}</td></tr>)}</tbody></table></div><p>ADC shows the last completed AVR conversion, not a computed estimate of the latest DC voltage.</p></>}{current.pwm.length>0&&<><h3>PWM · measured AVR output</h3><div className="vl-results-scroll"><table><thead><tr><th>Pin</th><th>Signal</th><th className="mcu-number">Duty (%)</th><th className="mcu-number">Hz</th><th className="mcu-number">Avg V (V)</th></tr></thead><tbody>{current.pwm.map(p=><tr key={p.pin}><td>D{p.pin}</td><td>{p.kind}</td><td className="mcu-number">{p.duty===null?'—':(p.duty*100).toFixed(2)}</td><td className="mcu-number">{p.hz?.toFixed(2)??'—'}</td><td className="mcu-number">{p.pin in current.pwmVoltages?current.pwmVoltages[p.pin]?.toFixed(3)??'—':p.kind==='steady'?current.result.node_voltages[current.gpioNodes[p.pin]].toFixed(3):'—'}</td></tr>)}</tbody></table></div>{current.pwmAverage?<><h3>PWM · phase-weighted averages</h3>{current.pwm.length>1&&<p>{current.pwmNote}</p>}<div className="vl-results-scroll"><table><thead><tr><th>Component</th><th className="mcu-number">Avg V (V)</th><th className="mcu-number">Avg I (mA)</th><th className="mcu-number">Peak I (mA)</th></tr></thead><tbody>{current.pwmAverage.filter(r=>physicalIds.has(r.component_id)).map(r=><tr key={r.component_id}><td>{r.component_id}</td><td className="mcu-number">{formatMcuBranchValue(r.component_id,r.voltage)}</td><td className="mcu-number">{formatMcuBranchValue(r.component_id,r.current,1000)}</td><td className="mcu-number">{r.peakCurrent===null?'—':(r.peakCurrent*1000).toFixed(3)}</td></tr>)}</tbody></table></div></>:<p>{current.pwmNote}</p>}</>}{current.rc&&<CapacitorTrace readings={current.rc.readings} history={current.rc.history} stats={current.rc.stats}/>}<h3>{current.rc?"Circuit operating point · transient step":"Circuit operating point · sampled phase"}</h3><div className="vl-results-scroll"><table><thead><tr><th>Component</th><th className="mcu-number">V (V)</th><th className="mcu-number">I (mA)</th><th>State</th></tr></thead><tbody>{current.result.component_results.filter(r=>physicalIds.has(r.component_id)).map(r=><tr key={r.component_id}><td>{r.component_id}</td><td className="mcu-number">{formatMcuBranchValue(r.component_id,r.voltage)}</td><td className="mcu-number">{formatMcuBranchValue(r.component_id,r.current,1000)}</td><td>{r.operating_state??'—'}</td></tr>)}</tbody></table></div></>}
    <p>Use Inspector to change switch or potentiometer position. Potentiometer branches (RV) show voltage and current magnitudes; other component results retain their sign. Ordinary Live DC and SPICE remain separate; do not use their results to infer firmware behavior.</p>
  </section>
}
