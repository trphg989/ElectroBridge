import { library, symbolBounds,digitalModels,digitalInputKind,digitalProbeKind,clockKind } from './virtualLabLibrary'
export default function SchematicSymbol({kind,value}:{kind:number;value?:string}){
 const d=library[kind], bounds=symbolBounds(kind)
 const gate=kind>=68&&kind<=74?digitalModels[kind]:undefined
 if(gate){const invert=['NOT','NAND','NOR','XNOR'].includes(gate);return <g stroke="#dbeafe" strokeWidth="2" fill="none" pointerEvents="none"><path d={gate==='NOT'?'M-90 0H-45 M-45 -32V32L35 0Z':`M-90 -10H-45 M-90 10H-45 ${['AND','NAND'].includes(gate)?'M-45 -32H3A32 32 0 0 1 3 32H-45Z':'M-45 -32Q12 -36 35 0Q12 36 -45 32Q-22 0 -45 -32Z'}`}/>{['XOR','XNOR'].includes(gate)&&<path d="M-55 -32Q-32 0 -55 32"/>}{invert?<><circle cx="42" r="6"/><path d="M48 0H90"/></>:<path d="M35 0H90"/>}</g>}
 if([digitalInputKind,digitalProbeKind,clockKind].includes(kind))return <g stroke="#dbeafe" strokeWidth="2" pointerEvents="none"><rect x="-48" y="-30" width="96" height="60" rx="5" fill="#16273a"/><path d={kind===digitalProbeKind?'M-90 0H-48':'M48 0H90'} fill="none"/><text x="0" y="10" fontSize="28" textAnchor="middle" fill={value==='1'?'#4ade80':value==='0'?'#60a5fa':'#cbd5e1'} stroke="none">{value??'X'}</text></g>

 return <g stroke="#dbeafe" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" pointerEvents="none">
 {kind===0&&<><path d="M-50 0H-20 M20 0H50 M-13 0h10m-5-5v10 M5 0h10"/><circle r="20"/></>}
 {kind===1&&<path d="M0 -40V-5 M-17 -5H17 M-11 2H11 M-5 9H5"/>}
 {kind===2&&<path d="M-50 0H-30 L-25 -10 -15 10 -5 -10 5 10 15 -10 25 10 30 0H50"/>}
 {kind===3&&<path d="M-50 0H-6 M-6 -20V20 M6 -20V20 M6 0H50"/>}
 {kind===4&&<path d="M-50 0H-30 a10 10 0 0 1 20 0 a10 10 0 0 1 20 0 a10 10 0 0 1 20 0 H50"/>}
 {kind===5&&<><path d={value?.trim().toLowerCase()==='closed'?"M-50 0H50":"M-50 0H-20 L20 -20 M20 0H50"}/><circle cx="-20" r="3"/><circle cx="20" r="3"/></>}
 {(kind===6||kind===7)&&<><path d="M-50 0H-16 M-16 -16L16 0 -16 16Z M16 -16V16 M16 0H50"/>{kind===7&&<path stroke="#fbbf24" d="M4 -20L17 -33 M10 -33H17V-26 M18 -18L31 -31 M24 -31H31V-24"/>}</>}
 {(kind===8||kind===9)&&<><circle r="28"/><path d="M-50 0H-10 M-10 -20V20 M-10 -10L15 -20H50 M-10 10L15 20H50"/>{kind===8?<path fill="#dbeafe" d="M5 12L15 20 3 19Z"/>:<path fill="#dbeafe" d="M-5 12L7 12 3 20Z"/>}</>}
 {(kind===10||kind===11)&&<><path d="M-50 0H-15 M-15 -23V23 M-5 -23V-12 M-5 -6V6 M-5 12V23 M-5 -20H50 M-5 20H50 M-5 0H19V20"/>{kind===10?<path fill="#dbeafe" d="M-5 0L5 -5V5Z"/>:<path fill="#dbeafe" d="M15 0L5 -5V5Z"/>}</>}
 {kind===12&&<><path d="M-25 -32V32L35 0Z M-50 -20H-25 M-50 20H-25 M35 0H50 M0 -40V-19 M0 40V19 M-20 -20H-10 M-15 -25V-15 M-20 20H-10"/></>}
 {kind===13&&<><rect x="-35" y="-40" width="70" height="80" rx="2" fill="#16273a"/>{[-30,-10,10,30].map(y=><path key={y} d={`M-50 ${y}H-35 M35 ${y}H50`}/>)}<path d="M-8 -40Q0 -27 8 -40"/><text x="0" y="4" fontSize="13" textAnchor="middle" fill="#dbeafe" stroke="none">555</text></>}
 {kind===16&&<><circle r="24"/><path d="M-90 0H-24 M24 0H90 M-17 0Q-8.5 -20 0 0T17 0"/></>}
 {kind>=14&&kind!==16&&<><rect x={-bounds.w} y={-bounds.h} width={bounds.w*2} height={bounds.h*2} rx="5" fill="#16273a"/>{d.pins.map((p,i)=><g key={i}><path d={`M${p.x} ${p.y}H${Math.sign(p.x)*bounds.w}`}/><text x={Math.sign(p.x)*(bounds.w-5)} y={p.y+3} textAnchor={p.x<0?'start':'end'} fontSize="9" fill="#dbeafe" stroke="none">{p.name}</text></g>)}</>}
 </g>
}
