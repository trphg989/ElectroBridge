import type { Point } from './wireGeometry'
export type Endpoint = { id:number; pin:number }
export type Wire = { a:Endpoint; b:Endpoint; points:Point[] }
export const same=(a:Endpoint,b:Endpoint)=>a.id===b.id&&a.pin===b.pin
export function nearestSegment(path:Point[], q:Point){
 let best:{index:number;point:Point;distance:number}|null=null
 for(let i=0;i<path.length-1;i++){const a=path[i],b=path[i+1],dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;if(!len)continue;const t=Math.max(0,Math.min(1,((q.x-a.x)*dx+(q.y-a.y)*dy)/len));const point={x:a.x+t*dx,y:a.y+t*dy};const distance=Math.hypot(q.x-point.x,q.y-point.y);if(!best||distance<best.distance)best={index:i,point,distance}}
 return best
}
export function splitWire(w:Wire,index:number,j:Endpoint):[Wire,Wire]{return [{a:w.a,b:j,points:w.points.slice(0,index)},{a:j,b:w.b,points:w.points.slice(index)}]}
