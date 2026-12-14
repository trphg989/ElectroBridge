import {useEffect,useRef,useState} from 'react'
import type {RCRequest} from './rcTransient'
import MathText from './MathText'
interface Answer {response_source:'gemini'|'offline'; model:string|null; fallback_reason:string|null; explanation:{summary:string;steps:string[];cautions:string[];follow_up_questions:string[]}}
export default function RCTransientTutor({request,index}:{request:RCRequest;index:number}) {
  const [question,setQuestion]=useState('Explain the RC response at the selected time.')
  const [beginner,setBeginner]=useState(true), [busy,setBusy]=useState(false), [error,setError]=useState('')
  const [answer,setAnswer]=useState<{data:Answer;index:number}|null>(null)
  const pending=useRef<AbortController|null>(null)
  useEffect(()=>()=>pending.current?.abort(),[])
  function cancel(){pending.current?.abort();pending.current=null;setBusy(false)}
  async function ask(){
    cancel();setError('');setAnswer(null)
    if(!question.trim()){setError('Enter a question.');return}
    const a=new AbortController();pending.current=a;setBusy(true)
    try{
      const response=await fetch('/api/circuit/transient/explain',{method:'POST',headers:{'Content-Type':'application/json'},signal:a.signal,body:JSON.stringify({...request,question:question.trim(),beginner_mode:beginner,sample_index:index})})
      if(!response.ok)throw new Error(`Tutor request failed (HTTP ${response.status}).`)
      const data=await response.json() as Answer
      if(pending.current===a&&!a.signal.aborted)setAnswer({data,index})
    }catch(e){if(pending.current===a&&!a.signal.aborted)setError(e instanceof Error?e.message:'Tutor request failed.')}
    finally{if(pending.current===a){pending.current=null;setBusy(false)}}
  }
  return <section className="ct-panel rc-tutor"><h3>RC AI Tutor</h3><p className="ct-muted">Explain the selected simulation sample. Your question and numerical context may be sent to Gemini. Offline guidance is available if AI is unavailable.</p>
    <label>Question<textarea value={question} maxLength={3000} rows={3} onChange={e=>setQuestion(e.target.value)} disabled={busy}/></label>
    <label><input type="checkbox" checked={beginner} onChange={e=>setBeginner(e.target.checked)} disabled={busy}/> Beginner mode</label>
    <div className="rc-tabs"><button type="button" className="ct-primary" disabled={busy||!question.trim()} onClick={()=>void ask()}>{busy?'Explaining…':'Explain with AI'}</button>{busy&&<button type="button" onClick={cancel}>Cancel</button>}</div>
    {error&&<p role="alert" className="ct-error">{error}</p>}
    {answer&&<div><p className="ct-muted">{answer.data.response_source==='gemini'?'Gemini explanation':'Offline worked lesson'} · Sample {answer.index+1} · Unverified educational guidance</p>{answer.index!==index&&<p className="ct-muted">The cursor has moved. Ask again for the current sample.</p>}<MathText text={answer.data.explanation.summary}/><ol>{answer.data.explanation.steps.map((s,i)=><li key={i}><MathText text={s}/></li>)}</ol>{answer.data.explanation.cautions.map((s,i)=><p className="ct-warning" key={i}><MathText text={s}/></p>)}<div className="rc-tabs">{answer.data.explanation.follow_up_questions.map((s,i)=><button type="button" key={i} disabled={busy} onClick={()=>setQuestion(s)}>{s}</button>)}</div></div>}
  </section>
}
