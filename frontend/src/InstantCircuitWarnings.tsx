import type {Finding} from './engineeringInspector'
import {critical} from './engineeringPresentation'
import './EngineeringInspector.css'
export default function InstantCircuitWarnings({findings,onSelectPart,compact=false}:{findings:Finding[];onSelectPart:(id:number)=>void;compact?:boolean}){
 const issues=findings.filter(f=>f.severity!=='info').sort((a,b)=>Number(critical(b))-Number(critical(a)))
 const details=issues.map((f,i)=><article className={`ei-instant-item ${critical(f)?'ei-error':'ei-warning'}`} key={`${f.code}-${f.partId??''}-${i}`}><strong>{critical(f)?'Critical':'Warning'}: {f.title}</strong><p>{f.evidence}</p>{f.partId!==undefined&&<button type="button" onClick={()=>onSelectPart(f.partId!)}>Select component</button>}</article>)
 return <section className="ei-instant" aria-label="Live circuit validation"><h3>Live circuit validation</h3><div aria-live="polite">{issues.length===0?<p className="ei-clear">No warnings or errors detected by local checks. Not a safety certification.</p>:<p>{issues.filter(critical).length} critical · {issues.filter(f=>!critical(f)).length} warnings</p>}</div>{compact&&issues.length>0?<details><summary>Show ordinary DC / SPICE validation details</summary><p>These checks do not validate Arduino firmware or the GPIO bridge.</p>{details}</details>:details}</section>
}
