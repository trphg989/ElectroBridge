import {useEffect,useRef,useState} from 'react'
import MathText from './MathText'
import './ACAITutor.css'
interface Answer {response_source:'gemini'|'offline';model:string|null;fallback_reason:string|null;explanation:{summary:string;steps:string[];cautions:string[];follow_up_questions:string[]}}
export default function WaveformAITutor({request,harmonics,index,view}:{request: {waveform:string;frequency_hz:number;cycles:number;samples_per_cycle:number};harmonics:number;index:number;view:"wave"|"fourier"|"fft"}) {
  const [question,setQuestion]=useState('Explain the waveform, RMS voltage and harmonic spectrum of this signal.')
  const [beginner,setBeginner]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('')
  const [answer,setAnswer]=useState<{data:Answer;context:string;question:string;beginner:boolean}|null>(null)
  const pending=useRef<AbortController|null>(null)
  const questionRef=useRef<HTMLTextAreaElement>(null)
  useEffect(()=>()=>pending.current?.abort(),[])
  const context=JSON.stringify({signal:request,harmonics,sample_index:index,view})
  function cancel(){pending.current?.abort();pending.current=null;setBusy(false)}
  async function ask(){
    cancel();setError('');setAnswer(null)
    const a=new AbortController();pending.current=a;setBusy(true)
    try{
      const res=await fetch('/api/circuit/signal/explain',{method:'POST',headers:{'Content-Type':'application/json'},signal:a.signal,body:JSON.stringify({...JSON.parse(context),question:question.trim(),beginner_mode:beginner})})
      if(!res.ok)throw new Error(`Tutor request failed (HTTP ${res.status}).`)
      const data=await res.json() as Answer
      if(pending.current===a&&!a.signal.aborted)setAnswer({data,context,question:question.trim(),beginner})
    }catch(e){if(pending.current===a&&!a.signal.aborted)setError(e instanceof Error?e.message:'Tutor request failed.')}
    finally{if(pending.current===a){pending.current=null;setBusy(false)}}
  }
  const stale=answer&&(answer.context!==context||answer.question!==question.trim()||answer.beginner!==beginner)
  return <section className="ct-panel ac-tutor">
    <header className="ac-tutor-header"><span className="ac-tutor-eyebrow">LEARNING LAB / SIGNAL ANALYSIS</span><h3>Waveform AI Tutor</h3><p>Explore the physics behind your simulation with guided explanations.</p></header>
    <div className="ac-tutor-context"><div><span>Selected sample / bin</span><strong>{index+1}</strong></div><div><span>Graph view</span><strong>{view === "wave" ? "Oscilloscope" : view === "fft" ? "FFT" : "Fourier"}</strong></div><div><span>Fundamental frequency</span><strong>{Number(request.frequency_hz.toPrecision(6))} Hz</strong></div></div>
    <form className="ac-tutor-form" onSubmit={e=>{e.preventDefault();if(!busy&&question.trim())void ask()}}>
      <label htmlFor="ac-tutor-question">Your question</label><textarea id="ac-tutor-question" ref={questionRef} rows={4} maxLength={3000} value={question} disabled={busy} onChange={e=>setQuestion(e.target.value)}/>
      <div className="ac-tutor-count">{question.length} / 3000</div>
      <fieldset><legend>Explanation level</legend><div className="ac-tutor-levels">{[true,false].map(b=><button type="button" key={String(b)} aria-pressed={beginner===b} disabled={busy} onClick={()=>setBeginner(b)}><strong>{b?'Beginner':'Advanced'}</strong><span>{b?'Intuition and core concepts':'Equations and derivations'}</span></button>)}</div></fieldset>
      <div className="ac-tutor-actions"><button type="submit" className="ct-primary" disabled={busy||!question.trim()}>{busy?'Explaining…':'Explain with AI'}</button>{busy&&<button type="button" onClick={cancel}>Cancel</button>}</div>
      <p className="ac-tutor-note">Your question and numerical context may be sent to Gemini. Physics is recomputed on the server.</p>
    </form>
    {busy&&<p role="status">Preparing your explanation…</p>}{error&&<p role="alert" className="ct-error">{error}</p>}
    {answer&&<article className="ac-tutor-answer"><header><span className="ac-tutor-source">{answer.data.response_source==='gemini'?'Gemini explanation':'Offline worked lesson'}</span><h4>Your explanation</h4><p className="ac-tutor-note">{answer.beginner?'Beginner':'Advanced'} · Unverified educational guidance</p></header>
      {answer.data.response_source==='offline'&&<p className="ac-tutor-offline">AI unavailable or disabled. This is a deterministic lesson, not a personalized answer. {answer.data.fallback_reason?`Reason: ${answer.data.fallback_reason.replace(/_/g,' ')}.`:''}</p>}
      {stale&&<p role="status" className="ac-tutor-offline">The question, level or selected context has changed. Ask again for an updated explanation.</p>}
      <div className="ac-tutor-summary"><MathText text={answer.data.explanation.summary}/></div>
      <ol className="ac-tutor-steps">{answer.data.explanation.steps.map((s,i)=><li key={i}><div className="ac-tutor-number">{String(i+1).padStart(2,'0')}</div><div className="ac-tutor-step-body"><MathText text={s}/></div></li>)}</ol>
      {!!answer.data.explanation.cautions.length&&<aside className="ac-tutor-cautions"><h4>Model assumptions & limitations</h4>{answer.data.explanation.cautions.map((s,i)=><MathText key={i} text={s}/>)}</aside>}
      {!!answer.data.explanation.follow_up_questions.length&&<section className="ac-tutor-follow"><h4>Explore further</h4>{answer.data.explanation.follow_up_questions.map((s,i)=><button type="button" key={i} disabled={busy} onClick={()=>{setQuestion(s.slice(0,3000));questionRef.current?.focus()}}>{s}<span aria-hidden="true"> ↗</span></button>)}</section>}
    </article>}
  </section>
}
