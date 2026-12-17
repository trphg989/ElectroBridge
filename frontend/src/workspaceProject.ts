import { validateSketch } from './sharedSketch'
import { library, symbolBounds } from './virtualLabLibrary'
import type { Wire, Endpoint } from './junctionGeometry'
import type { Point } from './wireGeometry'
export type Part = {id:number;kind:number;x:number;y:number;rotation:number;value:string}
export type Junction = Point & {id:number}
export type Design = {parts:Part[];wires:Wire[];junctions:Junction[]}
export type View = {x:number;y:number;zoom:number}
export const defaultView:View={x:0,y:0,zoom:1}
export const storageKey='electrobridge.v2.schematic.v1'
export function encode(design:Design){return JSON.stringify({format:'electrobridge-schematic',version:1,...design},null,2)}
export function decode(text:string):Design {
 if(text.length>2000000)throw Error('Project exceeds size limit.')
 const d=JSON.parse(text); const fail=()=>{throw Error('Invalid or unsupported schematic file.')}
 if(!d||d.format!=='electrobridge-schematic'||d.version!==1||!Array.isArray(d.parts)||!Array.isArray(d.wires)||!Array.isArray(d.junctions)||d.parts.length>50||d.wires.length>150||d.junctions.length>100)fail()
 const ids=new Map<number,number>();const point=(p:Point)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=100000&&Math.abs(p.y)<=100000
 const parts:Part[]=d.parts.map((p:Part)=>{if(!point(p)||!Number.isSafeInteger(p.id)||p.id<=0||p.id>1000000000||ids.has(p.id)||!Number.isInteger(p.kind)||!library[p.kind]||![0,90,180,270].includes(p.rotation)||typeof p.value!=='string'||p.value.length>80)fail();ids.set(p.id,library[p.kind].pins.length);return {id:p.id,kind:p.kind,x:p.x,y:p.y,rotation:p.rotation,value:p.value}})
 const junctions:Junction[]=d.junctions.map((j:Junction)=>{if(!point(j)||!Number.isSafeInteger(j.id)||j.id>=0||j.id< -1000000000||ids.has(j.id))fail();ids.set(j.id,1);return {id:j.id,x:j.x,y:j.y}})
 const endpoint=(e:Endpoint):Endpoint=>{if(!e||!ids.has(e.id)||!Number.isInteger(e.pin)||e.pin<0||e.pin>=ids.get(e.id)!)fail();return {id:e.id,pin:e.pin}}
 const wires:Wire[]=d.wires.map((w:Wire)=>{if(!w||!Array.isArray(w.points)||w.points.length>100||!w.points.every(point))fail();const a=endpoint(w.a),b=endpoint(w.b);if(a.id===b.id&&a.pin===b.pin)fail();return {a,b,points:w.points.map(p=>({x:p.x,y:p.y}))}})
 return {parts,wires,junctions}
}
export function fitView(d:Design):View{const pts=[...d.parts.flatMap(p=>{const b=symbolBounds(p.kind),r=Math.max(100,b.w+25,b.h+25);return [{x:p.x-r,y:p.y-r},{x:p.x+r,y:p.y+r}]}),...d.junctions,...d.wires.flatMap(w=>w.points)];if(!pts.length)return defaultView;const minX=Math.min(...pts.map(p=>p.x))-25,maxX=Math.max(...pts.map(p=>p.x))+25,minY=Math.min(...pts.map(p=>p.y))-25,maxY=Math.max(...pts.map(p=>p.y))+25;const zoom=Math.min(2,800/(maxX-minX),500/(maxY-minY));return {zoom,x:(minX+maxX-800/zoom)/2,y:(minY+maxY-500/zoom)/2}}
export function zoomView(v:View,factor:number):View{const zoom=Math.max(.05,Math.min(4,v.zoom*factor));return {zoom,x:v.x+400/v.zoom-400/zoom,y:v.y+250/v.zoom-250/zoom}}

// Version 2 is an explicit bundle; legacy v1 schematic import remains supported.
export function encodeProject(design:Design, sketch:string){return JSON.stringify({format:'electrobridge-project',version:2,schematic:JSON.parse(encode(design)),arduino:{board:'uno',source:validateSketch(sketch)}},null,2)}
export function decodeProject(text:string):{design:Design;sketch:string|null}{
 if(text.length>2000000)throw Error('Project exceeds size limit.')
 const value=JSON.parse(text)
 if(value?.format==='electrobridge-schematic')return {design:decode(text),sketch:null}
 if(value?.format!=='electrobridge-project'||value.version!==2||value.arduino?.board!=='uno'||!value.schematic)throw Error('Invalid or unsupported project file.')
 return {design:decode(JSON.stringify(value.schematic)),sketch:validateSketch(value.arduino.source)}
}
