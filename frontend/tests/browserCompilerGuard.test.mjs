import {elfFixture} from './elfFixture.mjs';
import {test} from 'node:test';import assert from 'node:assert/strict';import {createCompiler,validateHex} from '../src/browserCompilerGuard.mjs';
const hex=':020000000000FE\n:00000001FF';
function mock(mode='ok',ms=30){let w;const c=createCompiler(()=>w={terminated:0,terminate(){this.terminated++},postMessage({id}){if(mode==='hang')return;queueMicrotask(()=>this.onmessage({data:{id:mode==='id'?id+1:id,ok:mode!=='error',error:{message:'syntax'},result:{elf:mode==='missingElf'?undefined:mode==='sramOverflow'?elfFixture([{name:'.bss',addr:0x800100,size:2049,type:8}]):elfFixture(),hex:mode==='bad'?hex.replace('FE','FF'):hex,flashBytes:mode==='overflow'?32257:2,fitsTarget:true,target:{mcu:'atmega328p'}}}}))}},ms);return {c,w:()=>w}}
test('valid HEX',()=>assert.equal(validateHex(hex),2));
test('bad checksum',()=>assert.throws(()=>validateHex(hex.replace('FE','FF'))));
test('missing EOF',()=>assert.throws(()=>validateHex(hex.split('\n')[0])));
test('bootloader address rejected',()=>assert.throws(()=>validateHex(hex.replace(':00000001FF',':027E0000000080\n:00000001FF')),/outside/i));
test('valid worker',async()=>{const {c,w}=mock();const r=await c.compile('x');assert.equal(r.hex,hex);assert.equal(r.sram.used,30);assert.equal(w().terminated,1)});
for(const mode of ['error','bad','overflow','id','hang','missingElf','sramOverflow'])test(mode,async()=>{const {c,w}=mock(mode);await assert.rejects(c.compile('x'));assert.equal(w().terminated,1)});
test('cancel and restart',async()=>{const {c,w}=mock('hang');const p=c.compile('x');c.cancel();await assert.rejects(p,/cancelled/);assert.equal(w().terminated,1);const q=c.compile('x');c.cancel();await assert.rejects(q)});
test('busy',async()=>{const {c}=mock('hang');const p=c.compile('x');await assert.rejects(c.compile('y'),/busy/);c.cancel();await assert.rejects(p)});
test('source limit',async()=>{const {c,w}=mock();await assert.rejects(c.compile('a'.repeat(128001)));assert.equal(w(),undefined)});
