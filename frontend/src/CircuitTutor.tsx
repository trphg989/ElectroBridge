import { useEffect, useRef, useState } from 'react'
import { circuitApi } from './circuitApi'
import type { Circuit, Simulation, Template, Tutor } from './circuitApi'
import './CircuitTutor.css'
import './CircuitCautions.css'
import MathText from './MathText'
import CircuitPassportPicker from './CircuitPassportPicker'
import CircuitExperiment from './CircuitExperiment'
import CircuitGraph from './CircuitGraph'
import RCTransientPanel from './RCTransientPanel'
import ACWaveformPanel from './ACWaveformPanel'
import SignalLab from './SignalLab'
import FaultLab from './FaultLab'
import DynamicCircuitDiagram from './DynamicCircuitDiagram'
import { switchTemplate, switchCircuit, toggleSwitch } from './circuitVisualization'
import type { GraphRequest } from './CircuitGraph'
import { graphIntent } from './circuitSweep'

const fields: Record<string, {key: string; label: string; min?: number}[]> = {
  dc_source: [{key:'voltage',label:'Voltage (V)'}],
  resistor: [{key:'resistance',label:'Resistance (Ω)',min:0.001}],
  led: [{key:'forward_voltage',label:'Forward voltage (V)',min:0}],
  diode: [{key:'forward_voltage',label:'Forward voltage (V)',min:0}],
  capacitor: [{key:'capacitance',label:'Capacitance (F)',min:Number.MIN_VALUE}],
}
const fmt = (v: number | null | undefined, scale = 1) => v == null ? '—' : Number((v * scale).toPrecision(6)).toString()
function Result({result}: {result:Simulation}) {
  return <section className="ct-panel ct-physics"><h3>Physics results</h3><p className="ct-section-subtitle">Deterministic DC solver output</p><p className={result.success?'ct-ok':'ct-warning'} role="status">{result.success?'Simulation successful':result.supported?'No valid solution':'Analysis not supported'}</p><p className="ct-muted">{result.solver_name} · v{result.solver_version}</p>
    {result.issues.map((i,n)=><p className={`ct-warning ${['high','critical','error'].includes(i.severity.toLowerCase())?'ct-danger-issue':''}`} key={n}>{i.severity.toUpperCase()} · {i.component_id ? `${i.component_id}: `:''}{i.message}</p>)}
    {result.success && <><h4>Node voltages</h4><div className="ct-metrics">{Object.entries(result.node_voltages).map(([id,v])=><div key={id}><small>{id}</small><strong>{fmt(v)} V</strong></div>)}</div><h4>Branch results</h4><div className="ct-scroll"><table><thead><tr>{['Component','Voltage (V)','Current (mA)','Power (mW)','State'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{result.component_results.map(c=><tr key={c.component_id}><td>{c.component_id}</td><td>{fmt(c.voltage)}</td><td>{fmt(c.current,1000)}</td><td>{fmt(c.power,1000)}</td><td>{c.operating_state??'—'}</td></tr>)}</tbody></table></div><p className="ct-muted">Signed terminal order; negative power means energy supplied. Results use SI units internally.</p></>}
    <h4>Model assumptions</h4><ul>{result.assumptions.map((s,i)=><li key={i}>{s}</li>)}</ul></section>
}
export default function CircuitTutor({lab,setLab}:{lab:'dc-rc'|'ac'|'signal'|'fault';setLab:(lab:'dc-rc'|'ac'|'signal'|'fault')=>void}) {
  return <><div className="ct-root ac-lab-nav"><div className="ct-actions" aria-label="Circuit laboratory"><button aria-pressed={lab==='dc-rc'} className={lab==='dc-rc'?'ct-primary':''} onClick={()=>setLab('dc-rc')}>DC &amp; RC Lab</button><button aria-pressed={lab==='ac'} className={lab==='ac'?'ct-primary':''} onClick={()=>setLab('ac')}>AC Lab</button><button aria-pressed={lab==='signal'} className={lab==='signal'?'ct-primary':''} onClick={()=>setLab('signal')}>Signal Lab</button><button aria-pressed={lab==='fault'} className={lab==='fault'?'ct-primary':''} onClick={()=>setLab('fault')}>Fault Lab</button></div></div><div hidden={lab!=='dc-rc'}><DCRCLab/></div>{lab==='ac'&&<ACWaveformPanel/>}{lab==='signal'&&<SignalLab/>}{lab==='fault'&&<FaultLab/>}</>
}
function DCRCLab() {
  const [templates,setTemplates]=useState<Template[]>([]), [selected,setSelected]=useState(''), [circuit,setCircuit]=useState<Circuit|null>(null)
  const [drafts,setDrafts]=useState<Record<string,string>>({}), [result,setResult]=useState<Simulation|null>(null), [tutor,setTutor]=useState<Tutor|null>(null)
  const [question,setQuestion]=useState('Explain how this circuit works and interpret the simulation results in English.'), [beginner,setBeginner]=useState(true)
  const [sharePassport,setSharePassport]=useState(false)
  const [graphRequest,setGraphRequest]=useState<GraphRequest|null>(null)
  const graphSequence=useRef(0)
  const [busy,setBusy]=useState('Loading templates'), [error,setError]=useState('')
  const pending=useRef<AbortController|null>(null)
  function start(label:string) {pending.current?.abort(); const a=new AbortController(); pending.current=a; setBusy(label);setError('');return a}
  function finish(a:AbortController) {if(pending.current===a && !a.signal.aborted)setBusy('')}
  function fail(e:unknown,a:AbortController) {if(!a.signal.aborted)setError(e instanceof Error?e.message:String(e))}
  function install(c:Circuit) {setGraphRequest(null);setSharePassport(false);setCircuit(c);setDrafts(Object.fromEntries(c.components.flatMap(v=>(fields[v.type]??[]).map(f=>[`${v.id}.${f.key}`,String(v.parameters[f.key]??'')]))));setResult(null);setTutor(null)}
  async function load(id:string) {const a=start('Loading circuit');setSelected(id);setCircuit(null);setResult(null);setTutor(null);try {const c=id===switchTemplate.id?switchCircuit():await circuitApi.template(id,a.signal);if(!a.signal.aborted)install(c)}catch(e){fail(e,a)}finally{finish(a)}}
  async function initialize() {const a=start('Loading templates');try {const r=await circuitApi.templates(a.signal);if(a.signal.aborted)return;setTemplates([...r.items.filter(t=>t.id!==switchTemplate.id),switchTemplate]);const id=r.items.find(t=>t.id==='led_series')?.id??r.items[0]?.id;if(id)await load(id);else setError('No templates available.')}catch(e){fail(e,a)}finally{finish(a)}}
  useEffect(()=>{
    const a=new AbortController();pending.current=a
    // Initial loading state is already set by useState. Update only after I/O.
    async function fetchInitialCircuit(){
      try {
        const r=await circuitApi.templates(a.signal)
        if(a.signal.aborted)return
        setTemplates([...r.items.filter(t=>t.id!==switchTemplate.id),switchTemplate])
        const id=r.items.find(t=>t.id==='led_series')?.id??r.items[0]?.id
        if(!id){setError('No templates available.');return}
        setSelected(id);setBusy('Loading circuit')
        const c=await circuitApi.template(id,a.signal)
        if(a.signal.aborted)return
        setCircuit(c)
        setDrafts(Object.fromEntries(c.components.flatMap(v=>(fields[v.type]??[]).map(f=>[`${v.id}.${f.key}`,String(v.parameters[f.key]??'')]))))
      } catch(e) {
        if(!a.signal.aborted)setError(e instanceof Error?e.message:String(e))
      } finally {
        if(pending.current===a&&!a.signal.aborted)setBusy('')
      }
    }
    void fetchInitialCircuit()
    return()=>{pending.current?.abort();pending.current=null}
  },[])
  function changeSwitch(id:string) {if(busy)return;setCircuit(old=>old?toggleSwitch(old,id):old);setResult(null);setTutor(null);setGraphRequest(null);setError('')}
  function updatedCircuit():Circuit {if(!circuit)throw new Error('Choose a circuit first.');return {...circuit,components:circuit.components.map(c=>{const p={...c.parameters};for(const f of fields[c.type]??[]){const raw=drafts[`${c.id}.${f.key}`]??'';const v=Number(raw);if(!raw.trim()||!Number.isFinite(v)||(f.min!==undefined&&v<f.min)||(f.key==='resistance'&&v>1e9))throw new Error(`Invalid ${c.id}: ${f.label}`);p[f.key]=v}return {...c,parameters:p}})}}
  let preview=circuit;let invalid='';try {if(circuit)preview=updatedCircuit()}catch(e){invalid=String(e instanceof Error?e.message:e)}
  async function run(ai:boolean) {let c:Circuit;try{c=updatedCircuit();if(ai&&!question.trim())throw new Error('Enter a question.')}catch(e){setError(String(e));return}const target=ai?graphIntent(question,c):null;setGraphRequest(null);const a=start(target?'Preparing graph':ai?'Analyzing with AI':'Simulating');setResult(null);setTutor(null);try {if(target){const r=await circuitApi.simulate(c,a.signal);if(!a.signal.aborted){setResult(r);setGraphRequest({...target,sequence:++graphSequence.current})}}else if(ai){const r=await circuitApi.analyze(c,question.trim(),beginner,a.signal,sharePassport);if(!a.signal.aborted){setResult(r.simulation);setTutor(r.tutor)}}else{const r=await circuitApi.simulate(c,a.signal);if(!a.signal.aborted)setResult(r)}}catch(e){fail(e,a)}finally{finish(a)}}
  return <div className="ct-root"><header className="ct-header"><div><p className="ct-kicker">ELECTROBRIDGE / LEARNING LAB</p><h2>Circuit Tutor</h2><p className="ct-muted">Explore circuits with deterministic physics and AI guidance.</p></div><span className="ct-tag">{selected==='rc_charging'?'RC transient solver':'DC solver'} · v0.1.0</span></header>
    <section className="ct-panel ct-setup"><h3>Circuit setup</h3><p className="ct-section-subtitle">Choose a template and adjust its components.</p><label htmlFor="ct-template">Circuit template</label><div className="ct-actions"><select id="ct-template" value={selected} disabled={!!busy||!templates.length} onChange={e=>void load(e.target.value)}><option value="" disabled>Select a template</option>{templates.map(t=><option key={t.id} value={t.id}>{t.name} ({t.analysis_type.toUpperCase()})</option>)}</select><button disabled={!!busy} onClick={()=>void(selected?load(selected):initialize())}>{selected?'Reset template':'Reload templates'}</button></div>{circuit&&<p className="ct-muted">{circuit.description}</p>}</section>
    {error&&<p className="ct-error" role="alert">{error}</p>}{busy&&<p role="status" className="ct-muted">{busy}…</p>}
    {circuit&&selected==='rc_charging'&&circuit.analysis_type==='transient'&&<RCTransientPanel circuit={circuit}/>}
    {circuit&&!(selected==='rc_charging'&&circuit.analysis_type==='transient')&&<><div className="ct-layout"><section className="ct-panel"><h3>Circuit schematic</h3>{preview&&<DynamicCircuitDiagram key={selected} circuit={preview} result={invalid?null:result} onToggleSwitch={changeSwitch} busy={!!busy}/>}<p className="ct-muted">Dynamic node-rail schematic · ideal component models</p>{circuit.analysis_type!=='dc'&&<p className="ct-warning">Transient simulation is not supported. Conceptual AI explanation is available.</p>}</section><section className="ct-panel"><h3>Component parameters</h3><fieldset disabled={!!busy}>{circuit.components.map(c=><div className="ct-component" key={c.id}><strong>{c.id} · {c.type.replace(/_/g,' ')}</strong><small>{c.terminals.join(' → ')}</small>{(fields[c.type]??[]).map(f=><label key={f.key}>{f.label}<input type="number" step="any" min={f.min} value={drafts[`${c.id}.${f.key}`]??''} onChange={e=>{setDrafts(old=>({...old,[`${c.id}.${f.key}`]:e.target.value}));setGraphRequest(null);setResult(null);setTutor(null);setError('')}}/></label>)}{c.type==='switch'&&<button type="button" onClick={()=>changeSwitch(c.id)}>{c.parameters.switch_closed?'Open switch':'Close switch'}</button>}{c.parameters.max_current!=null&&<small>Assumed max current: {fmt(Number(c.parameters.max_current),1000)} mA</small>}{c.parameters.max_power!=null&&<small>Assumed max power: {fmt(Number(c.parameters.max_power))} W</small>}<CircuitPassportPicker key={`${selected}-${c.id}`} component={c} disabled={!!busy} onLink={p=>{setGraphRequest(null);setCircuit(old=>old?{...old,components:old.components.map(v=>v.id===c.id?{...v,passport_id:p?.id??null,part_number:p?.part_number??null}:v)}:old);setResult(null);setTutor(null);setSharePassport(false)}}/></div>)}</fieldset>{invalid&&<p className="ct-warning">{invalid}</p>}<button className="ct-primary" disabled={!!busy||!!invalid} onClick={()=>void run(false)}>Run simulation</button></section></div>
    {result&&<Result result={result}/>}
    <section className="ct-panel ct-ai"><h3>AI Tutor</h3><p className="ct-muted">English-only explanations. AI explanations are unverified. Numerical results above come directly from the solver.</p><label>Learning mode<select disabled={!!busy} value={beginner?'beginner':'advanced'} onChange={e=>{setBeginner(e.target.value==='beginner');setTutor(null)}}><option value="beginner">Beginner</option><option value="advanced">Advanced</option></select></label><label className="ct-passport-consent"><input type="checkbox" checked={sharePassport} disabled={!!busy||!circuit.components.some(c=>c.passport_id)} onChange={e=>{setSharePassport(e.target.checked);setTutor(null)}}/><span><strong>Include Passport context</strong><small>Share part number, category and manufacturer with AI. Identity and specifications remain unverified.</small>{!circuit.components.some(c=>c.passport_id)&&<small>Link a component Passport to enable this option.</small>}</span></label><label htmlFor="ct-question">Your question</label><textarea id="ct-question" maxLength={3000} rows={3} disabled={!!busy} value={question} onChange={e=>{setQuestion(e.target.value);setGraphRequest(null);setTutor(null)}}/><button className="ct-primary" disabled={!!busy||!!invalid||!question.trim()} onClick={()=>void run(true)}>Analyze & explain</button>{tutor&&<div className="ct-answer"><p className="ct-tag">{tutor.response_source==='gemini'?`Gemini · ${tutor.model??'AI'}`:'Offline learning guide'} · Unverified</p>{tutor.fallback_reason&&<p className="ct-warning">{tutor.fallback_reason==='non_english_ai_response'?'The AI response did not pass the English-language check. Showing the English learning guide.':tutor.fallback_reason==='language_check_unavailable'?'The English-language check was unavailable. Showing the English learning guide.':`Fallback: ${tutor.fallback_reason}`}</p>}<p className="ct-muted">Passport identity sent to successful AI response: {tutor.passport_context_used?'Yes':'No'}</p>{tutor.knowledge_context?.passport_notices?.map((n,i)=><p key={i} className="ct-warning">{n}</p>)}<MathText text={tutor.explanation.summary}/><h4>Step-by-step explanation</h4><ol>{tutor.explanation.steps.map((s,i)=><li key={i}><MathText text={s}/></li>)}</ol><h4 className="ct-caution-heading">Cautions</h4><ul className="ct-caution-list">{tutor.explanation.cautions.map((s,i)=><li key={i}><MathText text={s}/></li>)}</ul><h4>Explore further</h4>{tutor.explanation.follow_up_questions.map((s,i)=><button key={i} className="ct-follow" disabled={!!busy} onClick={()=>{setQuestion(s.slice(0,3000));setGraphRequest(null);setTutor(null)}}>{s}</button>)}</div>}{preview&&!invalid&&preview.analysis_type==='dc'&&<><p className="ct-muted">For source voltage versus branch current, use the graph controls below. Supported graph questions use the solver directly, without Gemini.</p>{graphRequest&&<p className="ct-ok">Graph request recognized. Using the DC solver instead of an AI text response.</p>}<CircuitGraph key={JSON.stringify([preview,graphRequest?.sequence??0])} circuit={preview} request={graphRequest} disabled={!!busy}/></>}</section>
    {result?.success&&preview&&!invalid&&<CircuitExperiment key={JSON.stringify([preview,result])} circuit={preview} result={result} disabled={!!busy}/>}
    </>}
    <footer className="ct-muted">Educational simulation only. Component ratings are assumed inputs, not verified specifications. Not a safety certification.</footer></div>
}
export { CircuitTutor }
