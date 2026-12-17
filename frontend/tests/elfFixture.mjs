// Minimal synthetic ELF32/AVR for parser unit tests; not executable firmware.
export function elfFixture(sections=[{name:'.data',addr:0x800100,size:10,type:1},{name:'.bss',addr:0x80010a,size:20,type:8}]) {
 const entries=[{name:'.text',addr:0,size:2,type:1},...sections,{name:'.shstrtab',addr:0,type:3}];
 const names=new TextEncoder().encode('\0'+entries.map(s=>s.name).join('\0')+'\0');
 const off=52, count=entries.length+1, base=off+40*count;
 const bytes=new Uint8Array(base+names.length+entries.reduce((n,s)=>n+(s.type===1?s.size:0),0));
 const v=new DataView(bytes.buffer), w16=(p,n)=>v.setUint16(p,n,true), w32=(p,n)=>v.setUint32(p,n,true);
 bytes.set([127,69,76,70,1,1,1]);w16(16,2);w16(18,83);w32(20,1);w32(32,off);w16(40,52);w16(46,40);w16(48,count);w16(50,count-1);bytes.set(names,base);
 let name=1,pos=base+names.length;
 entries.forEach((s,i)=>{const p=off+(i+1)*40;w32(p,name);name+=s.name.length+1;w32(p+4,s.type);w32(p+8,s.type===3?0:2);w32(p+12,s.addr);w32(p+16,s.type===3?base:pos);w32(p+20,s.type===3?names.length:s.size);if(s.type===1)pos+=s.size;});return bytes;
}
