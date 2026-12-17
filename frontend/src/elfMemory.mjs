// AVR ELF32 little-endian executable; static SRAM only, not runtime stack/heap.
export const SRAM_LIMIT = 2048;
const START = 0x800100, END = START + SRAM_LIMIT;
export function readStaticSram(elf) {
  const invalid = () => { throw Error('Invalid AVR ELF memory evidence'); };
  if (!(elf instanceof Uint8Array) || elf.byteLength < 52 || elf.byteLength > 8*1024*1024) invalid();
  const v = new DataView(elf.buffer, elf.byteOffset, elf.byteLength);
  const u16 = p => v.getUint16(p,true), u32 = p => v.getUint32(p,true);
  if (u32(0)!==0x464c457f || elf[4]!==1 || elf[5]!==1 || elf[6]!==1 || u16(16)!==2 || u16(18)!==83 || u32(20)!==1 || u16(40)!==52) invalid();
  const off=u32(32), stride=u16(46), count=u16(48), names=u16(50);
  if (stride!==40 || count<2 || names===0 || names>=count || off<52 || off+count*stride>elf.length) invalid();
  const str=off+names*stride, base=u32(str+16), length=u32(str+20);
  if(u32(str+4)!==3 || !length || base+length>elf.length || elf[base]!==0) invalid();
  function name(n){if(n>=length)invalid();let end=n;while(end<length && elf[base+end]!==0)end++;if(end===length)invalid();return new TextDecoder().decode(elf.subarray(base+n,base+end));}
  const sections=[]; let text=false, high=START;
  for(let i=1;i<count;i++){
    const p=off+i*stride, n=name(u32(p)), type=u32(p+4), flags=u32(p+8), addr=u32(p+12), pos=u32(p+16), size=u32(p+20);
    if(type!==8 && pos+size>elf.length)invalid();
    if(n==='.text' && (flags&2) && size && addr===0 && type===1)text=true;
    if(!size)continue;
    const named=['.data','.bss','.noinit'].includes(n);
    if(!named && (!(flags&2) || addr<0x800000 || addr>=0x810000))continue;
    if(!(flags&2) || addr<START || addr+size>END)throw Error('Static SRAM overflow or invalid SRAM address');
    if(type!==1 && type!==8)invalid();
    if(sections.some(s=>addr<s.end && addr+size>s.start))invalid();
    sections.push({start:addr,end:addr+size});high=Math.max(high,addr+size);
  }
  if(!text)invalid();
  const used=high-START; // Includes alignment gaps; conservative static footprint.
  return {used,limit:SRAM_LIMIT,remaining:SRAM_LIMIT-used,warning:used>=SRAM_LIMIT*0.9?'critical':used>=SRAM_LIMIT*0.7?'warning':'normal'};
}
