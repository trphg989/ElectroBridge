import { useEffect, useRef, useState } from 'react'
import type { Circuit, Simulation } from './circuitApi'
import './FaultDiagnosis.css'

type Fault = {kind:string;component_id:string;value?:number|null;observed_component_id?:string|null;voltage_limit?:number|null}
type Request = {circuit:Circuit;fault:Fault}
type Explanation = {summary:string;steps:string[];cautions:string[];follow_up_questions:string[]}
type Diagnosis = {response_source:'gemini'|'offline';model:string|null;fallback_reason:string|null;explanation:Explanation;evidence:Explanation;repair_action:string;repair_verified:boolean}
type Repair = {simulation:Simulation;verified:boolean;action:string}
async function post<T>(path:string, body:object, signal:AbortSignal):Promise<T>{
  const r=await fetch('/api/circuit/fault/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal})
  if(!r.ok) throw new Error(`Request failed (HTTP ${r.status}).`)
  return await r.json() as T
}
export default function FaultDiagnosis({request,onRestored}:{request:Request;onRestored:(r:Repair)=>void}){
  const [question,setQuestion]=useState('Explain the fault and how to restore nominal operation.')
  const [beginner,setBeginner]=useState(true),[useAI,setUseAI]=useState(true),[answer,setAnswer]=useState<Diagnosis|null>(null),[repair,setRepair]=useState<Repair|null>(null),[busy,setBusy]=useState(''),[error,setError]=useState('')
  const pending=useRef<AbortController|null>(null)
  useEffect(()=>()=>pending.current?.abort(),[])
  async function run(kind:'diagnose'|'repair'){
    pending.current?.abort(); const a=new AbortController();pending.current=a;setBusy(kind);setError('')
    if(kind==='diagnose')setAnswer(null);else setRepair(null)
    try{
      if(kind==='diagnose'){
        const d=await post<Diagnosis>(kind,{...request,question:question.trim(),beginner_mode:beginner,use_ai:useAI},a.signal)
        if(!a.signal.aborted)setAnswer(d)
      }else{
        const r=await post<Repair>(kind,request,a.signal)
        if(!a.signal.aborted){setRepair(r);onRestored(r)}
      }
    }catch(e){if(!a.signal.aborted)setError(String(e))}finally{if(!a.signal.aborted)setBusy('')}
  }
  return <section className="ct-panel fault-diagnosis"><h3>AI Fault Diagnosis</h3><p className="ct-muted">Explain the known injected fault using solver evidence. This is not a diagnosis of real hardware.</p><label>Question<textarea rows={3} maxLength={3000} value={question} disabled={!!busy} onChange={e=>{setQuestion(e.target.value);setAnswer(null)}}/></label><div className="fault-diagnosis-options"><label><input type="checkbox" checked={beginner} disabled={!!busy} onChange={e=>{setBeginner(e.target.checked);setAnswer(null)}}/> Beginner mode</label><label><input type="checkbox" checked={useAI} disabled={!!busy} onChange={e=>{setUseAI(e.target.checked);setAnswer(null)}}/> Use Gemini</label></div><p className="ct-muted">Gemini receives your question and derived experiment evidence. Disable it for deterministic offline diagnosis.</p><button className="ct-primary" disabled={!!busy||!question.trim()} onClick={()=>void run('diagnose')}>{busy==='diagnose'?'Analyzing…':'Diagnose fault'}</button>{answer&&<><p className="ct-muted">{answer.response_source==='gemini'?`Gemini · ${answer.model??'AI'} · Unverified commentary`:`Offline diagnosis · ${answer.fallback_reason??'local solver'}`}</p><h4>Solver evidence</h4><ol>{answer.evidence.steps.map((s,i)=><li key={i}>{s}</li>)}</ol>{answer.response_source==='gemini'&&<><h4>AI explanation</h4><p>{answer.explanation.summary}</p><ol>{answer.explanation.steps.map((s,i)=><li key={i}>{s}</li>)}</ol></>}<h4>Cautions</h4><ul className="fault-danger">{[...answer.evidence.cautions,...(answer.response_source==='gemini'?answer.explanation.cautions:[])].map((s,i)=><li key={i}>{s}</li>)}</ul><h4>Recommended repair (deterministic)</h4><p>{answer.repair_action}</p></>}<h4>Apply nominal repair &amp; verify</h4><p className="ct-muted">Restore the original simulated circuit and request a fresh solver calculation. AI text cannot change circuit parameters.</p><button className="ct-primary" disabled={!!busy} onClick={()=>void run('repair')}>{busy==='repair'?'Verifying…':'Apply repair & verify'}</button>{repair&&<p role="status" className={repair.verified?'ct-ok':'fault-danger'}>{repair.verified?'Nominal restoration verified by a fresh solver calculation.':'Nominal restoration not verified. Review solver issues.'}</p>}{error&&<p role="alert" className="fault-danger">{error}</p>}</section>
}
