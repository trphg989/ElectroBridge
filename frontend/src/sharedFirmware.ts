import { parseIntelHex } from './arduinoHex'
import { getSketch, subscribeSketch } from './sharedSketch'
export type SharedFirmware = Readonly<{source:string;hex:string;board:'uno'}>
let current:SharedFirmware|null=null
let compiling=false
export function acquireCompile(){if(compiling)return false;compiling=true;return true}
export function releaseCompile(){compiling=false}
const listeners=new Set<()=>void>()
export const getSharedFirmware=()=>current
export function subscribeFirmware(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener)}}
function notify(){listeners.forEach(fn=>fn())}
export function invalidateSharedFirmware(){if(current){current=null;notify()}}
subscribeSketch(invalidateSharedFirmware)
export function publishFirmware(source:string,hex:string){
 if(source!==getSketch())throw Error('Sketch changed; compile again.')
 if(typeof hex!=='string'||hex.length>500000)throw Error('Invalid firmware size.')
 parseIntelHex(hex)
 current=Object.freeze({source,hex,board:'uno'});notify()
}
