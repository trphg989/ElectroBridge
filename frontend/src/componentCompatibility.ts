export type Family = 'rectifier' | 'resistor'
export type Field = { key: string; label: string; rule: 'minimum' | 'maximum' | 'equal' }
export const fields: Record<Family, Field[]> = {
  rectifier: [
    {key:'voltage',label:'Repetitive reverse voltage VRRM (V)',rule:'minimum'},
    {key:'current',label:'Average forward current IF(AV) (A)',rule:'minimum'},
    {key:'surge',label:'Surge current IFSM (A)',rule:'minimum'},
    {key:'vf',label:'Maximum forward voltage at same test current (V)',rule:'maximum'},
    {key:'trr',label:'Maximum reverse recovery time (ns)',rule:'maximum'},
    {key:'temp',label:'Maximum junction temperature (°C)',rule:'minimum'},
  ],
  resistor: [
    {key:'resistance',label:'Nominal resistance (Ω)',rule:'equal'},
    {key:'tolerance',label:'Tolerance (%)',rule:'maximum'},
    {key:'power',label:'Rated power at same conditions (W)',rule:'minimum'},
    {key:'voltage',label:'Maximum working voltage (V)',rule:'minimum'},
    {key:'temp',label:'Maximum operating temperature (°C)',rule:'minimum'},
    {key:'tcr',label:'Maximum absolute temperature coefficient (ppm/°C)',rule:'maximum'},
  ],
}
export type Part = { name:string; manufacturer:string; package:string; pins:string; source:string; values:Record<string,string> }
export const emptyPart = ():Part => ({name:'',manufacturer:'',package:'',pins:'',source:'',values:{}})
export type Check = { label:string; original:string; candidate:string; status:'pass'|'fail'|'unknown' }
const norm=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ')
function numeric(s:string|undefined):number|null {
  if (!s?.trim() || !/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s.trim())) return null
  const n=Number(s); return Number.isFinite(n)&&n>0?n:null
}
export function compare(family:Family,a:Part,b:Part,conditions:boolean) {
  const checks:Check[]=fields[family].map(f=>{
    const x=numeric(a.values[f.key]),y=numeric(b.values[f.key]);
    const ok=x!==null&&y!==null&&(f.rule==='minimum'?y>=x:f.rule==='maximum'?y<=x:y===x)
    return {label:f.label,original:a.values[f.key]||'—',candidate:b.values[f.key]||'—',status:x===null||y===null?'unknown':ok?'pass':'fail'}
  })
  for(const [key,label] of [['package','Package / footprint'],['pins','Pin mapping / polarity']] as const){
    const x=norm(a[key]),y=norm(b[key]); checks.push({label,original:a[key]||'—',candidate:b[key]||'—',status:!x||!y?'unknown':x===y?'pass':'fail'})
  }
  const evidence=Boolean(a.name.trim()&&b.name.trim()&&a.manufacturer.trim()&&b.manufacturer.trim()&&a.source.trim()&&b.source.trim()&&conditions)
  return {checks,status:checks.some(c=>c.status==='fail')?'mismatch':!evidence||checks.some(c=>c.status==='unknown')?'incomplete':'candidate',evidence} as const
}
