import type {Measurement} from './spiceMeasurements'
import {library} from './virtualLabLibrary'
import type {Part} from './workspaceProject'
import './SemiconductorInspector.css'
const fmt=(v:number,scale=1)=>!Number.isFinite(v)?'—':Number((v*scale).toPrecision(6)).toString()
export default function SemiconductorInspector({measurement:m,part,onSelect}:{measurement:Measurement;part:Part;onSelect?:()=>void}){
 const d=library[part.kind];const state=m.conducting===null?'Indeterminate':m.conducting?'Conducting':'Off / leakage';
 return <article className="semi-measurement"><header><div><h4>{d.prefix}{part.id} · {d.name}</h4><small>{part.value} · educational {m.model} model</small></div><span className={`semi-state ${m.conducting===true?'semi-on':m.conducting===false?'semi-off':'semi-unknown'}`}>{state}</span></header>
 {onSelect&&<button className="vl-result-part" type="button" onClick={onSelect}>Select on schematic</button>}
 <div className="semi-region"><small>Estimated operating region</small><strong>{m.region}</strong></div><div className="semi-table"><table><thead><tr><th>Terminal</th><th>Voltage (V)</th><th>Current (mA)</th></tr></thead><tbody>{m.terminals.map(t=><tr key={t.pin}><td>{t.pin}</td><td>{fmt(t.voltage)}</td><td>{fmt(t.current,1000)}</td></tr>)}</tbody></table></div>
 <div className="semi-metrics">{Object.entries(m.metrics).map(([name,value])=><div key={name}><small>{name==='IF (A)'?'IF (mA)':name}</small><strong>{fmt(value,name==='IF (A)'?1000:1)}</strong></div>)}<div><small>Net absorbed power (mW)</small><strong>{fmt(m.power_w,1000)}</strong></div></div><p>Positive terminal current enters the component. Voltage is relative to ground. Classification is approximate; not a device rating or hardware safety check.</p></article>
}
