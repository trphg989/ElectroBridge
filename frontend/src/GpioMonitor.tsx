import { useState } from 'react'
import { ArduinoEngine, CLOCK_HZ } from './arduinoEngine'
import { PWM_PINS, type Drive } from './arduinoSignals'
type Snapshot=ReturnType<ArduinoEngine['snapshot']>
export default function GpioMonitor({engine,snap,drives,onDrive,disabled}:{engine:ArduinoEngine|null;snap:Snapshot;drives:Drive[];onDrive:(i:number,d:Drive)=>void;disabled:boolean}){
 const [pin,setPin]=useState(9),[input,setInput]=useState(2)
 const signal=engine?.signal(pin),duty=signal?.duty??null,edges=signal?.edges??[]
 const end=snap.cycles,start=Math.max(0,end-Math.max(CLOCK_HZ/100,signal?.hz?CLOCK_HZ/signal.hz*4:0),edges[0]?.cycle??0)
 const span=Math.max(1,end-start),x=(c:number)=>42+530*(c-start)/span,y=(v:boolean)=>v?22:92
 const initial=edges.filter(e=>e.cycle<=start).at(-1)?.level??false
 let path=`M42 ${y(initial)}`
 for(const e of edges)if(e.cycle>start&&e.cycle<=end)path+=` H${x(e.cycle)} V${y(e.level)}`
 path+=' H572'
 const selected=snap.pins[input],isOutput=selected.state<2
 return <article className="gpio-monitor"><h2>GPIO &amp; PWM Monitor</h2><div className="arduino-controls"><label>External input <select value={input} onChange={e=>setInput(Number(e.target.value))}>{snap.pins.map((p,i)=><option key={i} value={i}>{p.name}</option>)}</select></label><label>Drive <select value={drives[input]} disabled={disabled||isOutput} onChange={e=>onDrive(input,e.target.value as Drive)}><option value="auto">Released / pull-up</option><option value="low">LOW</option><option value="high">HIGH</option></select></label><button disabled={disabled||isOutput} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);onDrive(input,'low')}} onPointerUp={()=>onDrive(input,'auto')} onPointerCancel={()=>onDrive(input,'auto')} onLostPointerCapture={()=>onDrive(input,'auto')} onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();onDrive(input,'low')}}} onKeyUp={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();onDrive(input,'auto')}}} onBlur={()=>{if(!isOutput)onDrive(input,'auto')}}>Hold to GND / release</button></div>
 <label>Trace pin <select value={pin} onChange={e=>setPin(Number(e.target.value))}>{snap.pins.map((p,i)=><option key={i} value={i}>{p.name}{PWM_PINS.some(n=>n===i)?' ~ PWM':''}</option>)}</select></label>
 <div className="gpio-metrics"><span>Duty: {duty===null?'—':`${(100*duty).toFixed(1)}%`}</span><span>Frequency: {signal?.hz?`${signal.hz.toFixed(1)} Hz`:'—'}</span><span>{signal?.kind==='steady'?'Steady level':signal?.kind==='pulse'?'Last complete pulse period':'Waiting for edges'}</span><span className="gpio-led" style={{background:`rgba(255,210,50,${duty??0})`}}>Ideal LED</span></div>
 <svg viewBox="0 0 590 120" role="img" aria-label="Captured GPIO waveform"><path d="M42 22 H572 M42 92 H572" stroke="#64748b" strokeDasharray="3 4"/><text x="4" y="26" fill="currentColor">1</text><text x="4" y="96" fill="currentColor">0</text>{engine&&edges.length>0&&<path d={path} stroke="#4ade80" strokeWidth="2" fill="none"/>}<text x="42" y="115" fill="currentColor" fontSize="11">{(span/CLOCK_HZ*1000).toFixed(2)} ms window · simulated time</text></svg>
 <aside className="arduino-section-description" aria-label="GPIO monitor notes">
 <span className="arduino-note-icon" aria-hidden="true">ⓘ</span>
 <div>
 <p>Released inputs read LOW unless internal pull-up is enabled. External drives are ignored by output pins; no electrical contention model.</p>
 <p>Measured from AVR GPIO transitions (up to 128 recent edges per pin), not from sketch text.</p>
 <p>Frequency is unavailable for steady levels; duty/brightness are ideal logic approximations, not electrical measurements.</p>
 </div>
 </aside></article>
}
