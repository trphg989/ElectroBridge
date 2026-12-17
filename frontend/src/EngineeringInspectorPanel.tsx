import MathText from './MathText'
import {critical,normalizeEngineeringMath} from './engineeringPresentation'
import {useEffect,useMemo,useRef,useState} from 'react'
import {inspect,evidenceSummary} from './engineeringInspector'
import type {Engine,Evidence} from './engineeringInspector'
import type {Design} from './workspaceProject'
import {library} from './virtualLabLibrary'
import './EngineeringInspector.css'
export default function EngineeringInspector({design,engine,evidence,onSelectPart}:{design:Design;engine:Engine;evidence:Evidence;onSelectPart:(id:number)=>void}){
 const [open,setOpen]=useState(false),[filter,setFilter]=useState('all')
 const [ai,setAi]=useState<{key:string;text:string;error:boolean}|null>(null),[busy,setBusy]=useState(false)
 const request=useRef<AbortController|null>(null)
 const report=useMemo(()=>({findings:inspect(design,engine,evidence),summary:evidenceSummary(evidence)}),[design,engine,evidence])
 // Only circuit facts, not account information, are sent. Do not send raw waveform arrays.
 const context=JSON.stringify({engine,components:design.parts.map(p=>({id:p.id,name:library[p.kind].name,value:p.value})),wires:design.wires.map(w=>({a:w.a,b:w.b})),junctions:design.junctions.map(j=>j.id),...report})
 const current=ai?.key===context?ai:null
 useEffect(()=>{request.current?.abort();request.current=null;setBusy(false);return()=>request.current?.abort()},[context,open])
 async function explain(){
  if(request.current||context.length>60000)return
  const c=new AbortController();request.current=c;setBusy(true);setAi(null)
  const timer=window.setTimeout(()=>c.abort(),25000)
  try{const r=await fetch('/api/engineering/explain',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({context}),signal:c.signal});const data=await r.json();if(!r.ok||typeof data.explanation!=='string')throw Error(typeof data.detail==='string'?data.detail:'AI explanation unavailable.');if(request.current===c&&!c.signal.aborted)setAi({key:context,text:data.explanation,error:false})}
  catch(e){if(request.current===c)setAi({key:context,text:c.signal.aborted?'AI request timed out. Local findings remain available.':e instanceof Error?e.message:'AI explanation failed.',error:true})}
  finally{window.clearTimeout(timer);if(request.current===c){request.current=null;setBusy(false)}}
 }
 function download(){const url=URL.createObjectURL(new Blob([JSON.stringify({format:'electrobridge-inspection',version:1,...JSON.parse(context)},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='electrobridge-inspection.json';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
 const errors=report.findings.filter(f=>f.severity==='error').length,warnings=report.findings.filter(f=>f.severity==='warning').length
 return <section className="ei-panel"><div className="ei-head"><div><small>ENGINEERING INTELLIGENCE · V1.0 RC4</small><h2>AI Engineering Inspector</h2></div><button type="button" aria-expanded={open} onClick={()=>setOpen(x=>!x)}>{open?'Hide review':'Inspect circuit'}</button></div>
 <div className="ei-summary"><span className="ei-error">{errors} errors</span><span className="ei-warning">{warnings} warnings</span><span>{report.findings.length-errors-warnings} observations</span></div>
 {open&&<><p>{report.summary}</p><p>Local rule-based findings update with the schematic. Critical display priority includes direct LED connections; warnings are not proven device damage; a clean report is not a safety or datasheet certification.</p>
 <div className="ei-actions"><label>Show <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All findings</option><option value="error">Errors</option><option value="warning">Warnings</option><option value="info">Observations</option></select></label><button type="button" onClick={download}>Export inspection JSON</button></div>
 {report.findings.length===0?<p className="ei-clear">No issues detected by the implemented checks.</p>:report.findings.filter(f=>filter==='all'||f.severity===filter).map((f,i)=><article className={`ei-finding ei-${critical(f)?'error':f.severity}`} key={`${f.code}-${f.partId??''}-${i}`}><div className="ei-title"><strong>{f.title}</strong><span>{critical(f)?'CRITICAL':f.severity.toUpperCase()}</span></div><p><b>Evidence:</b> {f.evidence}</p><p><b>Suggested repair:</b> {f.repair}</p>{f.partId!==undefined&&<button type="button" onClick={()=>onSelectPart(f.partId!)}>Select component</button>}</article>)}
 <div className="ei-ai"><h3>Optional AI explanation</h3><p>On request, sends component labels, connectivity and the local report to the configured Gemini service. No changes to your circuit are applied automatically.</p><button type="button" disabled={busy||!design.parts.length||context.length>60000} onClick={()=>void explain()}>{busy?'Requesting explanation…':'Explain with Gemini'}</button>{context.length>60000&&<p>Report too large for AI. Local inspection and export remain available.</p>}{ai&&!current&&<p className="ei-stale" role="status">Circuit or simulation evidence changed. Previous AI explanation is outdated; request a new explanation.</p>}{current&&<div className={current.error?'ei-error':'ei-answer'} role="status">{current.error?current.text:<MathText text={normalizeEngineeringMath(current.text)}/>}</div>}</div></>}
 </section>
}
