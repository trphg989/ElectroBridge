/* Local PCBKit AVR compiler adapter. Classic, per-job worker. */
'use strict';
const ROOT = '/__eb_wasm/';
const TARGET = {mcu:'atmega328p',board:'arduino:avr:uno',appFlashBytes:32256};
const core='/sysroot/arduino/cores/arduino', variant='/sysroot/arduino/variants/standard';
const lib='/sysroot/avr/lib/avr5', gcc='/sysroot/libgcc/avr5', arduino='/sysroot/arduino/lib/atmega328p';
const script='/sysroot/avr/lib/ldscripts/avr5.x';
const src='/work/Sketch.cpp', asm='/work/Sketch.s', obj='/work/Sketch.o', elf='/work/Sketch.elf', hex='/work/Sketch.hex';
function parseSdk(bytes){
  if(bytes.length<12 || new TextDecoder().decode(bytes.subarray(0,8))!=='PCBSDK01')throw Error('Invalid SDK magic');
  const size=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(8,true), base=12+size;
  if(!size||size>4*1024*1024||base>bytes.length)throw Error('Invalid SDK index length');
  const entries=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(12,base)));
  if(!Array.isArray(entries)||entries.length>20000)throw Error('Invalid SDK index');
  const files=new Map();
  for(const e of entries){
    if(typeof e.path!=='string'||!e.path.startsWith('/sysroot/')||e.path.includes('\\')||e.path.split('/').slice(1).some(x=>!x||x==='.'||x==='..')||files.has(e.path)||!Number.isSafeInteger(e.offset)||!Number.isSafeInteger(e.length)||e.offset<0||e.length<0||e.offset+e.length>bytes.length-base)throw Error('Invalid SDK entry');
    files.set(e.path,bytes.subarray(base+e.offset,base+e.offset+e.length));
  }
  return files;
}
async function getBytes(name){const res=await fetch(ROOT+name);if(!res.ok)throw Error('PCBKit asset unavailable: '+name);return new Uint8Array(await res.arrayBuffer());}
function put(fs,p,b){fs.mkdirTree(p.slice(0,p.lastIndexOf('/'))||'/');fs.writeFile(p,b);}
async function runTool(name,args,inputs,outputs,wasm){
  // GCC uses createModule; the single-file binutils use Emscripten's default Module.
  const prev=self.Module, prevCreate=self.createModule;
  importScripts(ROOT+name+'.js');
  const factory=name==='cc1plus' ? self.createModule : self.Module;
  if(typeof factory!=='function'||(name==='cc1plus'?factory===prevCreate:factory===prev))throw Error('PCBKit module unavailable: '+name);
  let status=0, finished=false, errorText='';
  function log(s){errorText=(errorText+'['+name+'] '+String(s)+'\n').slice(-20000);}
  const opts={arguments:args,noInitialRun:false,noExitRuntime:true,locateFile:n=>new URL(ROOT+n,self.location.href).href,
    print:()=>{},printErr:log,preRun:[m=>{if(!m?.FS)throw Error('Compiler FS unavailable');for(const [p,b] of inputs)put(m.FS,p,b);}],
    postRun:[()=>{finished=true;}],onExit:s=>{status=s;},quit:(s,e)=>{status=s;if(s!==0)throw e||Error(name+' exit '+s);}};
  if(wasm)opts.wasmBinary=wasm;
  let m;
  try{m=await factory(opts);}catch(e){throw Error(errorText||String(e));}
  if(!finished||status!==0||/\b(?:fatal error|error):|undefined reference|region .* overflowed/i.test(errorText))throw Error(errorText||name+' failed: exit='+status);
  const result=new Map();
  for(const p of outputs){const b=m.FS.readFile(p);if(!b.length)throw Error(name+' empty output');result.set(p,new Uint8Array(b));}
  return result;
}
async function compile(source){
  const [sdkBytes,wasm]=await Promise.all([getBytes('sdk.bin'),getBytes('cc1plus.wasm')]);
  const sdk=parseSdk(sdkBytes);
  const must=p=>{if(!sdk.has(p))throw Error('Missing SDK path: '+p);return sdk.get(p);};
  // Keep the first browser milestone identical to the proven core-only smoke test.
  for(const p of [core+'/Arduino.h',variant+'/pins_arduino.h',lib+'/crtatmega328p.o',lib+'/libc.a',lib+'/libm.a',gcc+'/libgcc.a',arduino+'/libcore.a',script])must(p);
  const headers=new Map([...sdk].filter(([p])=>p.startsWith('/sysroot/gcc-include/')||p.startsWith('/sysroot/avr/include/')||p.startsWith(core+'/')||p.startsWith(variant+'/')));
  headers.set(src,new TextEncoder().encode(source));
  const a=await runTool('cc1plus',['-quiet','-mmcu=avr5','-mn-flash=1','-mno-skip-bug','-mrodata-in-ram','-D__AVR_ATmega328P__','-D__AVR_DEVICE_NAME__=atmega328p','-DF_CPU=16000000L','-DARDUINO=10819','-DARDUINO_AVR_UNO','-DARDUINO_ARCH_AVR','-isystem','/sysroot/gcc-include','-isystem','/sysroot/avr/include','-I',core,'-I',variant,'-Os','-std=gnu++11','-fpermissive','-fno-exceptions','-fno-threadsafe-statics','-ffunction-sections','-fdata-sections',src,'-o',asm],headers,[asm],wasm);
  const o=await runTool('avr-as',['-mmcu=atmega328p','-o',obj,asm],a,[obj]);
  const link=new Map([...sdk].filter(([p])=>p.startsWith('/sysroot/avr/lib/ldscripts/')||(p.startsWith(lib+'/')&&!p.slice(lib.length+1).includes('/'))||p===gcc+'/libgcc.a'||p===arduino+'/libcore.a'));
  link.set(obj,o.get(obj));
  const group=[arduino+'/libcore.a',lib+'/libm.a',lib+'/libc.a',gcc+'/libgcc.a'];
  if(sdk.has(lib+'/libatmega328p.a'))group.push(lib+'/libatmega328p.a');
  let e;
  try{e=await runTool('avr-ld',['-m','avr5','--defsym=__TEXT_REGION_LENGTH__=32768','--defsym=__DATA_REGION_ORIGIN__=0x800100','--defsym=__DATA_REGION_LENGTH__=2048','-Tdata=0x800100','-T',script,'--gc-sections','-o',elf,lib+'/crtatmega328p.o',obj,'--start-group',...group,'--end-group'],link,[elf]);}
  catch(err){const msg=String(err);if(/region\s+[`'“"]?data\b|\.bss.*not within region.*data|\.data.*not within region.*data/i.test(msg))throw Error('Static SRAM overflow: '+msg);throw err;}
  const h=await runTool('objcopy',['-O','ihex','-R','.eeprom','-R','.fuse','-R','.lock','-R','.signature','-R','.user_signatures',elf,hex],e,[hex]);
  const text=new TextDecoder().decode(h.get(hex));
  let flashBytes=0;
  for(const line of text.split(/\r?\n/))if(line.startsWith(':')&&line.slice(7,9)==='00')flashBytes+=parseInt(line.slice(1,3),16);
  return {hex:text,elf:e.get(elf),flashBytes,fitsTarget:flashBytes>0&&flashBytes<=TARGET.appFlashBytes,target:TARGET};
}
let busy=false;
self.onmessage=async({data})=>{
  const id=data?.id;
  if(busy){self.postMessage({id,ok:false,error:{message:'Compiler busy'}});return;}
  busy=true;
  try{if(typeof data?.source!=='string'||!data.source.trim()||new TextEncoder().encode(data.source).length>128000)throw Error('Invalid or oversized source');const result=await compile(data.source);self.postMessage({id,ok:true,result},[result.elf.buffer]);}
  catch(e){self.postMessage({id,ok:false,error:{message:String(e?.message||e).slice(0,24000)}});}
};
