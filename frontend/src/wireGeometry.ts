export type Point = {x:number;y:number}
export function snapPoint(p:Point):Point{return {x:Math.max(0,Math.min(800,Math.round(p.x/10)*10)),y:Math.max(0,Math.min(500,Math.round(p.y/10)*10))}}
export function routePath(a:Point,points:Point[],b:Point):string{return [a,...points,b].map((p,i)=>`${i?'L':'M'}${p.x} ${p.y}`).join(' ')}
