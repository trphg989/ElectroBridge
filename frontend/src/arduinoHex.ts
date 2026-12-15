export const FLASH_BYTES = 32768
export function parseIntelHex(text: string): Uint16Array {
  const bytes = new Uint8Array(FLASH_BYTES).fill(255)
  const used = new Uint8Array(FLASH_BYTES)
  let base = 0, eof = false, count = 0
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim(); if (!line) continue
    const fail = (msg: string): never => { throw new Error(`HEX line ${i+1}: ${msg}`) }
    if (eof) fail('data after EOF')
    if (!/^:(?:[0-9a-fA-F]{2}){5,}$/.test(line)) fail('invalid record')
    const record = line.slice(1).match(/../g)!.map(x => parseInt(x,16))
    const [n, hi, lo, type] = record; const addr = hi*256+lo
    if (record.length !== n+5 || (record.reduce((a,b)=>a+b,0)&255)!==0) fail('length or checksum mismatch')
    if (type===0) {
      if (base+addr+n>FLASH_BYTES) fail('outside Uno flash')
      for(let j=0;j<n;j++){const p=base+addr+j; if(used[p] && bytes[p]!==record[j+4]) fail('conflicting data'); bytes[p]=record[j+4];used[p]=1;count++}
    } else if(type===1 && n===0 && addr===0) eof=true
    else if((type===2 || type===4) && n===2 && addr===0) base=(record[4]*256+record[5])*(type===2?16:65536)
    else if((type===3 || type===5) && n===4 && addr===0) { /* start metadata; AVR resets at zero */ }
    else fail('unsupported or malformed record')
  }
  if(!eof || !count || !used[0] || !used[1]) throw new Error('HEX requires EOF and reset-vector data')
  const words=new Uint16Array(FLASH_BYTES/2)
  for(let i=0;i<words.length;i++) words[i]=bytes[2*i]+256*bytes[2*i+1]
  return words
}
function record(address:number,type:number,data:number[]):string {
  const bytes=[data.length,address>>8,address&255,type,...data];bytes.push((-bytes.reduce((a,b)=>a+b,0))&255)
  return ':'+bytes.map(x=>x.toString(16).padStart(2,'0').toUpperCase()).join('')
}
export function wordsToHex(words:number[]):string {
  const bytes=words.flatMap(w=>[w&255,w>>8]);const lines=[]
  for(let i=0;i<bytes.length;i+=16) lines.push(record(i,0,bytes.slice(i,i+16)))
  return [...lines,record(0,1,[])].join('\n')
}
// Native AVR machine code, not a simulated JavaScript blink. Nested delay ~0.49 s.
export const BLINK_HEX=wordsToHex([0x9a25,0x9a1d,0xe228,0xef3f,0xef4f,0x954a,0xf7f1,0x953a,0xf7d9,0x952a,0xf7c1,0xcff5])
// D2 external logic level mirrored to D13 (PD2 -> PB5).
export const INPUT_HEX=wordsToHex([0x9a25,0x994a,0x9a2d,0x9b4a,0x982d,0xcffb])
