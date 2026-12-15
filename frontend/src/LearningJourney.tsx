import { useState } from 'react'
import { passportApi } from './passportApi'
import type { Passport } from './passportApi'
import './LearningJourney.css'

export type Lab = 'dc-rc' | 'ac' | 'signal' | 'fault'
export type Module = 'journey' | 'finder' | 'datasheet' | 'passport' | 'circuit' | 'alternatives' | 'virtual-lab' | 'arduino-lab'
export type JourneyStep = { title: string; description: string; module: Module; lab?: Lab }
const steps: JourneyStep[] = [
  {title:'Scan & identify',description:'Capture or upload a component photo and review the identification.',module:'finder'},
  {title:'Understand specifications',description:'Decode the correct manufacturer datasheet and review its evidence.',module:'datasheet'},
  {title:'Build a component passport',description:'Save identification and datasheet evidence with its verification status.',module:'passport'},
  {title:'Simulate & learn',description:'Explore an ideal circuit and link a compatible Passport manually if desired.',module:'circuit',lab:'dc-rc'},
  {title:'Break, diagnose & repair',description:'Inject a preset fault, inspect solver evidence and verify nominal restoration.',module:'circuit',lab:'fault'},
  {title:'Compare replacements',description:'Screen a candidate using entered datasheet ratings, footprint and pin mapping.',module:'alternatives'},
]
export default function LearningJourney({open,compareOriginal}:{open:(module:Module,lab?:Lab)=>void;compareOriginal:(p:Passport)=>void}) {
  const [done,setDone]=useState<number[]>([])
  const [search,setSearch]=useState('')
  const [items,setItems]=useState<Passport[]>([])
  const [selected,setSelected]=useState('')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('Search to select a saved component.')
  const part=items.find(p=>p.id===selected)
  async function load(){
    setBusy(true);setSelected('');setItems([]);setMessage('Loading Passports…')
    try {const result=await passportApi.list(search,50,0);setItems(result.items);setMessage(`${result.items.length} records loaded (up to 50).`)}
    catch {setMessage('Could not load Passports. Check the API and try again.')}
    finally {setBusy(false)}
  }
  return <section className="eb-journey"><header className="eb-journey-hero"><div className="eb-hero-copy"><span className="eb-hero-kicker">LEARN · EXPERIMENT · UNDERSTAND</span><h1>Bridge the gap between electronics theory and practice.</h1><p>Identify components, explore circuit physics and diagnose faults in one guided learning workspace.</p><div className="eb-journey-actions"><button onClick={()=>open('finder')}>Start with a component</button><button className="eb-secondary" onClick={()=>open('circuit','fault')}>Explore Fault Lab</button></div></div><div className="eb-hero-facts" aria-label="Available learning tools"><div><strong>5</strong><span>Physics labs</span></div><div><strong>7</strong><span>Fault scenarios</span></div><div><strong>AI</strong><span>Learning tutor</span></div></div></header>
    <section className="eb-journey-panel"><h3>Choose your component</h3><form className="eb-journey-search" onSubmit={e=>{e.preventDefault();if(!busy)void load()}}><label>Search saved Passports<input value={search} disabled={busy} onChange={e=>{setSearch(e.target.value);setSelected('');setItems([]);setMessage('Search to load matching records.')}} placeholder="Part number or name"/></label><button disabled={busy}>{busy?'Loading…':'Search Passports'}</button></form><p role="status">{message}</p>
    <label>Saved component<select value={selected} disabled={busy} onChange={e=>setSelected(e.target.value)}><option value="">Choose a saved component</option>{items.map(p=><option key={p.id} value={p.id}>{p.part_number||p.name} · {p.manufacturer||'Unknown manufacturer'}</option>)}</select></label>
    {part&&<div className="eb-journey-identity"><h4>{part.part_number||part.name}</h4><p>{part.manufacturer||'Unknown manufacturer'} · {part.category||'Unknown category'} · {part.package||'Unknown package'}</p><p>Verification: {part.verification_status.replaceAll('_',' ')} · Sources: {part.source_count}</p><p>Identity only. Ratings are not automatically verified or copied.</p><button onClick={()=>compareOriginal(part)}>Start new comparison with this identity</button><p>Starting a new comparison replaces the existing comparison form. Choose the correct component family and review all fields before comparing.</p></div>}
    <button onClick={()=>open('passport')}>Open Component Passport</button></section>
    <section className="eb-journey-panel"><h3>Your learning checklist</h3><p>{done.length} of {steps.length} steps marked complete</p><progress aria-label="Learning checklist progress" value={done.length} max={steps.length}/><p>Manual progress for this session only. Completion does not certify component safety or compatibility.</p><div className="eb-journey-steps">{steps.map((step,index)=><article key={step.title} className={done.includes(index)?'eb-step-complete':undefined}><span className="eb-step-number">STEP {String(index+1).padStart(2,'0')}</span><h4>{step.title}</h4><p>{step.description}</p><button onClick={()=>open(step.module,step.lab)}>Open tool</button><label className="eb-journey-check"><input type="checkbox" checked={done.includes(index)} onChange={e=>setDone(old=>e.target.checked?[...old,index]:old.filter(i=>i!==index))}/>Mark complete</label></article>)}</div><button onClick={()=>setDone([])}>Reset checklist</button></section>
    <section className="eb-journey-panel"><h3>Explore more physics</h3><div className="eb-journey-actions"><button onClick={()=>open('circuit','ac')}>AC Lab</button><button onClick={()=>open('circuit','signal')}>Signal Lab</button></div><p>Simulation presets are educational models, not measurements of your scanned hardware.</p></section>
  </section>
}

