export const SERIAL_LIMIT=16384
export const RX_LIMIT=1024
export type PlotPoint={cycle:number;value:number}
export class SerialBuffer {
 text=''; pending:number[]=[]; points:PlotPoint[]=[]; private line=''; private overflow=false
 push(byte:number,cycle:number){
  const ch=String.fromCharCode(byte&255);this.text=(this.text+ch).slice(-SERIAL_LIMIT)
  if(ch==='\n'){const line=this.line.trim();if(!this.overflow&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(line)){const value=Number(line);if(Number.isFinite(value)){this.points.push({cycle,value});if(this.points.length>256)this.points.shift()}}this.line='';this.overflow=false}
  else if(this.line.length<256)this.line+=ch;else this.overflow=true
 }
 enqueue(text:string){const bytes=Array.from(text,c=>c.charCodeAt(0));if(bytes.some(b=>b>127))throw new Error('ASCII input only');if(bytes.length+this.pending.length>RX_LIMIT)throw new Error('Receive queue full');this.pending.push(...bytes)}
 clear(){this.text='';this.points=[];this.line='';this.overflow=false}
}
