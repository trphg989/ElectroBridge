import { useCallback, useEffect, useRef, useState } from 'react'
import { circuitApi } from './circuitApi'
import type { Circuit } from './circuitApi'
import { sweepVoltage } from './circuitSweep'
import type { SweepPoint, SweepTarget } from './circuitSweep'
import './CircuitGraph.css'
export type GraphRequest = SweepTarget & { sequence: number }
const number=(n:number)=>Number(n.toPrecision(5)).toString()
export default function CircuitGraph({circuit,request,disabled}:{circuit:Circuit;request:GraphRequest|null;disabled:boolean}) {
  const sources=circuit.components.filter(c=>c.type==='dc_source'), branches=circuit.components.filter(c=>c.type!=='ground')
  // The parent keys this component by circuit contents and graph request sequence.
  const [initial]=useState(()=>({circuit,request}))
  const [source,setSource]=useState(request?.sourceId??sources[0]?.id??''), [branch,setBranch]=useState(request?.branchId??branches.find(c=>c.type==='led'||c.type==='diode')?.id??branches.find(c=>c.type==='resistor')?.id??branches[0]?.id??'')
  const [maximum,setMaximum]=useState('12'), [points,setPoints]=useState<SweepPoint[]>([]), [progress,setProgress]=useState(request?'0 / 25':''), [error,setError]=useState(''), [active,setActive]=useState(!!request), [drawn,setDrawn]=useState<SweepTarget|null>(null)
  const pending=useRef<AbortController|null>(null)
  function clear(){pending.current?.abort();pending.current=null;setActive(false);setProgress('');setPoints([]);setDrawn(null);setError('')}
  const execute=useCallback(async (target:SweepTarget,max:number,a:AbortController)=>{
    try {
      const result=await sweepVoltage(initial.circuit,target,max,circuitApi.simulate,a.signal,(done,total)=>{
        if(!a.signal.aborted&&pending.current===a)setProgress(`${done} / ${total}`)
      })
      if(!a.signal.aborted&&pending.current===a){setPoints(result);setDrawn(target)}
    } catch(e) {
      if(!a.signal.aborted&&pending.current===a)setError(e instanceof Error?e.message:String(e))
    } finally {
      if(!a.signal.aborted&&pending.current===a){pending.current=null;setActive(false);setProgress('')}
    }
  },[initial])
  function generate(target:SweepTarget,max:number){
    pending.current?.abort();const a=new AbortController();pending.current=a
    setActive(true);setProgress('0 / 25');setPoints([]);setDrawn(null);setError('')
    void execute(target,max,a)
  }
  useEffect(()=>{
    if(initial.request){const a=new AbortController();pending.current=a;void execute(initial.request,12,a)}
    return()=>{pending.current?.abort();pending.current=null}
  },[initial,execute])
  if(!sources.length||!branches.length||circuit.analysis_type!=='dc')return null
  const valid=points.filter(p=>p.current!==null), maxX=points[points.length-1]?.voltage??12
  const lo=Math.min(0,...valid.map(p=>p.current as number)), hi=Math.max(0,...valid.map(p=>p.current as number))
  const span=hi-lo||1, minY=lo, maxY=hi===lo?lo+1:hi
  const x=(v:number)=>72+v/maxX*560, y=(i:number)=>260-(i-minY)/span*220
  const segments=points.reduce<{voltage:number;current:number}[][]>((acc,p)=>{if(p.current===null){if(acc[acc.length-1]?.length)acc.push([])}else{acc[acc.length-1].push({voltage:p.voltage,current:p.current})}return acc},[[]])
  const rating=circuit.components.find(c=>c.id===drawn?.branchId)?.parameters.max_current
  const limit=typeof rating==='number'&&rating>0?rating*1000:null
  return <section className="ct-graph"><h4>Interactive graph — DC source sweep</h4><p>Vary one source voltage and plot signed branch current. All other circuit parameters remain fixed. Each point comes from the DC solver; no AI request is needed.</p><div className="ct-graph-controls"><label>DC source<select value={source} disabled={active||disabled} onChange={e=>{clear();setSource(e.target.value)}}>{sources.map(c=><option key={c.id}>{c.id}</option>)}</select></label><label>Current through<select value={branch} disabled={active||disabled} onChange={e=>{clear();setBranch(e.target.value)}}>{branches.map(c=><option key={c.id}>{c.id}</option>)}</select></label><label>Maximum voltage (V)<input type="number" min="0.1" max="1000" step="any" value={maximum} disabled={active||disabled} onChange={e=>{clear();setMaximum(e.target.value)}}/></label></div><div className="ct-graph-actions"><button type="button" className="ct-primary" disabled={active||disabled||!maximum.trim()||!Number.isFinite(Number(maximum))||Number(maximum)<0.1||Number(maximum)>1000} onClick={()=>void generate({sourceId:source,branchId:branch},Number(maximum))}>Generate graph</button>{active&&<button type="button" onClick={clear}>Cancel sweep</button>}</div>{active&&<p role="status">Solving points: {progress}</p>}{error&&<p className="ct-warning" role="alert">{error}</p>}{drawn&&<><p><strong>{drawn.sourceId} voltage vs. {drawn.branchId} current</strong> · {valid.length}/{points.length} solved points</p>{valid.length>0?<svg className="ct-graph-svg" viewBox="0 0 660 320" role="img" aria-label={`${drawn.sourceId} voltage versus signed ${drawn.branchId} current in milliamps`}><g fill="currentColor" fontSize="12">{Array.from({length:5},(_,i)=>{const value=minY+(maxY-minY)*i/4;return <g key={i}><line x1="72" x2="632" y1={y(value)} y2={y(value)} stroke="currentColor" opacity=".17"/><text x="64" y={y(value)+4} textAnchor="end">{number(value)}</text></g>})}{Array.from({length:7},(_,i)=>{const v=maxX*i/6;return <g key={i}><line x1={x(v)} x2={x(v)} y1="40" y2="260" stroke="currentColor" opacity=".1"/><text x={x(v)} y="279" textAnchor="middle">{number(v)}</text></g>})}<path d="M72 40V260H632" stroke="currentColor" fill="none"/><text x="72" y="19">Signed current (mA)</text><text x="352" y="305" textAnchor="middle">Source voltage (V)</text></g>{limit!==null&&[limit,-limit].filter(v=>v>=minY&&v<=maxY).map(v=><g key={v}><line x1="72" x2="632" y1={y(v)} y2={y(v)} stroke="#fbbf24" strokeDasharray="6 4"/><text x="628" y={y(v)-5} fill="#fbbf24" textAnchor="end" fontSize="11">Assumed rating: {number(v)} mA</text></g>)}{segments.filter(s=>s.length).map((s,i)=><polyline key={i} points={s.map(p=>`${x(p.voltage)},${y(p.current)}`).join(' ')} fill="none" stroke="#7dd3fc" strokeWidth="2.5"/>)}{valid.map(p=><circle key={p.voltage} cx={x(p.voltage)} cy={y(p.current as number)} r="3.4" fill={p.warning?'#fbbf24':'#7dd3fc'}><title>{number(p.voltage)} V: {number(p.current as number)} mA{p.warning?' — solver warning':''}</title></circle>)}</svg>:<p className="ct-warning">No valid points to plot.</p>}<p className="ct-muted">Lines connect sampled values; intermediate values are not independently solved. Amber points indicate solver warnings. Missing solutions are not plotted. Ratings are assumed, not verified.</p><details><summary>View numerical data</summary><div className="ct-scroll"><table><thead><tr><th>Source (V)</th><th>Signed current (mA)</th><th>Status</th></tr></thead><tbody>{points.map(p=><tr key={p.voltage}><td>{number(p.voltage)}</td><td>{p.current===null?'—':number(p.current)}</td><td>{p.current===null?p.reason:p.warning?'Warning':'Solved'}</td></tr>)}</tbody></table></div></details></>}</section>
}
