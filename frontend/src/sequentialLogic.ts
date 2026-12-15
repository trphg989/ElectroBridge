import {library,clockKind,dffKind,jkKind,counterKind,sequentialKinds} from './virtualLabLibrary'
import {solveDigital,gateValue} from './digitalLogic'
import type {Logic,DigitalResult} from './digitalLogic'
import type {Design} from './workspaceProject'
export type State={tick:number;bits:Record<string,Logic>;shift:Record<number,Logic[]>;last:Record<string,Logic>;history:{tick:number;result:DigitalResult}[]}
export const initialState=():State=>({tick:0,bits:{},shift:{},last:{},history:[]})
export const topology=(d:Design)=>JSON.stringify([d.parts.map(p=>[p.id,p.kind]),d.wires.map(w=>[w.a,w.b]),d.junctions.map(j=>j.id)])
const inv=(x:Logic)=>gateValue('NOT',x)
export function resetSequence(d:Design):State{const s=initialState();for(const p of d.parts){if(p.kind===clockKind)s.bits[`${p.id}:Y`]='0';if(sequentialKinds.has(p.kind)){for(const pin of library[p.kind].pins.filter(x=>x.x>0))s.bits[`${p.id}:${pin.name}`]=pin.name==='QN'||(p.kind===40&&['Q0','CARRY'].includes(pin.name))?'1':'0';if(p.kind===39)s.shift[p.id]=Array<Logic>(8).fill('0')}}return s}
export function stepSequence(d:Design,s:State):State{
 const bits={...s.bits},shift={...s.shift},last={...s.last};for(const p of d.parts)if(p.kind===clockKind)bits[`${p.id}:Y`]=inv(bits[`${p.id}:Y`]??'0')
 const before=solveDigital(d,bits),issues:string[]=[];
 for(const p of d.parts.filter(p=>sequentialKinds.has(p.kind))){const k=p.kind,id=p.id,def=library[k];const get=(n:string)=>before.pins[`${id}:${def.pins.findIndex(x=>x.name===n)}`]??'Z';const out=(n:string,v:Logic)=>{bits[`${id}:${n}`]=v};const old=(n:string)=>s.bits[`${id}:${n}`]??'X';const edge=(n:string)=>{const v=get(n),key=`${id}:${n}`,prev=s.last[key]??'0';last[key]=v;return prev==='0'&&v==='1'};const valid=(v:Logic)=>v==='0'||v==='1';const clock=k===39?'SRCLK':'CLK';const rise=edge(clock),latch=k===39?edge('RCLK'):false;const powered=k===39?get('VCC')==='1'&&get('GND')==='0':k===40?get('VDD')==='1'&&get('VSS')==='0':true;
 if(!powered||!valid(get(clock))||(k===39&&!valid(get('RCLK')))){for(const pin of def.pins.filter(x=>x.x>0))out(pin.name,'X');if(k===39)shift[id]=Array<Logic>(8).fill('X');issues.push(`U${id}: invalid clock or supply.`);continue}
 if(k===39){let a=[...(s.shift[id]??Array<Logic>(8).fill('X'))];const clear=get('SRCLR'),oe=get('OE');if(clear==='0')a=Array<Logic>(8).fill('0');else if(clear!=='1')a=Array<Logic>(8).fill('X');else if(rise)a=[valid(get('SER'))?get('SER'):'X',...a.slice(0,7)];shift[id]=a;out('QH′',a[7]);for(let i=0;i<8;i++){const key=`${id}:latch${i}`;if(latch)bits[key]=(s.shift[id]??Array<Logic>(8).fill('0'))[i];out(`Q${i}`,oe==='1'?'Z':oe==='0'?(bits[key]??'0'):'X')}continue}
 const reset=get('RESET');if(k===dffKind||k===jkKind){let q=old('Q');if(reset==='1')q='0';else if(reset!=='0')q='X';else if(rise){if(k===dffKind)q=valid(get('D'))?get('D'):'X';else{const j=get('J'),kk=get('K');q=!valid(j)||!valid(kk)?'X':j==='0'&&kk==='0'?q:j==='1'&&kk==='1'?inv(q):j}}out('Q',q);out('QN',inv(q));continue}
 const n=k===counterKind?4:10;const oldBits=Array.from({length:n},(_,i)=>old(`Q${i}`));let count=oldBits.every(valid)?k===counterKind?oldBits.reduce((a,b,i)=>a+(b==='1'?2**i:0),0):oldBits.filter(v=>v==='1').length===1?oldBits.indexOf('1'):-1:-1;const en=get(k===counterKind?'EN':'CLK INHIBIT');if(reset==='1')count=0;else if(reset!=='0')count=-1;else if(rise){if(!valid(en))count=-1;else if(count>=0&&en===(k===counterKind?'1':'0'))count=(count+1)%(k===counterKind?16:10)}for(let i=0;i<n;i++)out(`Q${i}`,count<0?'X':(k===counterKind?!!(count&(1<<i)):count===i)?'1':'0');if(k===40)out('CARRY',count<0?'X':count<5?'1':'0');
 }
 const result=solveDigital(d,bits);result.issues.push(...issues);return {tick:s.tick+1,bits,shift,last,history:[...s.history,{tick:s.tick+1,result}].slice(-128)}
}
