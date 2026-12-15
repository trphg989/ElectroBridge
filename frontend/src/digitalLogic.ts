import {library,digitalModels,digitalInputKind,digitalProbeKind,isDigitalKind,clockKind,sequentialKinds} from './virtualLabLibrary'
import type {Design} from './workspaceProject'
export type Logic='0'|'1'|'X'|'Z'
export function gateValue(gate:string,a:Logic,b:Logic='X'):Logic{
 const x=a==='Z'?'X':a,y=b==='Z'?'X':b
 const not=(v:Logic):Logic=>v==='0'?'1':v==='1'?'0':'X'
 const and:Logic=x==='0'||y==='0'?'0':x==='1'&&y==='1'?'1':'X'
 const or:Logic=x==='1'||y==='1'?'1':x==='0'&&y==='0'?'0':'X'
 const xor:Logic=x==='X'||y==='X'?'X':x===y?'0':'1'
 switch(gate){case 'AND':return and;case 'NAND':return not(and);case 'OR':return or;case 'NOR':return not(or);case 'XOR':return xor;case 'XNOR':return not(xor);case 'NOT':return not(x);default:return 'X'}
}
export type DigitalResult={pins:Record<string,Logic>;wires:Logic[];issues:string[];probes:{id:number;value:Logic}[];outputs:{id:number;pin:string;value:Logic}[]}
export const logicColor=(v:Logic|undefined)=>v==='1'?'#4ade80':v==='0'?'#60a5fa':v==='X'?'#f87171':'#94a3b8'
export function solveDigital(d:Design,states:Record<string,Logic>={}):DigitalResult{
 if(!d.parts.length)throw Error('Add digital components first.')
 if(d.parts.some(p=>!isDigitalKind(p.kind)))throw Error('Digital mode supports logic inputs, probes and combinational gates only. Mixed analog/digital circuits are not supported.')
 const parent=new Map<string,string>(); const issues=new Set<string>(); const key=(id:number,pin:number)=>`${id}:${pin}`
 function add(k:string){if(parent.has(k))throw Error('Duplicate terminal');parent.set(k,k)}
 function root(k:string):string{const p=parent.get(k);if(p===undefined)throw Error('Invalid endpoint');if(p===k)return k;const r=root(p);parent.set(k,r);return r}
 for(const p of d.parts)library[p.kind].pins.forEach((_,i)=>add(key(p.id,i)))
 for(const j of d.junctions)add(key(j.id,0))
 for(const w of d.wires)parent.set(root(key(w.a.id,w.a.pin)),root(key(w.b.id,w.b.pin)))
 type Driver={deps:string[];eval:(v:Logic[])=>Logic;label:string}
 const drivers=new Map<string,Driver[]>();const outputs:{id:number;pin:string;net:string}[]=[]
 function drive(net:string,driver:Driver){drivers.set(net,[...(drivers.get(net)??[]),driver])}
 const probeNets:{id:number;net:string}[]=[]
 for(const p of d.parts){const def=library[p.kind];const net=(name:string)=>root(key(p.id,def.pins.findIndex(v=>v.name===name)));const label=`${def.prefix}${p.id}`
 if(p.kind===digitalInputKind){const v=p.value.trim();if(v!=='0'&&v!=='1')issues.add(`${label}: input must be 0 or 1.`);drive(net('Y'),{deps:[],eval:()=>v==='0'||v==='1'?v:'X',label});continue}
 if(p.kind===digitalProbeKind){probeNets.push({id:p.id,net:net('A')});continue}
 if(p.kind===clockKind){drive(net('Y'),{deps:[],eval:()=>states[`${p.id}:Y`]??'0',label});continue}
 if(sequentialKinds.has(p.kind)){for(const pin of def.pins.filter(p=>p.x>0)){const n=net(pin.name);outputs.push({id:p.id,pin:pin.name,net:n});drive(n,{deps:[],eval:()=>states[`${p.id}:${pin.name}`]??'X',label:`${label}.${pin.name}`})}continue}
 const gate=digitalModels[p.kind],ic=p.kind>=34&&p.kind<=38,channels=ic?(gate==='NOT'?6:4):1
 for(let i=1;i<=channels;i++){const pre=ic?String(i):'',out=pre+'Y';const deps=[net(pre+'A'),...(gate==='NOT'?[]:[net(pre+'B')]),...(ic?[net('VCC'),net('GND')]:[])];const n=net(out);outputs.push({id:p.id,pin:out,net:n});drive(n,{deps,label:`${label}.${out}`,eval:vs=>{if(ic&&(vs[vs.length-2]!=='1'||vs[vs.length-1]!=='0')){issues.add(`${label}: VCC must be 1 and GND 0.`);return 'X'}return gateValue(gate,vs[0],gate==='NOT'?'X':vs[1])}})}
 }
 const cache=new Map<string,Logic>(),visiting=new Set<string>()
 function read(n:string):Logic{const old=cache.get(n);if(old!==undefined)return old;if(visiting.has(n)){issues.add('Combinational feedback loop detected; affected logic is unknown.');throw Error('Combinational feedback loop detected. Sequential circuits are not supported.')}
 const ds=drivers.get(n)??[];if(!ds.length){cache.set(n,'Z');return 'Z'}
 visiting.add(n);const values=ds.map(d=>{const vs=d.deps.map(read);if(vs.includes('Z'))issues.add(`${d.label}: floating input.`);return d.eval(vs)});visiting.delete(n)
 let v=values[0];if(ds.length>1){issues.add(`Multiple drivers: ${ds.map(d=>d.label).join(', ')}. Net marked X.`);v='X'}cache.set(n,v);return v}
 const pins:Record<string,Logic>={};for(const k of parent.keys())pins[k]=read(root(k))
 const probes=probeNets.map(p=>{const value=read(p.net);if(value==='Z')issues.add(`P${p.id}: floating probe.`);return {id:p.id,value}})
 return {pins,wires:d.wires.map(w=>read(root(key(w.a.id,w.a.pin)))),issues:[...issues],probes,outputs:outputs.map(o=>({id:o.id,pin:o.pin,value:read(o.net)}))}
}
