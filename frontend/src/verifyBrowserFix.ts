import type { FixVerification } from './verifyAiFix'
import { parseIntelHex } from './arduinoHex'

type Compiler = {compile:(source:string)=>Promise<{success:boolean;hex:string;diagnostics:string}>;cancel:()=>void}
export async function verifyBrowserFix(source:string,signal:AbortSignal,make:()=>Compiler):Promise<FixVerification>{
 if(!source.trim()||source.length>32000||source.includes('\0'))return {status:'failed',detail:'Invalid proposed sketch.'}
 if(signal.aborted)return {status:'unavailable',detail:'Verification cancelled.'}
 let compiler:Compiler|undefined
 const cancel=()=>compiler?.cancel()
 try{
  compiler=make();signal.addEventListener('abort',cancel,{once:true})
  const result=await compiler.compile(source)
  if(signal.aborted)return {status:'unavailable',detail:'Verification cancelled.'}
  if(!result.success||!result.hex||result.hex.length>500000)throw Error('Invalid compiler result')
  parseIntelHex(result.hex)
  return {status:'verified',detail:'Browser WASM: proposed sketch compiled successfully. Circuit behavior is not verified. ' + result.diagnostics}
 }catch(e){
  const detail=String(e).slice(0,24000)
  if(signal.aborted)return {status:'unavailable',detail:'Verification cancelled.'}
  // The upstream worker reports syntax errors and infrastructure errors through the same channel.
  // Only an explicit compiler diagnostic is treated as a rejected sketch.
  return {status:/\[cc1plus\].*error:|Static SRAM overflow/i.test(detail)?'failed':'unavailable',detail}
 }finally{signal.removeEventListener('abort',cancel);compiler?.cancel()}
}
