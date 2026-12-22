import { useEffect, useState } from 'react'
import { passportApi } from './passportApi'
import { isGuestPassportId } from './guestPassportStore'
import type { Passport } from './passportApi'
import type { Component } from './circuitApi'
import PassportTechnicalIntelligence from './PassportTechnicalIntelligence'
import './CircuitPassportPicker.css'

const categories: Record<string, string[]> = {
  resistor: ['resistor', 'fixed resistor'], led: ['led', 'light emitting diode', 'light-emitting diode'],
  diode: ['diode', 'rectifier diode', 'rectifier'], capacitor: ['capacitor', 'ceramic capacitor', 'electrolytic capacitor'],
  inductor: ['inductor'],
}
const compatible = (type: string, p: Passport) => !!p.part_number?.trim() && (categories[type] ?? []).includes((p.category ?? '').trim().toLowerCase())

export default function CircuitPassportPicker({component, disabled, onLink}: {component: Component; disabled: boolean; onLink: (p: Passport|null)=>void}) {
  const [open,setOpen]=useState(false), [choice,setChoice]=useState('')
  const [search,setSearch]=useState(''), [query,setQuery]=useState(''), [offset,setOffset]=useState(0)
  const [revision,setRevision]=useState(0)
  const [listResult,setListResult]=useState<{key:string;items:Passport[];more:boolean;error:string}|null>(null)
  const [detailResult,setDetailResult]=useState<{key:string;detail:Passport|null;error:string}|null>(null)
  const listKey=JSON.stringify([query,offset,component.type,revision])
  const detailKey=JSON.stringify([listKey,choice])
  const currentList=listResult?.key===listKey?listResult:null
  const currentDetail=detailResult?.key===detailKey?detailResult:null
  const items=currentList?.items??[], more=currentList?.more??false
  const loading=open&&!currentList
  const detail=open&&choice?currentDetail?.detail??null:null
  const error=currentList?.error||currentDetail?.error||''
  function clearChoice(){setChoice('');setDetailResult(null)}
  function refreshList(){clearChoice();setRevision(n=>n+1)}
  useEffect(()=>{
    const refresh=()=>{setRevision(n=>n+1);setChoice('');setDetailResult(null)}
    window.addEventListener('passport-updated',refresh)
    return()=>window.removeEventListener('passport-updated',refresh)
  },[])
  useEffect(()=>{
    if(!open)return
    let alive=true
    void passportApi.list(query,50,offset).then(r=>{
      if(alive)setListResult({key:listKey,items:r.items.filter(p=>compatible(component.type,p)),more:r.items.length===50,error:''})
    }).catch(e=>{
      if(alive)setListResult({key:listKey,items:[],more:false,error:e instanceof Error?e.message:'Could not load Passports.'})
    })
    return()=>{alive=false}
  },[open,query,offset,component.type,listKey])
  useEffect(()=>{
    if(!choice||!open||!currentList?.items.some(p=>p.id===choice))return
    let alive=true
    void passportApi.get(choice).then(p=>{
      if(alive)setDetailResult({key:detailKey,detail:compatible(component.type,p)?p:null,error:compatible(component.type,p)?'':'Passport category or part number is no longer eligible.'})
    }).catch(e=>{
      if(alive)setDetailResult({key:detailKey,detail:null,error:e instanceof Error?e.message:'Could not load Passport.'})
    })
    return()=>{alive=false}
  },[choice,open,component.type,detailKey,currentList])
  if(!categories[component.type])return null
  return <div className="ctp-picker">
    {component.passport_id&&<div><small>Linked identity: {component.part_number} · Unverified</small><button type="button" disabled={disabled} onClick={()=>{onLink(null);clearChoice()}}>Detach</button></div>}
    <button type="button" disabled={disabled} onClick={()=>{refreshList();setOpen(!open)}}>{open?'Close Passport library':component.passport_id?'Change Passport':'Link component Passport'}</button>
    {open&&<div className="ctp-library"><p className="ct-muted">Only exact supported categories and records with a part number are eligible. Linking does not change any model values or ratings.</p>
      <label>Search library<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Part number or name" disabled={disabled}/></label><button type="button" disabled={disabled||loading} onClick={()=>{setOffset(0);setQuery(search.trim());refreshList()}}>Search / refresh</button>
      {loading?<p>Loading Passports…</p>:<><label>Compatible Passports<select value={choice} disabled={disabled} onChange={e=>{setDetailResult(null);setChoice(e.target.value)}}><option value="">Select a Passport</option>{items.map(p=><option key={p.id} value={p.id}>{p.part_number} · {p.manufacturer||'Unknown manufacturer'} · {p.name}</option>)}</select></label>{!items.length&&<p>No compatible records on this page.</p>}<div className="ctp-pages"><button type="button" disabled={disabled||offset===0} onClick={()=>{refreshList();setOffset(n=>Math.max(0,n-50))}}>Previous</button><button type="button" disabled={disabled||!more} onClick={()=>{refreshList();setOffset(n=>n+50)}}>Next</button></div></>}
      {choice&&open&&!currentDetail&&<p role="status">Loading Passport details…</p>}
      {error&&<p role="alert" className="ct-warning">{error}</p>}
      {detail&&detail.id===choice&&<div><strong>{detail.part_number} · {detail.manufacturer||'Unknown manufacturer'}</strong><p>Stored status: {detail.verification_status}. Manual engineering review required.</p><p>Evidence sources: {detail.source_count}</p>{detail.sources?.map(s=><details key={s.id}><summary>{s.source_filename||s.source_type}</summary><PassportTechnicalIntelligence payload={s.payload} sourceType={s.source_type}/></details>)}<p className="ct-warning">Review source conditions before manually editing parameters. No automatic rating or voltage conversion is performed.</p>{isGuestPassportId(detail.id)?<p className="ct-muted">Guest Passports stay in this browser. Review the identity and enter circuit parameters manually; server-side Passport linking is available with demo sign-in.</p>:<button type="button" disabled={disabled} onClick={()=>{onLink(detail);clearChoice();setOpen(false)}}>Confirm identity link</button>}</div>}
    </div>}
  </div>
}
