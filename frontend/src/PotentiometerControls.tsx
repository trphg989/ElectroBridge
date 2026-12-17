import { useEffect, useState } from 'react'
import type { PointerEvent } from 'react'
import { parsePotentiometer, potentiometerValue, potentiometerPosition, formatPotResistance } from './arduinoPotentiometer'

type Props={value:string;onChange:(value:string)=>void}
export function PotentiometerControls({value,onChange}:Props){
 let pot:ReturnType<typeof parsePotentiometer>|null=null
 try{pot=parsePotentiometer(value)}catch{/* allow repair */}
 const ohms=pot?.ohms, position=pot?.position
 const [resistance,setResistance]=useState(ohms===undefined?value:formatPotResistance(ohms))
 const [percent,setPercent]=useState(String(position??50))
 const [error,setError]=useState('')
 useEffect(()=>{setResistance(ohms===undefined?value:formatPotResistance(ohms))},[ohms,ohms===undefined?value:''])
 useEffect(()=>{setPercent(String(position??50))},[position])
 function commitResistance(){try{const next=parsePotentiometer(`${resistance} @ ${position??50}%`);setError('');if(next.ohms!==ohms)onChange(potentiometerValue(next.ohms,next.position))}catch{setError('Enter 1 Ω to 1 GΩ (e.g. 4.7 kΩ or 1 MΩ).')}}
 function commitPosition(){const n=Number(percent);if(!percent.trim()||!Number.isFinite(n)||n<0||n>100){setError('Position must be 0–100%.');return}setError('');if(ohms!==undefined){const p=potentiometerPosition(n);setPercent(String(p));if(p!==position)onChange(potentiometerValue(ohms,p))}}
 return <><label>Total resistance<input aria-label="Potentiometer resistance" value={resistance} maxLength={32} onChange={e=>setResistance(e.target.value)} onBlur={commitResistance} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/></label><small>Ω, kΩ, MΩ (1 Ω–1 GΩ)</small>{pot&&<><label>Wiper position (%)<input aria-label="Potentiometer position number" type="number" min={0} max={100} step={0.1} value={percent} onChange={e=>setPercent(e.target.value)} onBlur={commitPosition} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/></label><input aria-label="Potentiometer position" type="range" min={0} max={100} step={0.1} value={pot.position} onChange={e=>{setError('');onChange(potentiometerValue(pot.ohms,Number(e.target.value)))}}/><p>1–W: {formatPotResistance(pot.lower)} · W–2: {formatPotResistance(pot.upper)}</p></>}{error&&<p role="alert">{error}</p>}<p>1 = low end · W = wiper · 2 = high end. Drag the slider on the selected symbol in Select / Move mode.</p></>
}

export function PotentiometerCanvasControl({value,onChange,onStart}:{value:string;onChange:(value:string)=>void;onStart:()=>void}){
 let pot:ReturnType<typeof parsePotentiometer>
 try{pot=parsePotentiometer(value)}catch{return null}
 const x=-30+60*pot.position/100
 function move(e:PointerEvent<SVGGElement>){const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;const local=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());onChange(potentiometerValue(pot.ohms,potentiometerPosition((local.x+30)/60*100)))}
 return <g role="slider" aria-label="Adjust potentiometer on schematic" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pot.position} tabIndex={0} style={{cursor:'ew-resize',touchAction:'none'}} onPointerDown={e=>{e.stopPropagation();if(e.button!==0)return;onStart();e.currentTarget.setPointerCapture(e.pointerId);move(e)}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){e.stopPropagation();move(e)}}} onPointerUp={e=>e.stopPropagation()} onKeyDown={e=>{const next=e.key==='Home'?0:e.key==='End'?100:e.key==='ArrowRight'||e.key==='ArrowUp'?pot.position+(e.shiftKey?1:0.1):e.key==='ArrowLeft'||e.key==='ArrowDown'?pot.position-(e.shiftKey?1:0.1):null;if(next===null)return;e.preventDefault();e.stopPropagation();onStart();onChange(potentiometerValue(pot.ohms,potentiometerPosition(next)))}}><title>Drag to adjust wiper position</title><rect x={-38} y={17} width={76} height={23} rx={5} fill="#101827" stroke="#39516a"/><path d="M-30 26H30" stroke="#64748b" strokeWidth={3}/><path d={`M-30 26H${x}`} stroke="#7dd3fc" strokeWidth={3}/><circle cx={x} cy={26} r={5} fill="#7dd3fc"/><text x={0} y={38} textAnchor="middle" fontSize={9} fill="#dbeafe" pointerEvents="none">{pot.position}%</text></g>
}
