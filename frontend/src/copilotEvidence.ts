import { library } from './virtualLabLibrary'
import type { Design } from './workspaceProject'
export function namedCircuit(design:Design) {
 const parts=design.parts.map(({id,kind,value})=>({id,kind,value,model:library[kind]?.name,ref:`${library[kind]?.prefix??'P'}${id}`,terminals:library[kind]?.pins.map(p=>p.name)??[]}))
 const endpoint=(e:{id:number;pin:number})=>{const p=parts.find(p=>p.id===e.id);return {...e,ref:p?.ref??`junction ${e.id}`,terminal:p?.terminals[e.pin]??String(e.pin)}}
 return {parts,wires:design.wires.map(({a,b})=>({a:endpoint(a),b:endpoint(b)}))}
}

// A narrow static hint, not a C++ parser or electrical continuity check.
export function unwiredOutputTerminals(source:string, context:unknown):{id:number;terminal:string}[] {
 if(!context||typeof context!=='object')return []
 const ctx=context as ReturnType<typeof namedCircuit>
 if(!Array.isArray(ctx.parts)||!Array.isArray(ctx.wires))return []
 const boards=ctx.parts.filter(p=>p.kind===41)
 if(boards.length!==1)return []
 const board=boards[0]
 const code=source.replace(/\/\*[\s\S]*?\*\//g,' ').replace(/\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,' ')
 const pins=new Set(Array.from(code.matchAll(/\b(?:digitalWrite|analogWrite)\s*\(\s*(\d+)\s*,/g),m=>Number(m[1])))
 return [...pins].filter(n=>n>=0&&n<=13&&board.terminals.includes(`D${n}`)&&!ctx.wires.some(w=>[w.a,w.b].some(e=>e.id===board.id&&e.terminal===`D${n}`))).map(n=>({id:board.id,terminal:`D${n}`}))
}

export function unwiredLiteralOutputs(source:string,context:unknown):string[] {
 return unwiredOutputTerminals(source,context).map(({terminal})=>`Sketch references ${terminal} in a literal write, but no wire is attached to that header terminal. Check the intended GPIO; an unwired output can also be intentional.`)
}
export function circuitRepairSignature(context:unknown):string {
 const c=context as {parts?:unknown;wires?:unknown;junctions?:unknown}|undefined
 return JSON.stringify([c?.parts??null,c?.wires??null,c?.junctions??null])
}
