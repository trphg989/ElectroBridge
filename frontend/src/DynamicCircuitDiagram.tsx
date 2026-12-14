import { useState } from 'react'
import type { Circuit, Component, Simulation } from './circuitApi'
import './DynamicCircuitDiagram.css'
import { componentState } from './componentStates'
import { powerSummary, powerDuration } from './circuitVisualization'

const fmt = (v: number | null | undefined, scale=1) => typeof v==='number' && Number.isFinite(v) ? Number((v*scale).toPrecision(6)).toString() : '—'
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const units: Record<string,string> = {voltage:'V',resistance:'Ω',capacitance:'F',inductance:'H',forward_voltage:'V',max_current:'A',max_power:'W'}
function potentialColor(v: number | undefined, scale: number) {
  if (!finite(v)) return '#8498ad'
  if (v === 0) return '#a3b1c2'
  const intensity = Math.min(1, Math.abs(v) / (scale || 1))
  return `hsl(${v > 0 ? 198 : 275} 85% ${80 - 22 * intensity}%)`
}
function Symbol({component:c}:{component:Component}) {
  switch(c.type){
    case 'dc_source': return <><circle r="22"/><path d="M-7 -10H7M0 -17V-3M-7 11H7"/></>
    case 'resistor': return <path d="M0 -22L-9 -15L9 -8L-9 -1L9 6L-9 13L0 22"/>
    case 'capacitor': return <path d="M0 -22V-5M-15 -5H15M-15 5H15M0 5V22"/>
    case 'inductor': return <path d="M0 -22V-18C-18 -18 -18 -6 0 -6C-18 -6 -18 6 0 6C-18 6 -18 18 0 18V22"/>
    case 'led': case 'diode': return <><path d="M0 -22V-14M-13 -14H13L0 10Z M-13 10H13M0 10V22"/>{c.type==='led'&&<path d="M16 -8L27 -19M20 -19H27V-12M19 4L30 -7M23 -7H30V0"/>}</>
    case 'switch': return <><path d="M0 -22V-13M0 13V22"/><circle cy="-13" r="3"/><circle cy="13" r="3"/><path d={c.parameters.switch_closed?'M0 -10V10':'M0 -10L17 8'}/></>
    case 'wire': return <path d="M0 -22V22"/>
    default: return <><rect x="-14" y="-22" width="28" height="44" rx="3"/><text textAnchor="middle" y="5" stroke="none" fill="currentColor">?</text></>
  }
}
export default function DynamicCircuitDiagram({circuit,result,onToggleSwitch,busy=false}:{circuit:Circuit;result:Simulation|null;onToggleSwitch?:(id:string)=>void;busy?:boolean}) {
  const [selected,setSelected]=useState<string|null>(null)
  const [showPower,setShowPower]=useState(false)
  const [playing,setPlaying]=useState(true)
  const [speed,setSpeed]=useState(1)
  const [epoch,setEpoch]=useState(0)
  const [mode,setMode]=useState<'current'|'voltage'|'combined'|'plain'>('current')
  const flow=mode==='current'||mode==='combined'
  const potential=mode==='voltage'||mode==='combined'
  const branches=circuit.components.filter(c=>c.type!=='ground')
  const active=branches.find(c=>c.id===selected)??branches[0]
  const solved=result?.success===true && result.analysis_type===circuit.analysis_type
  const voltages=solved?result.node_voltages:{}
  const scale=Math.max(0,...Object.values(voltages).filter(finite).map(Math.abs))
  const railColor=(id:string)=>potential&&solved?potentialColor(voltages[id],scale):undefined
  const measurement=solved?result.component_results.find(c=>c.component_id===active?.id):undefined
  const readings=new Map(solved?result.component_results.map(c=>[c.component_id,c]):[])
  const states=new Map(branches.map(c=>[c.id,componentState(c,readings.get(c.id),solved?result.issues:[])]))
  const activeState=active?states.get(active.id):undefined
  const powers=powerSummary(solved?result:null)
  const [showStates,setShowStates]=useState(true)
  const currents=new Map(solved?result.component_results.map(c=>[c.component_id,c.current]):[])
  const maxCurrent=Math.max(0,...Array.from(currents.values()).map(v=>typeof v==='number'&&Number.isFinite(v)?Math.abs(v):0))
  const nodes=[...circuit.nodes].sort((a,b)=>Number(a.is_ground)-Number(b.is_ground))
  const positions=new Map(nodes.map((n,i)=>[n.id,75+i*112]))
  const width=Math.max(580,180+branches.length*112), height=nodes.length*112+30
  const drawable=nodes.length<=12&&branches.length<=12&&branches.every(c=>c.terminals.length===2&&c.terminals[0]!==c.terminals[1]&&c.terminals.every(t=>positions.has(t)))
  return <div className="dcv-root">
    <p className="dcv-note">Node-rail schematic · matching rails represent the same electrical node. Only filled junction dots connect branches to rails.</p>
    <div className="dcv-flow-controls" role="group" aria-label="Visualization mode">{(['current','voltage','combined','plain'] as const).map(m=><button key={m} type="button" aria-pressed={mode===m} onClick={()=>setMode(m)}>{{current:'Current flow',voltage:'Voltage potential',combined:'Combined',plain:'Schematic only'}[m]}</button>)}</div>
    <p className="dcv-note">{!solved?'Run simulation to show electrical measurements.':flow?(maxCurrent===0?'No nonzero branch current.':'Green arrows show conventional current.'):'Current animation hidden.'}</p>
    {flow&&<div className="dcv-playback" role="group" aria-label="Current animation playback"><button type="button" disabled={!solved||maxCurrent===0} onClick={()=>setPlaying(v=>!v)}>{playing?'Pause':'Play'}</button><button type="button" disabled={!solved||maxCurrent===0} onClick={()=>{setEpoch(v=>v+1);setPlaying(true)}}>Restart</button><label>Playback speed<select value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[.25,.5,1,2,4].map(v=><option key={v} value={v}>{v}×</option>)}</select></label></div>}
    {flow&&<p className="dcv-note">Motion and relative speed are illustrative, not electron velocity. Rail current is not inferred; only solved branch currents are shown. Reduced-motion settings keep static arrows.</p>}
    {potential&&<div className="dcv-potential-legend"><strong>Node potential relative to ground</strong><div><span><i style={{background:'#c084fc'}}/>Negative</span><span><i style={{background:'#a3b1c2'}}/>0 V</span><span><i style={{background:'#38bdf8'}}/>Positive</span></div><small>{solved?`Color intensity is relative to this result (maximum absolute potential: ${fmt(scale)} V).`:'No solved voltages yet; rails remain neutral.'} Color is not a safety rating.</small></div>}
    <div className="dcv-flow-controls"><button type="button" aria-pressed={showStates} onClick={()=>setShowStates(v=>!v)}>{showStates?'Hide component states':'Show component states'}</button><span>State colors are independent of node potentials.</span></div>
    {showStates&&<div className="dcv-state-legend"><span>● Active / absorbing</span><span>● Supplying</span><span>● Off / unknown</span><span>● Rating warning</span></div>}
    <div className="dcv-flow-controls"><button type="button" aria-pressed={showPower} onClick={()=>setShowPower(v=>!v)}>{showPower?'Hide power':'Show power'}</button><span>Power overlay is relative, not temperature.</span></div>
    {showPower&&<div className="dcv-power-summary"><strong>Power balance</strong>{powers?<><div className="dcv-metrics">{[['Supplied',powers.supplied],['Absorbed',powers.absorbed],['Signed residual',powers.residual]].map(([label,v])=><div key={label}><small>{label}</small><strong>{fmt(Number(v),1000)} mW</strong></div>)}</div><p className="dcv-note">Orange: absorbed power · Blue: supplied power. Intensity relative to the largest absolute branch power in this result.</p></>:<p>Run a successful simulation to show power.</p>}</div>}
    {drawable?<div className="dcv-scroll"><svg viewBox={`0 0 ${width} ${height}`} style={{minWidth:Math.min(width,580)}} role="img" aria-label={`Node-rail schematic of ${circuit.name}`}>
      {nodes.map(n=>{const y=positions.get(n.id)!;return <g key={n.id}><path d={`M145 ${y}H${width-24}`} className="dcv-rail" style={{stroke:railColor(n.id)}}/><text x="12" y={y-9}>{n.id}</text><text x="12" y={y+12} className="dcv-muted" style={{fill:railColor(n.id)}}>{solved&&finite(voltages[n.id])?`${fmt(voltages[n.id])} V`:n.is_ground?'Reference':'Not solved'}</text>{n.is_ground&&<path d={`M145 ${y}v15m-12 0h24m-8 6h16m-5 6h10`} className="dcv-rail"/>}</g>})}
      {branches.map((c,i)=>{const x=190+i*112, a=positions.get(c.terminals[0])!, b=positions.get(c.terminals[1])!, top=Math.min(a,b), bottom=Math.max(a,b), center=top+56, direction=a<b?1:-1;const current=currents.get(c.id);const status=states.get(c.id)!;const power=readings.get(c.id)?.power;const powerRatio=finite(power)&&powers?.max?Math.min(1,Math.abs(power)/powers.max):0;const flowing=flow&&typeof current==='number'&&Number.isFinite(current)&&current!==0&&!(c.type==='switch'&&!c.parameters.switch_closed);const travel=direction*(typeof current==='number'&&current<0?-1:1);const relative=flowing&&maxCurrent>0?Math.abs(current as number)/maxCurrent:0;return <g key={c.id} className={`dcv-branch ${active?.id===c.id?'dcv-selected':''}`} onClick={()=>setSelected(c.id)}><title>{`${c.id}: ${c.terminals.join(' → ')}`}</title><path className="dcv-bridge" d={`M${x} ${top}V${bottom}`}/><path className="dcv-wire" d={`M${x} ${top}V${center-22}M${x} ${center+22}V${bottom}`}/>{showPower&&powerRatio>0&&<rect x={x-22} y={center-29} width="44" height="58" rx="12" fill={finite(power)&&power<0?'#38bdf8':'#fb923c'} opacity={.12+.35*Math.sqrt(powerRatio)} pointerEvents="none"/>}<g className={`dcv-symbol ${showStates?`dcv-state-${status.tone}`:''}`} transform={`translate(${x} ${center}) scale(1 ${direction})`}><Symbol component={c}/></g>{showStates&&status.warnings.length>0&&<g className="dcv-alert-mark" pointerEvents="none"><circle cx={x+29} cy={center-25} r="10"/><text x={x+29} y={center-21} textAnchor="middle">!</text></g>}{flowing&&<g key={epoch} className="dcv-current" pointerEvents="none"><title>{`${fmt(current,1000)} mA; ${travel>0?'downward':'upward'} conventional current`}</title>{[[top+6,center-25],[center+25,bottom-6]].filter(([start,end])=>end-start>=8).map(([start,end],j)=><g key={j}><path className="dcv-flow-line" d={`M${x} ${travel>0?start:end}V${travel>0?end:start}`} style={{animationDuration:`${powerDuration(relative,speed)}s`,animationPlayState:playing?'running':'paused'}}/><path className="dcv-flow-arrow" d={`M${x-5} ${(start+end)/2-5*travel}L${x} ${(start+end)/2}L${x+5} ${(start+end)/2-5*travel}`}/></g>)}</g>}<circle className="dcv-junction" cx={x} cy={a} r="4" style={{fill:railColor(c.terminals[0])}}/><circle className="dcv-junction" cx={x} cy={b} r="4" style={{fill:railColor(c.terminals[1])}}/><text x={x+18} y={center+35}>{c.id}</text>{showPower&&finite(power)&&<text x={x+18} y={center+49} className="dcv-muted">{fmt(power,1000)} mW</text>}</g>})}
    </svg></div>:<p className="dcv-note">This topology exceeds the schematic layout limit. Terminal connections remain available below.</p>}
    <div className="dcv-choices" aria-label="Select component">{branches.map(c=><button type="button" key={c.id} aria-pressed={active?.id===c.id} onClick={()=>setSelected(c.id)}>{c.id}{showStates&&states.get(c.id)?.warnings.length? ' ⚠':''}</button>)}</div>
    {active&&<div className="dcv-inspector"><h4>{active.id} · {active.type.replace(/_/g,' ')}</h4><p>Terminal order: {active.terminals.join(' → ')}</p><div className="dcv-metrics">{Object.entries(active.parameters).filter(([,v])=>v!==null).map(([k,v])=><div key={k}><small>{k.replace(/_/g,' ')}</small><strong>{typeof v==='boolean'?String(v):`${fmt(v)}${units[k]?' '+units[k]:''}`}</strong></div>)}</div>{activeState&&<div className={`dcv-state-card dcv-state-${activeState.tone}`}><strong>{activeState.label}</strong><small>{activeState.detail}</small>{activeState.warnings.map((w,i)=><p key={i} className="dcv-state-warning">{w.severity.toUpperCase()} · {w.message}</p>)}</div>}{active.type==='switch'&&onToggleSwitch&&<div className="dcv-flow-controls"><button type="button" disabled={busy} onClick={()=>onToggleSwitch(active.id)}>{active.parameters.switch_closed?'Open switch':'Close switch'}</button><small>Run simulation again after switching.</small></div>}<h4>Solver measurements</h4><div className="dcv-metrics">{[['Voltage',`${fmt(measurement?.voltage)} V`],['Current',`${fmt(measurement?.current,1000)} mA`],['Power',`${fmt(measurement?.power,1000)} mW`],['State',activeState?.label??'—']].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>{measurement&&<div className="dcv-sign-notes"><p><strong>Current direction:</strong> {!finite(measurement.current)?'Unavailable':measurement.current===0?'No current':measurement.current>0?'Along terminal order':'Opposite terminal order'}</p><p><strong>Energy:</strong> {!finite(measurement.power)?'Unavailable':measurement.power<0?`Supplying ${fmt(-measurement.power,1000)} mW`:measurement.power>0?`Absorbing ${fmt(measurement.power,1000)} mW`:'Zero net power'}</p><small>Signed values are preserved: negative current means reverse to terminal order; negative power means energy supplied.</small></div>}{!measurement&&<p className="dcv-note">Run a successful simulation to display electrical measurements.</p>}</div>}
  </div>
}
