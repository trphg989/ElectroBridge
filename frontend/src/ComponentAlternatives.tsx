import { useState } from 'react'
import { passportApi } from './passportApi'
import type { Passport } from './passportApi'
import { compare, emptyPart, fields } from './componentCompatibility'
import type { Family, Part } from './componentCompatibility'
import './ComponentAlternatives.css'

function Editor({title,part,update,family,items}:{title:string;part:Part;update:(p:Part)=>void;family:Family;items:Passport[]}) {
  return <section className="eb-alt-panel"><h3>{title}</h3>
    <label>Import identity from Passport<select value="" onChange={e=>{const p=items.find(x=>x.id===e.target.value);if(p)update({...emptyPart(),name:p.part_number||p.name,manufacturer:p.manufacturer||'',package:p.package||''})}}><option value="">Choose a saved component</option>{items.map(p=><option key={p.id} value={p.id}>{p.part_number||p.name} · {p.manufacturer||'Unknown manufacturer'} · {p.category||'Unknown category'}</option>)}</select></label>
    {([['name','Part number'],['manufacturer','Manufacturer'],['package','Exact package / footprint'],['pins','Pin mapping and polarity'],['source','Manufacturer datasheet reference and page']] as const).map(([key,label])=><label key={key}>{label}<input value={part[key]} onChange={e=>update({...part,[key]:e.target.value})}/></label>)}
    {fields[family].map(f=><label key={f.key}>{f.label}<input type="text" inputMode="decimal" placeholder="Unknown" value={part.values[f.key]||''} onChange={e=>update({...part,values:{...part.values,[f.key]:e.target.value}})}/></label>)}
  </section>
}
export default function ComponentAlternatives({initialOriginal=null}:{initialOriginal?:Passport|null}){
  const [family,setFamily]=useState<Family>(()=>initialOriginal?.category?.toLowerCase()==='resistor'?'resistor':'rectifier')
  const [a,setA]=useState<Part>(()=>initialOriginal?{...emptyPart(),name:initialOriginal.part_number||initialOriginal.name,manufacturer:initialOriginal.manufacturer||'',package:initialOriginal.package||''}:emptyPart()),[b,setB]=useState<Part>(emptyPart)
  const [items,setItems]=useState<Passport[]>([]),[search,setSearch]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
  const [conditions,setConditions]=useState(false),[show,setShow]=useState(false)
  function update(side:'a'|'b',p:Part){(side==='a'?setA:setB)(p);setConditions(false);setShow(false)}
  async function load(){setBusy(true);setMessage('');try{const result=await passportApi.list(search,50,0);setItems(result.items);setMessage(`${result.items.length} records loaded (up to 50). Check category and identity before importing.`)}catch{setItems([]);setMessage('Could not load Passports. You can enter data manually.')}finally{setBusy(false)}}
  const result=compare(family,a,b,conditions)
  return <div className="eb-alt"><h2>Component Alternatives & Compatibility</h2><p>Compare a known original with a candidate using manufacturer datasheets. This is a conservative screening tool, not a certified replacement recommendation.</p>
    <label>Component family<select value={family} onChange={e=>{setFamily(e.target.value as Family);setA(emptyPart());setB(emptyPart());setConditions(false);setShow(false)}}><option value="rectifier">Rectifier diode</option><option value="resistor">Resistor</option></select></label>
    <div className="eb-alt-search"><label>Search saved Passports<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Part number or name"/></label><button disabled={busy} onClick={()=>void load()}>{busy?'Loading…':'Search Passports'}</button></div><p role="status">{message}</p>
    <p>Passport import copies identity only. Enter numerical ratings in the indicated units; leave undocumented ratings blank. Do not use typical values in place of guaranteed limits.</p>
    <div className="eb-alt-grid"><Editor title="Original component" part={a} update={p=>update('a',p)} family={family} items={items}/><Editor title="Replacement candidate" part={b} update={p=>update('b',p)} family={family} items={items}/></div>
    <label className="eb-alt-confirm"><input type="checkbox" checked={conditions} onChange={e=>{setConditions(e.target.checked);setShow(false)}}/> I checked both manufacturer datasheets, confirmed the same component family and comparable rating/test conditions, and checked the exact footprint and pin mapping.</label>
    <button onClick={()=>setShow(true)}>Compare components</button>
    {show&&<section className="eb-alt-panel" aria-live="polite"><h3 className={`eb-alt-${result.status}`}>{result.status==='mismatch'?'Mismatch detected':result.status==='incomplete'?'Insufficient evidence':'Candidate passes entered checks — engineering review required'}</h3>
    {!result.evidence&&<p>Identity, manufacturer, source reference or comparable conditions are missing.</p>}
    <div className="eb-alt-scroll"><table><thead><tr><th>Parameter</th><th>Original</th><th>Candidate</th><th>Screening</th></tr></thead><tbody>{result.checks.map(c=><tr key={c.label}><td>{c.label}</td><td>{c.original}</td><td>{c.candidate}</td><td className={`eb-alt-${c.status}`}>{c.status==='pass'?'Meets check':c.status==='fail'?'Mismatch':'Unknown'}</td></tr>)}</tbody></table></div>
    <p>Check actual operating conditions, derating, thermal design, frequency, mechanical fit and application requirements. A mismatch against the original rating does not necessarily mean the candidate cannot work in a specific application. Entered references are not independently authenticated.</p></section>}
  </div>
}
