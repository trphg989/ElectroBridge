import { library, symbolBounds,semiconductorModels,digitalModels,digitalInputKind,digitalProbeKind,clockKind } from './virtualLabLibrary'
export default function SchematicSymbol({kind,value}:{kind:number;value?:string}){
 const d=library[kind], bounds=symbolBounds(kind)
 const gate=kind>=68&&kind<=74?digitalModels[kind]:undefined
 if(gate){const invert=['NOT','NAND','NOR','XNOR'].includes(gate);return <g stroke="#dbeafe" strokeWidth="2" fill="none" pointerEvents="none"><path d={gate==='NOT'?'M-90 0H-45 M-45 -32V32L35 0Z':`M-90 -10H-45 M-90 10H-45 ${['AND','NAND'].includes(gate)?'M-45 -32H3A32 32 0 0 1 3 32H-45Z':'M-45 -32Q12 -36 35 0Q12 36 -45 32Q-22 0 -45 -32Z'}`}/>{['XOR','XNOR'].includes(gate)&&<path d="M-55 -32Q-32 0 -55 32"/>}{invert?<><circle cx="42" r="6"/><path d="M48 0H90"/></>:<path d="M35 0H90"/>}</g>}
 if([digitalInputKind,digitalProbeKind,clockKind].includes(kind))return <g stroke="#dbeafe" strokeWidth="2" pointerEvents="none"><rect x="-48" y="-30" width="96" height="60" rx="5" fill="#16273a"/><path d={kind===digitalProbeKind?'M-90 0H-48':'M48 0H90'} fill="none"/><text x="0" y="10" fontSize="28" textAnchor="middle" fill={value==='1'?'#4ade80':value==='0'?'#60a5fa':'#cbd5e1'} stroke="none">{value??'X'}</text></g>

 const model=semiconductorModels[kind]?.model
 // Draw the same functional symbol for generic and named SPICE models.
 // Leads end at the immutable library terminals, not at package pin numbers.
 if(model&&kind>7){
   const left=d.pins[0].x, right=d.pins[1].x
   const upper=d.pins[1].y, lower=d.pins[2]?.y??0
   const upperLead=upper===-20?`H${right}`:`H40V${upper}H${right}`
   const lowerLead=lower===20?`H${right}`:`H40V${lower}H${right}`
   const isBjt=model==='npn'||model==='pnp', isMos=model==='nmos'||model==='pmos'
   return <g stroke="#dbeafe" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" pointerEvents="none">
     {isBjt?<>
       <circle r="31" strokeOpacity=".8"/>
       <path d={`M${left} 0H-12 M-12 -23V23 M-12 -12L16 -20${upperLead} M-12 12L16 20${lowerLead}`}/>
       <path d={model==='npn'?'M5 12L16 20 3 21Z':'M-9 13L4 12 1 22Z'} fill="#7dd3fc" stroke="#7dd3fc"/>
     </>:isMos?<>
       <circle r="33" strokeOpacity=".8"/>
       <path d={`M${left} 0H-17 M-17 -26V26 M-6 -26V-13 M-6 -7V7 M-6 13V26 M-6 -20${upperLead} M-6 20${lowerLead} M-6 0H23V20`}/>
       <path d={model==='nmos'?'M-5 0L8 -6V6Z':'M20 0L7 -6V6Z'} fill="#7dd3fc" stroke="#7dd3fc"/>
     </>:<>
       <path d={`M${left} 0H-19 M-19 -18L19 0 -19 18Z M19 0H${right}`}/>
       <path d={model==='zener'?'M10 -18H19V18H28':model==='schottky'?'M11 -12V-18H19V18H27V12':'M19 -18V18'}/>
     </>}
   </g>
 }
 if(kind===12)return <g stroke="#dbeafe" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" pointerEvents="none">
   <path d="M-29 -35V35L36 0Z M-50 -20H-29 M-50 20H-29 M36 0H50 M0 -40V-19 M0 40V19"/>
   <path d="M-24 -20H-12 M-18 -26V-14 M-24 20H-12" stroke="#7dd3fc" strokeWidth="2.8"/>
 </g>

 return <g stroke="#dbeafe" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" pointerEvents="none">
 {kind===0&&<><path d="M-50 0H-20 M20 0H50 M-13 0h10m-5-5v10 M5 0h10"/><circle r="20"/></>}
 {kind===1&&<path d="M0 -40V-4 M-19 -4H19 M-12 4H12 M-5 12H5"/>}
 {kind===2&&<path d="M-50 0H-32 L-26 -10 -16 10 -6 -10 4 10 14 -10 24 10 32 0H50"/>}
 {kind===3&&<><path d="M-50 0H-7 M7 0H50"/><path d="M-7 -20V20 M7 -20V20" strokeWidth="3"/></>}
 {kind===4&&<path d="M-50 0H-30 a10 10 0 0 1 20 0 a10 10 0 0 1 20 0 a10 10 0 0 1 20 0 H50"/>}
 {kind===5&&<><path d="M-50 0H-24 M24 0H50"/><path d={value?.trim().toLowerCase()==='closed'?"M-20 0H20":"M-20 0L17 -21"}/><circle cx="-20" r="4" fill="#16273a"/><circle cx="20" r="4" fill="#16273a"/></>}
 {(kind===6||kind===7)&&<><path d="M-50 0H-16 M-16 -16L16 0 -16 16Z M16 -16V16 M16 0H50"/>{kind===7&&<path stroke="#fbbf24" d="M0 -21L15 -36 M8 -36H15V-29 M15 -18L30 -33 M23 -33H30V-26"/>}</>}
 {kind===13&&<><rect x="-35" y="-40" width="70" height="80" rx="2" fill="#16273a"/>{[-30,-10,10,30].map(y=><path key={y} d={`M-50 ${y}H-35 M35 ${y}H50`}/>)}<path d="M-8 -40Q0 -27 8 -40"/><text x="0" y="4" fontSize="13" textAnchor="middle" fill="#dbeafe" stroke="none">555</text></>}
 {kind===16&&<><circle r="24"/><path d="M-90 0H-24 M24 0H90 M-17 0Q-8.5 -20 0 0T17 0"/></>}
 {kind===14&&<>
   {/* IEC-style body distinguishes the potentiometer from the zigzag resistor.
       Keep the original 1/W/2 terminal coordinates for saved schematics. */}
   <path d="M-90 -10H-64V-17H-46 M46 -17H64V0H90" strokeWidth="2.5"/>
   <rect x="-46" y="-26" width="92" height="18" rx="1" fill="#16273a" strokeWidth="2.8"/>
   <path d="M-90 10H0V1" stroke="#7dd3fc" strokeWidth="3"/>
   <path d="M-7 2L0 -8 7 2Z" fill="#7dd3fc" stroke="#7dd3fc" strokeWidth="1.5"/>
   <g stroke="none" fill="#dbeafe" fontSize="12" fontWeight="600" textAnchor="middle"><text x="-77" y="-19">1</text><text x="-77" y="25" fill="#7dd3fc">W</text><text x="77" y="-10">2</text></g>
 </>}
 {kind>=14&&kind!==14&&kind!==16&&<><rect x={-bounds.w} y={-bounds.h} width={bounds.w*2} height={bounds.h*2} rx="5" fill="#16273a"/>{d.pins.map((p,i)=><g key={i}><path d={`M${p.x} ${p.y}H${Math.sign(p.x)*bounds.w}`}/><text x={Math.sign(p.x)*(bounds.w-5)} y={p.y+3} textAnchor={p.x<0?'start':'end'} fontSize="9" fill="#dbeafe" stroke="none">{p.name}</text></g>)}</>}
 </g>
}

// Library previews reuse the same electrical symbols; no independent artwork or pin geometry.
export function ComponentSymbolPreview({kind,value}:{kind:number;value?:string}){
 if(![0,1,2,3,4,5,6,7,12,14].includes(kind)&&!semiconductorModels[kind])return null
 const viewBox=kind===14?'-98 -34 196 67':kind===1?'-54 -46 108 66':kind>=17&&kind<=28?'-98 -43 196 86':'-62 -43 124 86'
 return <svg className="vl-library-symbol" viewBox={viewBox} aria-hidden="true" focusable="false"><SchematicSymbol kind={kind} value={value}/></svg>
}
