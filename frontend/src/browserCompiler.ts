import { createCompiler, validateHex } from './browserCompilerGuard.mjs'
declare const __EB_PCBKIT_PROD__: boolean
export const browserCompilerEnabled = import.meta.env.DEV || __EB_PCBKIT_PROD__
export function makeBrowserCompiler(){
 const guard=createCompiler(()=>new Worker('/__eb_wasm/worker.js'))
 return {
  cancel:guard.cancel,
  async compile(source:string){
   if(!browserCompilerEnabled)throw Error('Browser compiler is not enabled in this build.')
   // Arduino header injection only; this is C++, not the full Arduino .ino preprocessor.
   const result=await guard.compile('#include <Arduino.h>\n#line 1 "Sketch.ino"\n'+source)
   if(validateHex(result.hex)!==result.validatedHexBytes)throw Error('Firmware validation mismatch')
   return {success:true,hex:result.hex,diagnostics:`Browser WASM: validated ${result.validatedHexBytes} flash bytes. Static SRAM: ${result.sram.used}/${result.sram.limit} bytes (${result.sram.remaining} remaining; ${result.sram.warning}). Runtime stack/heap not verified. PCBKit AVR-GCC 15.2.0; AVR core 1.8.8 (Nano 16 MHz archive; Uno pin header).`}
  }
 }
}
