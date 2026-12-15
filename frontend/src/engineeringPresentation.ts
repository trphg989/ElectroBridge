import type {Finding} from './engineeringInspector'
/** Presentation priority, not a verified device rating or safety certification. */
export function critical(f:Finding){return f.severity==='error'||f.code==='led-direct'}
export function warningLevel(findings:Finding[],id:number){const list=findings.filter(f=>f.partId===id&&f.severity!=='info');return list.some(critical)?'critical':list.length?'warning':undefined}
/** Normalize Gemini's TeX delimiters outside fenced and inline code. */
export function normalizeEngineeringMath(text:string):string{
 return text.split(/(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`+[^`\n]*`+)/g).map((chunk,i)=>i%2?chunk:chunk.replace(/\\\[([\s\S]*?)\\\]/g,(_,body:string)=>'\n\n$$\n'+body.trim()+'\n$$\n\n').replace(/\\\(([^\n]*?)\\\)/g,(_,body:string)=>'$'+body+'$')).join('')
}
