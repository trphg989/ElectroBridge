import { useEffect, useRef, useState } from 'react'
import { circuitApi } from './circuitApi'
import type { Circuit } from './circuitApi'
import { graphBounds, metrics, metricValue, rcRequest, validateRCResult } from './rcTransient'
import type { Metric, RCMode, RCResult } from './rcTransient'
import './RCTransientPanel.css'
import RCTransientTutor from './RCTransientTutor'
import type { RCRequest } from './rcTransient'
import { advancePlayback, sampleAtProgress, flowRatio } from './rcPlayback'

const fmt = (n: number) => Number(n.toPrecision(5)).toString()
const metricNames = Object.keys(metrics) as Metric[]
function Waveform({result, metric, index}: {result: RCResult; metric: Metric; index: number}) {
  const values = result.points.map(p => metricValue(p, metric))
  const [lo, hi] = graphBounds(values)
  const x = (t: number) => 72 + 610*t/result.duration_seconds
  const y = (v: number) => 240 - 200*(v-lo)/(hi-lo)
  const point = result.points[index]
  return <svg className="rc-waveform" viewBox="0 0 710 300" role="img" aria-label={`${metrics[metric].label} versus time (${metrics[metric].unit})`}>
    <text x="12" y="20">{metrics[metric].label} ({metrics[metric].unit})</text>
    {Array.from({length:6},(_,i)=>{const t=result.duration_seconds*i/5, val=lo+(hi-lo)*i/5;return <g key={i}><path className="rc-gridline" d={`M72 ${y(val)}H682 M${x(t)} 40V240`}/><text x="65" y={y(val)+4} textAnchor="end">{fmt(val)}</text><text x={x(t)} y="259" textAnchor="middle">{fmt(t)}</text></g>})}
    <path className="rc-axis" d="M72 40V240H682"/><path className="rc-zero" d={`M72 ${y(0)}H682`}/>
    <path className="rc-line" d={result.points.map((p,i)=>`${i?'L':'M'}${x(p.time_seconds)} ${y(values[i])}`).join(' ')}/>
    <path className="rc-cursor" d={`M${x(point.time_seconds)} 40V240`}/><circle className="rc-dot" cx={x(point.time_seconds)} cy={y(values[index])} r="5"/>
    <text x="377" y="286" textAnchor="middle">Time (s)</text>
  </svg>
}
export default function RCTransientPanel({circuit}: {circuit: Circuit}) {
  const [mode,setMode]=useState<RCMode>('charging')
  const [voltage,setVoltage]=useState(String(circuit.components.find(p=>p.type==='dc_source')?.parameters.voltage??5))
  const [resistance,setResistance]=useState(String(circuit.components.find(p=>p.type==='resistor')?.parameters.resistance??1000))
  const [capacitance,setCapacitance]=useState(String(Number(circuit.components.find(p=>p.type==='capacitor')?.parameters.capacitance??0.0001)*1e6))
  const [initial,setInitial]=useState('5'), [duration,setDuration]=useState('')
  const [result,setResult]=useState<RCResult|null>(null), [metric,setMetric]=useState<Metric>('voltage'), [index,setIndex]=useState(0)
  const [snapshot,setSnapshot]=useState<RCRequest|null>(null)
  const [busy,setBusy]=useState(false), [error,setError]=useState('')
  const [playing,setPlaying]=useState(false), [speed,setSpeed]=useState(1)
  const progress=useRef(0)
  const [flowPhase,setFlowPhase]=useState(0)
  const pending=useRef<AbortController|null>(null)
  useEffect(()=>{
    if(!playing||!result)return
    let frame=0, last: number|null=null
    const peak=Math.max(...result.points.map(p=>Math.abs(p.current)))
    function tick(now:number){
      const dt=last===null?0:Math.min(.1,(now-last)/1000);last=now
      if(!result)return
      progress.current=advancePlayback(progress.current,dt,speed)
      const next=sampleAtProgress(result.points,progress.current)
      setIndex(next)
      const ratio=flowRatio(result.points[next].current,peak)
      setFlowPhase(old=>((old+dt*speed*ratio*1.5)%1+1)%1)
      if(progress.current>=1){setPlaying(false);return}
      frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
    return()=>cancelAnimationFrame(frame)
  },[playing,result,speed])
  function seek(next:number){
    setPlaying(false);setIndex(next);setFlowPhase(0)
    if(result)progress.current=result.points[next].time_seconds/result.points[result.points.length-1].time_seconds
  }
  function togglePlayback(){
    if(!result)return
    if(playing){setPlaying(false);return}
    if(progress.current>=1){progress.current=0;setIndex(0);setFlowPhase(0)}
    setPlaying(true)
  }
  useEffect(()=>()=>pending.current?.abort(),[])
  function invalidate(){setPlaying(false);progress.current=0;setFlowPhase(0);pending.current?.abort();pending.current=null;setResult(null);setSnapshot(null);setBusy(false);setError('');setIndex(0)}
  async function run(){
    invalidate()
    let request
    try {request=rcRequest(circuit,mode,voltage,resistance,capacitance,initial,duration)} catch(e){setError(e instanceof Error?e.message:'Invalid RC parameters.');return}
    const a=new AbortController();pending.current=a;setBusy(true)
    try {const response=validateRCResult(await circuitApi.transient(request,a.signal));if(pending.current===a&&!a.signal.aborted){setResult(response);setSnapshot(request);setIndex(0)}}
    catch(e){if(pending.current===a&&!a.signal.aborted)setError(e instanceof Error?e.message:'Simulation request failed.')}
    finally{if(pending.current===a){pending.current=null;setBusy(false)}}
  }
  const point=result?.points[index]
  const peak=result?Math.max(...result.points.map(p=>Math.abs(p.current))):0
  const ratio=point?flowRatio(point.current,peak):0
  const voltagePeak=result?Math.max(Math.abs(result.initial_voltage),Math.abs(result.source_voltage)):0
  const charge=point&&voltagePeak>0?Math.min(1,Math.abs(point.capacitor_voltage)/voltagePeak):0
  return <div className="rc-lab">
    <section className="ct-panel rc-setup"><h3>RC transient simulation</h3><p className="ct-muted">Ideal first-order series RC circuit · analytical backend solver · no AI quota</p>
      <div className="rc-tabs" role="group" aria-label="Simulation mode">{(['charging','discharging','voltage_step'] as RCMode[]).map(m=><button key={m} type="button" aria-pressed={mode===m} onClick={()=>{invalidate();setMode(m)}}>{m==='voltage_step'?'Voltage step':m==='charging'?'Charging':'Discharging'}</button>)}</div>
      <div className="rc-parameters">
        {mode!=='discharging'&&<label>Source voltage (V)<input type="number" step="any" min="-1000" max="1000" value={voltage} onChange={e=>{invalidate();setVoltage(e.target.value)}}/></label>}
        {mode!=='charging'&&<label>Initial capacitor voltage (V)<input type="number" step="any" min="-1000" max="1000" value={initial} onChange={e=>{invalidate();setInitial(e.target.value)}}/></label>}
        <label>Resistance (Ω)<input type="number" step="any" min="0.001" max="1000000000" value={resistance} onChange={e=>{invalidate();setResistance(e.target.value)}}/></label>
        <label>Capacitance (µF)<input type="number" step="any" min="0.000001" max="1000000" value={capacitance} onChange={e=>{invalidate();setCapacitance(e.target.value)}}/></label>
        <label>Duration (s, optional)<input type="number" step="any" placeholder="Auto: 5 time constants" value={duration} onChange={e=>{invalidate();setDuration(e.target.value)}}/></label>
      </div>
      <svg className="rc-schematic" viewBox="0 0 360 155" role="img" aria-label="Ideal source, resistor and capacitor in series"><g fill="none" stroke="currentColor" strokeWidth="2"><path d="M45 58V30H110M180 30H285V65M285 85V130H45V92"/><circle cx="45" cy="75" r="17"/><path d="M110 30l7 -9 12 18 12 -18 12 18 12 -18 15 9" stroke="#fbbf24"/><path d="M263 65H307M263 85H307" stroke="#7dd3fc" strokeWidth="3"/><path d="M165 130v8m-14 0h28m-10 5h20"/></g><g fill="currentColor" fontSize="12"><text x="45" y="72" textAnchor="middle">+</text><text x="45" y="85" textAnchor="middle">−</text><text x="8" y="49">{mode==='discharging'?'0':voltage} V</text><text x="145" y="14" textAnchor="middle">{resistance} Ω</text><text x="285" y="108" textAnchor="middle">{capacitance} µF</text></g>{point&&<g aria-hidden="true">
        <rect x="265" y="69" width="40" height="12" rx="2" fill="#7dd3fc" opacity={charge*.8}/>
        {Math.abs(ratio)>1e-8&&[0,1,2,3,4,5].map(i=>{
          const f=((i/6+flowPhase)%1+1)%1
          return <g key={i} fill="#4ade80" opacity={.2+.8*Math.sqrt(Math.abs(ratio))}><circle cx={183+99*f} cy="30" r="3"/><circle cx={282-234*f} cy="130" r="3"/></g>
        })}
        <text x="180" y="57" fill="#4ade80" fontSize="11" textAnchor="middle">{ratio===0?'No current':ratio>0?'Current →':'← Current'} · {fmt(point.current*1000)} mA</text>
        <text x="285" y="58" fill="#7dd3fc" fontSize="11" textAnchor="middle">{fmt(point.capacitor_voltage)} V</text>
      </g>}</svg>
      {result&&<div className="rc-playback"><div className="rc-playback-controls"><button type="button" className="ct-primary" onClick={togglePlayback}>{playing?'Pause':'Play'}</button><button type="button" onClick={()=>seek(0)}>Restart</button><label>Playback speed<select value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[.25,.5,1,2,4].map(n=><option key={n} value={n}>{n}×</option>)}</select></label></div><label>Playback position · {fmt(point!.time_seconds)} s<input type="range" min={0} max={result.points.length-1} step={1} value={index} onChange={e=>seek(Number(e.target.value))}/></label><p className="ct-muted">Illustrative playback: 8 seconds at 1× for the full simulation. Dots represent conventional current direction, not physical carrier motion. Capacitor shading indicates relative voltage magnitude.</p></div>}
      <p className="ct-muted">{mode==='discharging'?'Discharge uses a zero-volt ideal source (closed resistive path).':mode==='charging'?'Initial capacitor voltage is zero.':'The capacitor starts at the specified voltage before the source step.'} Values are illustrative, not verified hardware ratings.</p>
      <button type="button" className="ct-primary" disabled={busy} onClick={()=>void run()}>{busy?'Simulating…':'Run RC simulation'}</button>{busy&&<button type="button" onClick={invalidate}>Cancel</button>}{error&&<p className="ct-error" role="alert">{error}</p>}
    </section>
    {result&&point&&<section className="ct-panel ct-physics rc-results"><h3>Transient physics results</h3><p className="ct-ok" role="status">Simulation successful · {result.mode.replace('_',' ')} · solver v{result.solver_version}</p><div className="ct-metrics">{[['Time constant',`${fmt(result.time_constant)} s`],['Duration',`${fmt(result.duration_seconds)} s`],['Samples',String(result.points.length)],['Source voltage',`${fmt(result.source_voltage)} V`]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
      {result.warnings.map((warning,i)=><p key={i} className="ct-warning" role="alert">{warning}</p>)}
      <div className="rc-tabs" role="group" aria-label="Graph quantity">{metricNames.map(m=><button key={m} type="button" aria-pressed={metric===m} onClick={()=>setMetric(m)}>{m[0].toUpperCase()+m.slice(1)}</button>)}</div>
      <Waveform result={result} metric={metric} index={index}/>
      <label>Time cursor · {fmt(point.time_seconds)} s ({fmt(point.time_seconds/result.time_constant)} τ)<input type="range" min={0} max={result.points.length-1} step={1} value={index} onChange={e=>seek(Number(e.target.value))}/></label>
      <div className="ct-metrics">{metricNames.map(m=><div key={m}><small>{metrics[m].label}</small><strong>{fmt(metricValue(point,m))} {metrics[m].unit}</strong></div>)}<div><small>Resistor voltage</small><strong>{fmt(point.resistor_voltage)} V</strong></div></div>
      <p className="ct-muted">Cursor selects an actual backend sample. Negative current means flow toward the source node.</p>
      <details><summary>Sample data ({result.points.length} rows)</summary><div className="ct-scroll"><table><thead><tr><th>Time (s)</th>{metricNames.map(m=><th key={m}>{metrics[m].label} ({metrics[m].unit})</th>)}</tr></thead><tbody>{result.points.map((p,i)=><tr key={i}><td>{fmt(p.time_seconds)}</td>{metricNames.map(m=><td key={m}>{fmt(metricValue(p,m))}</td>)}</tr>)}</tbody></table></div></details>
      <details><summary>Model assumptions</summary><ul>{result.assumptions.map((a,i)=><li key={i}>{a}</li>)}</ul></details>
    </section>}
    {result&&snapshot&&<RCTransientTutor request={snapshot} index={index}/>}
    <section className="ct-panel"><h3>RC learning guide</h3><p>At one time constant, the capacitor has completed about 63.2% of its voltage change. After five time constants, about 99.3% is complete.</p><p className="ct-muted">Passport linking for this RC workspace is not connected yet. DC Circuit Tutor features remain available in the DC templates.</p></section>
  </div>
}
