import { useId, useState } from 'react'
import type { ACResult, Phasor } from './acWaveform'
import { unitVector, voltageChain } from './acPhasor'
import type { Vector } from './acPhasor'
import './ACPhasorDiagram.css'

const origin = { real: 0, imaginary: 0 }
const fmt = (n: number | null) => n === null ? 'Undefined' : Number(n.toPrecision(6)).toString()
type Entry = { label: string; color: string; phasor: Phasor; unit: string }
type Arrow = { label: string; color: string; start: Vector; end: Vector; dashed?: boolean }

function Plot({ arrows, scale, normalized = false, focus = 'all', compact = false }: { arrows: Arrow[]; scale: number; normalized?: boolean; focus?: string; compact?: boolean }) {
  const uid = useId()
  const x = (p: Vector) => 180 + 112 * p.real / scale
  const y = (p: Vector) => 155 - 112 * p.imaginary / scale
  return <svg className={`ph-plot${compact ? ' ph-compact' : ''}`} viewBox="0 0 360 310" role="img" aria-label={arrows.map(a => a.label).join(', ') + ' phasor diagram'}>
    <defs>{arrows.map((a, i) => <marker key={a.label} id={`${uid}-${i}`} markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L6 3L0 6Z" fill={a.color}/></marker>)}</defs>
    <g stroke="currentColor" opacity=".12">{[-1,-.5,.5,1].map(n => <g key={n}><path d={`M${180+n*112} 33V277`}/><path d={`M58 ${155+n*112}H302`}/></g>)}</g>
    <path d="M48 155H312M180 23V287" stroke="currentColor" opacity=".55" fill="none"/>
    <g fill="currentColor" fontSize="12"><text x="316" y="149">Re</text><text x="187" y="20">Im (+j)</text><text x="172" y="171" textAnchor="end">0</text><text x="292" y="295" textAnchor="end">{normalized ? 'Unit scale' : `${fmt(scale)} V / division to outer grid`}</text></g>
    {arrows.map((a,i) => <g key={a.label} opacity={focus === 'all' || focus === a.label ? 1 : .12}><title>{a.label}</title>{a.start.real === a.end.real && a.start.imaginary === a.end.imaginary ? null : <line x1={x(a.start)} y1={y(a.start)} x2={x(a.end)} y2={y(a.end)} stroke={a.color} strokeWidth={focus === a.label ? 4 : a.dashed ? 5 : 2.5} strokeDasharray={a.dashed ? '8 5' : undefined} markerEnd={`url(#${uid}-${i})`}/>}</g>)}
    <circle cx="180" cy="155" r="2.5" fill="currentColor"/>
  </svg>
}

export default function ACPhasorDiagram({ result }: { result: ACResult }) {
  const [mode, setMode] = useState<'phase' | 'individual' | 'kvl'>('individual')
  const [selected, setSelected] = useState('all')
  const chain = voltageChain(result)
  const source: Entry = { label: 'Vs', color: '#7dd3fc', phasor: result.source_voltage, unit: 'V' }
  const current: Entry = { label: 'I', color: '#fbbf24', phasor: result.current, unit: 'A' }
  const voltages: Entry[] = [source, ...chain.segments.map(s => ({ ...s, unit: 'V' }))]
  const entries = mode === 'phase' ? [source, current] : voltages
  const focus = entries.some(e => e.label === selected) ? selected : 'all'
  const voltageScale = Math.max(...voltages.map(e => e.phasor.magnitude)) || 1
  const sumScale = Math.max(voltageScale, ...chain.segments.map(s => Math.hypot(s.end.real, s.end.imaginary)))
  const arrows: Arrow[] = mode === 'phase' ? entries.map(e => ({...e, start: origin, end: unitVector(e.phasor), dashed: e.label === 'I'})) : [{...source, start: origin, end: source.phasor, dashed: true}, ...chain.segments.map(s => ({...s, dashed: s.label === 'VC'}))]
  const angle = result.current.phase_degrees
  return <section className="ct-panel ac-phasor">
    <h3>Interactive phasor diagram</h3>
    <p className="ct-muted">Explore each vector separately or compare their true geometric relationships.</p>
    <div className="ct-actions ph-controls">{([['phase','Phase comparison'],['individual','Individual vectors'],['kvl','Voltage vector sum']] as const).map(([key,label]) => <button key={key} type="button" aria-pressed={mode===key} className={mode===key?'ct-primary':''} onClick={()=>{setMode(key);setSelected('all')}}>{label}</button>)}</div>
    {mode === 'individual' ? <><div className="ph-grid">{voltages.map(e => <article className="ph-card" key={e.label}>
      <h4 style={{color:e.color}}>{e.label} — {({Vs:'Source voltage',VR:'Resistor voltage',VL:'Inductor voltage',VC:'Capacitor voltage'} as Record<string,string>)[e.label]}</h4>
      <Plot arrows={[{...e,start:origin,end:e.phasor}]} scale={voltageScale} compact/>
      <strong>{fmt(e.phasor.magnitude)} V RMS</strong><span>Phase: {fmt(e.phasor.phase_degrees)}{e.phasor.phase_degrees===null?'':'°'}</span>
      {e.phasor.magnitude===0&&<span className="ct-muted">Zero magnitude — no direction.</span>}
    </article>)}</div><p className="ct-muted">All cards use the same RMS voltage scale.</p></> : <>
      <div className="ph-controls ct-actions" aria-label="Highlight vector">{['all',...entries.map(e=>e.label)].map(key=><button key={key} type="button" aria-pressed={focus===key} className={focus===key?'ct-primary':''} onClick={()=>setSelected(key)}>{key==='all'?'All vectors':key}</button>)}</div>
      <Plot arrows={arrows} scale={mode==='phase'?1:sumScale} normalized={mode==='phase'} focus={focus}/>
      <p className="ct-muted">{mode==='phase'?'Independent unit normalization: compare angles only.':'True head-to-tail addition on one RMS voltage scale. Dashed cyan is the source reference.'} Overlapping vectors are physically valid; select a vector above to isolate it visually.</p>
      {mode==='phase'&&<p>{angle===null?'Current phase is undefined at zero magnitude.':`Current phase: ${fmt(angle)}° · ${Math.abs(angle)<1e-7?'In phase':angle>0?'Current leads voltage':'Current lags voltage'}`}</p>}
    </>}
    <div className="ph-legend">{entries.map(e=><span key={e.label} style={{color:e.color}}>━ {e.label}</span>)}</div>
    <h4>Vector details</h4><div className="ct-scroll ph-table"><table><thead><tr><th>Vector</th><th>RMS</th><th>Phase (°)</th><th>Real</th><th>Imaginary</th></tr></thead><tbody>{entries.map(e=><tr key={e.label}><td style={{color:e.color}}>{e.label}</td><td>{fmt(e.phasor.magnitude)} {e.unit}</td><td>{fmt(e.phasor.phase_degrees)}</td><td>{fmt(e.phasor.real)} {e.unit}</td><td>{fmt(e.phasor.imaginary)} {e.unit}</td></tr>)}</tbody></table></div>
    <div className="ph-balance"><strong>Complex KVL residual</strong><span>{fmt(chain.residual)} V</span><span className={chain.relativeResidual<=1e-9?'ct-ok':'ct-error'}>{chain.relativeResidual<=1e-9?'PASS — within numerical tolerance':'Check solver response'}</span><small>Relative residual: {fmt(chain.relativeResidual)} · tolerance: 1e-9</small></div>
    {result.source_voltage.magnitude===0&&<p className="ct-muted">Zero source voltage: zero-length vectors are omitted.</p>}
  </section>
}
