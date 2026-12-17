import { readStaticSram } from './elfMemory.mjs';
export const LIMITS = Object.freeze({sourceBytes: 128000, hexChars: 500000, flashBytes: 32256, timeoutMs: 30000});
export function validateHex(hex) {
  if (typeof hex !== 'string' || hex.length > LIMITS.hexChars) throw Error('Invalid or oversized HEX');
  let base=0, eof=false; const used=new Map();
  for (const raw of hex.split(/\r?\n/)) {
    const line=raw.trim(); if(!line) continue;
    if(eof || !/^:(?:[0-9a-fA-F]{2}){5,}$/.test(line)) throw Error('Invalid HEX record');
    const r=line.slice(1).match(/../g).map(x=>parseInt(x,16));
    const [n,h,l,t]=r, a=h*256+l;
    if(r.length!==n+5 || (r.reduce((x,y)=>x+y,0)&255)!==0) throw Error('HEX checksum or length');
    if(t===0) {
      if(base+a+n>LIMITS.flashBytes) throw Error('Outside Uno application flash');
      for(let j=0;j<n;j++){const p=base+a+j,v=r[j+4];if(used.has(p)&&used.get(p)!==v) throw Error('Conflicting HEX data');used.set(p,v);}
    } else if(t===1&&n===0&&a===0) eof=true;
    else if((t===2||t===4)&&n===2&&a===0) base=(r[4]*256+r[5])*(t===2?16:65536);
    else if(!((t===3||t===5)&&n===4&&a===0)) throw Error('Unsupported HEX record');
  }
  if(!eof||!used.has(0)||!used.has(1)) throw Error('Missing EOF or reset vector');
  return used.size;
}
export function createCompiler(makeWorker, timeoutMs=LIMITS.timeoutMs) {
  let active=null, seq=0;
  function compile(source) {
    if(active) return Promise.reject(Error('Compiler busy'));
    if(typeof source!=='string'||!source.trim()||new TextEncoder().encode(source).length>LIMITS.sourceBytes) return Promise.reject(Error('Invalid or oversized source'));
    return new Promise((resolve,reject)=>{
      let worker,timer,settled=false; const id=++seq;
      const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);active=null;if(worker){try{worker.terminate()}catch{}};if(error)reject(error);else resolve(result);};
      active={cancel:()=>finish(Error('Compilation cancelled'))};
      try {
        worker=makeWorker();
        worker.onmessage=({data})=>{
          if(settled)return;
          if(!data||data.id!==id)return finish(Error('Invalid worker response'));
          if(data.ok!==true)return finish(Error(String(data.error?.message||'Compilation failed').slice(0,24000)));
          try {
            const r=data.result;
            if(!r||r.fitsTarget!==true||!Number.isInteger(r.flashBytes)||r.flashBytes<1||r.flashBytes>LIMITS.flashBytes||r.target?.mcu!=='atmega328p')throw Error('Invalid target or flash overflow');
            const bytes=validateHex(r.hex);
            if(bytes!==r.flashBytes)throw Error('Firmware validation mismatch');
            const sram=readStaticSram(r.elf);
            finish(null,{hex:r.hex,flashBytes:r.flashBytes,validatedHexBytes:bytes,sram});
          }catch(e){finish(e)}
        };
        worker.onerror=()=>finish(Error('Compiler worker failed'));
        worker.onmessageerror=()=>finish(Error('Compiler message failed'));
        timer=setTimeout(()=>finish(Error('Compilation timed out')),timeoutMs);
        worker.postMessage({id,source,sensors:[]});
      }catch(e){finish(e)}
    });
  }
  return {compile,cancel:()=>active?.cancel()};
}
