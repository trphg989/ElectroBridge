import { useLayoutEffect, useRef, useState } from 'react'
import { type FixVerification } from './verifyAiFix'
import './ArduinoDebugger.css'
import { unwiredLiteralOutputs, circuitRepairSignature } from './copilotEvidence'
import { buildEngineeringReport, summarizeSnapshot, type SnapshotSummary, formatCaptureTime, countTone } from './engineeringReport'

type Answer = {response_source:'gemini'|'offline'; model:string|null; fallback_reason:string|null; attempts?:number; explanation:{summary:string;steps:string[];cautions:string[];corrected_source?:string|null;category?:string;hardware_findings?:string[];software_findings?:string[]}}
export default function ArduinoDebugger({source, diagnostics, compileStatus, context, compilerMode, verifyFix, repairDisabled, onApply, onVerify, onUndo, canUndo}:{source:string;diagnostics:string;compileStatus:'idle'|'ok'|'error';context?:object;compilerMode:string;verifyFix:(code:string,signal:AbortSignal)=>Promise<FixVerification>;repairDisabled:boolean;onApply:(code:string,original:string)=>void;onVerify:()=>void;onUndo:()=>void;canUndo:boolean}) {
  const [question,setQuestion]=useState('Why is my Arduino circuit not behaving as expected?')
  const [consent,setConsent]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState('')
  const [answer,setAnswer]=useState<Answer|null>(null), [captured,setCaptured]=useState('')
  const pending=useRef(false)
  const [snapshotSummary,setSnapshotSummary]=useState<SnapshotSummary|null>(null)
  const [capturedCircuit,setCapturedCircuit]=useState('')
  const [original,setOriginal]=useState(''), [copyStatus,setCopyStatus]=useState('')
  const proposed=answer?.response_source==='gemini'?answer.explanation.corrected_source:null
  const candidate=typeof proposed==='string'&&proposed.trim()&&proposed.length<=32000&&proposed!==original?proposed:null
  const circuitSignature=circuitRepairSignature(context)
  const [snapshotInvalid,setSnapshotInvalid]=useState(true)
  const [verification,setVerification]=useState<FixVerification|null>(null)
  const [verifying,setVerifying]=useState(false)
  const verifyAbort=useRef<AbortController|null>(null)
  const verifyPending=useRef(false), epoch=useRef(0), mounted=useRef(false)
  useLayoutEffect(()=>{mounted.current=true;return()=>{mounted.current=false;epoch.current++;verifyAbort.current?.abort()}},[])
  useLayoutEffect(()=>{epoch.current++;verifyAbort.current?.abort();setSnapshotInvalid(true);setVerification(null)},[source,circuitSignature,diagnostics,compileStatus,compilerMode])
  const stale=snapshotInvalid||source!==original||capturedCircuit!==circuitSignature
  async function verifyCandidate(){
    if(!candidate||stale||repairDisabled||pending.current||verifyPending.current)return
    verifyPending.current=true;setVerifying(true);setVerification(null)
    const capturedEpoch=epoch.current
    try{
      const controller=new AbortController();verifyAbort.current=controller
      const result=await verifyFix(candidate,AbortSignal.any([controller.signal,AbortSignal.timeout(210000)]))
      if(mounted.current&&epoch.current===capturedEpoch)setVerification(result)
    }catch{if(mounted.current&&epoch.current===capturedEpoch)setVerification({status:'unavailable',detail:'Verification failed to finish.'})}finally{verifyAbort.current=null;verifyPending.current=false;if(mounted.current)setVerifying(false)}
  }
  const localHints=unwiredLiteralOutputs(source,context)
  const oldLines=original.split('\n'), newLines=(candidate??'').split('\n')
  let prefix=0,suffix=0
  while(prefix<Math.min(oldLines.length,newLines.length)&&oldLines[prefix]===newLines[prefix])prefix++
  while(suffix<Math.min(oldLines.length,newLines.length)-prefix&&oldLines[oldLines.length-1-suffix]===newLines[newLines.length-1-suffix])suffix++
  function renderLines(lines:string[],color:string){return lines.map((line,i)=><div key={i} style={{background:i>=prefix&&i<lines.length-suffix?color:undefined}}>{line||' '}</div>)}
  async function copy(){if(!candidate)return;try{await navigator.clipboard.writeText(candidate);setCopyStatus('Copied')}catch{setCopyStatus('Copy failed; select the code manually.')}}
  async function analyze(){
    if(pending.current||verifyPending.current||!question.trim()||!source.trim())return
    pending.current=true;setBusy(true);setError('');setAnswer(null);setVerification(null);setSnapshotInvalid(false)
    const analysisEpoch=++epoch.current
    const raw=JSON.stringify(context??{})
    const snapshot=raw.length<=36000?raw:JSON.stringify({note:'Circuit context omitted: size limit exceeded.'})
    setCapturedCircuit(circuitRepairSignature(context));setSnapshotSummary(summarizeSnapshot(snapshot,compileStatus));setCaptured(new Date().toISOString());setOriginal(source);setCopyStatus('')
    try{
      const response=await fetch('/api/arduino/debug',{method:'POST',headers:{'Content-Type':'application/json','X-ElectroBridge-Local':'1'},body:JSON.stringify({source,diagnostics:diagnostics.slice(-12000),compile_status:compileStatus,context:snapshot,question:(question.trim().slice(0,1800)+'\nContext: ElectroBridge virtual Arduino Uno simulator. Do not assume physical upload or hardware access.'),use_ai:consent}),signal:AbortSignal.timeout(100000)})
      const data=await response.json()
      if(!response.ok)throw new Error(response.status===404?'Debugger endpoint missing (HTTP 404). Restart the updated local backend and check /openapi.json.':`Debugger HTTP ${response.status}. Check local backend configuration.`)
      if(mounted.current&&epoch.current===analysisEpoch)setAnswer(data as Answer)
      else if(mounted.current)setError('Sketch, compiler evidence or circuit changed during analysis. Analyze again.')
    }catch(e){setError(String(e))}finally{pending.current=false;setBusy(false)}
  }
  return <section className="arduino-debugger" style={{border:'1px solid #40566d',borderRadius:6,padding:12,marginTop:12}}>
    <h3>AI Engineering Copilot · V1.0 RC4</h3>
    <p>Analyze a captured sketch, compiler log and available circuit snapshot; distinguish hardware and software evidence. Results are suggestions, not verified repairs. Pause the simulator for a stable snapshot.</p>
    <textarea aria-label="Debugger question" rows={3} maxLength={2000} value={question} onChange={e=>setQuestion(e.target.value)} style={{width:'100%',boxSizing:'border-box'}}/>
    <label style={{display:'flex',alignItems:'flex-start',gap:8,margin:'8px 0',textAlign:'left'}}><input style={{width:16,height:16,flex:'0 0 16px',margin:'2px 0 0',appearance:'auto'}} type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/><span>Allow sending sketch, diagnostics, question and circuit snapshot to Gemini. Remove secrets first.</span></label>
    <div className="arduino-controls"><button disabled={busy||verifying||!source.trim()||!question.trim()} onClick={()=>void analyze()}>{busy?'Analyzing… (automatic retry enabled)' :consent?answer?.response_source==='offline'&&answer.fallback_reason!=='ai_not_requested'?'Retry Gemini analysis':'Analyze with Gemini':'Local diagnostic checklist'}</button></div>
    {localHints.length>0&&<div className="copilot-warning"><h4 className="copilot-warning">Local wiring hints · {localHints.length}</h4>{localHints.map(h=><p key={h}>Warning: {h}</p>)}</div>}
    {busy&&<p role="status">Waiting for Gemini. Temporary service failures may be retried up to twice.</p>}
    {error&&<p role="alert" className="copilot-critical">{error}</p>}
    {answer&&<div aria-live="polite"><h4>{answer.response_source==='gemini'?`Gemini · ${answer.model}`:'Offline checklist'}</h4><p>Captured at {formatCaptureTime(captured)}; may differ from current editor or circuit. {answer.fallback_reason==='missing_api_key'?'Gemini API key is not configured in the backend.':answer.fallback_reason==='ai_model_not_found'?'Configured Gemini model is unavailable (404).':answer.fallback_reason==='ai_not_requested'?'':answer.fallback_reason?`Gemini unavailable (${answer.fallback_reason}). Showing local checklist.`:''}</p><p className="debugger-attempts">{answer.attempts?`API attempts: ${answer.attempts}`:''}</p><h4>Diagnosis</h4><p>{answer.explanation.summary}</p><h4>Recommended steps</h4><ol>{answer.explanation.steps.map((s,i)=><li key={i}>{s}</li>)}</ol><h4>Verification &amp; cautions</h4>{answer.explanation.cautions.map((s,i)=><p className="copilot-critical" key={i}>Caution: {s}</p>)}</div>}
    {answer&&snapshotSummary&&<div className="copilot-report"><h4>Project evidence · captured snapshot</h4><div className="copilot-counts"><span className={countTone(snapshotSummary.errors,"critical")}>Electrical errors: {snapshotSummary.errors??"unavailable"}</span><span className={countTone(snapshotSummary.warnings,"warning")}>Electrical warnings: {snapshotSummary.warnings??"unavailable"}</span><span className={snapshotSummary.compileStatus==='ok'?"copilot-success":snapshotSummary.compileStatus==='error'?"copilot-critical":""}>Compiler: {snapshotSummary.compileStatus}</span></div><p>Category: {answer.explanation.category??'undetermined'} · Compiler: {snapshotSummary.compileStatus} · Components: {snapshotSummary.parts??'not available'} · Wires: {snapshotSummary.wires??'not available'} · Simulation sample: {snapshotSummary.sample?'available':'not available'}</p>{stale&&<p role="status">Source or circuit changed since capture; report refers to the earlier snapshot.</p>}{(['hardware','software'] as const).map(kind=><div key={kind}><h4>{kind==='hardware'?'Hardware findings':'Software findings'}</h4>{(answer.explanation[`${kind}_findings`]??[]).length?<ul>{answer.explanation[`${kind}_findings`]!.map((item,i)=><li key={i}>{item}</li>)}</ul>:<p>No separate findings reported; not a verification of safety or correctness.</p>}</div>)}<div className="arduino-controls"><button onClick={()=>{const report=buildEngineeringReport(captured,snapshotSummary,answer);const url=URL.createObjectURL(new Blob([report],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='electrobridge-engineering-report.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}}>Export engineering report</button></div><p>Report excludes raw sketch, compiler log and full circuit snapshot. Review AI-generated text for sensitive information before sharing.</p></div>}
    {candidate&&<div style={{marginTop:12,borderTop:'1px solid #40566d',paddingTop:12}}>
      <h4>Suggested software repair · {stale?'stale':verification?.status==='verified'?'compile verified':verification?.status==='failed'?'compile failed':verifying?'verifying':'unverified'}</h4>
      <p>Review the complete before/after sketches. Compilation alone does not verify circuit behavior.</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,240px),1fr))',gap:8}}>
        <div><strong>Original snapshot</strong><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',background:'#101c2b',padding:8}}>{renderLines(oldLines,'#48252c')}</pre></div>
        <div><strong>Proposed sketch</strong><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',background:'#101c2b',padding:8}}>{renderLines(newLines,'#16352e')}</pre></div>
      </div>
      {stale&&<p role="status">Editor, compiler evidence or circuit changed since analysis. Re-analyze before applying again.</p>}
      <div className="arduino-controls"><button onClick={()=>void copy()}>Copy corrected code</button><button disabled={busy||verifying||repairDisabled||stale} onClick={()=>void verifyCandidate()}>{verifying?'Verifying…':'Verify AI Fix'}</button>{verifying&&compilerMode==='browser'&&<button onClick={()=>verifyAbort.current?.abort()}>Cancel verification</button>}<button disabled={busy||verifying||repairDisabled||stale||verification?.status==='failed'} onClick={()=>{if(!verifyPending.current&&!stale)onApply(candidate,original)}}>{verification?.status==='verified'?'Apply verified fix':'Apply unverified fix'}</button></div>
      {verification&&!stale&&<p role="status" className={verification.status==='verified'?'copilot-success':'copilot-warning'}>{verification.detail}</p>}
      {verification?.status!=='verified'&&!stale&&<p>Manual apply is unverified; use Verify AI Fix first when compilation is available.</p>}
      {repairDisabled&&!stale&&<p role="status" className="copilot-warning">Pause simulation or finish compilation before applying the fix.</p>}
      {copyStatus&&<p role="status">{copyStatus}</p>}
    </div>}
    {canUndo&&<div className="arduino-controls"><button disabled={repairDisabled||busy||verifying} onClick={onUndo}>Undo AI fix</button><button disabled={repairDisabled||busy||verifying} onClick={onVerify}>Compile &amp; Verify (no run)</button></div>}
  </section>
}
