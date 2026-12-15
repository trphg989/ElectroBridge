import { CPU, avrInstruction, AVRIOPort, AVRTimer, portBConfig, portCConfig, portDConfig, timer0Config, timer1Config, timer2Config } from 'avr8js'
import { parseIntelHex } from './arduinoHex'
export const CLOCK_HZ=16_000_000
export class ArduinoEngine {
  readonly cpu:CPU
  readonly b:AVRIOPort
  readonly c:AVRIOPort
  readonly d:AVRIOPort
  readonly timers:AVRTimer[]
  constructor(hex:string){
    this.cpu=new CPU(parseIntelHex(hex),2048)
    this.b=new AVRIOPort(this.cpu,portBConfig);this.c=new AVRIOPort(this.cpu,portCConfig);this.d=new AVRIOPort(this.cpu,portDConfig)
    this.timers=[new AVRTimer(this.cpu,timer0Config),new AVRTimer(this.cpu,timer1Config),new AVRTimer(this.cpu,timer2Config)]
  }
  runCycles(cycles:number){
    if(!Number.isFinite(cycles)||cycles<0||cycles>500000) throw new Error('Invalid cycle budget')
    const end=this.cpu.cycles+cycles
    while(this.cpu.cycles<end){
      if(this.cpu.pc<0||this.cpu.pc>=this.cpu.progMem.length||this.cpu.progMem[this.cpu.pc]===0xffff) throw new Error('Execution reached unprogrammed flash')
      avrInstruction(this.cpu);this.cpu.tick()
    }
  }
  setD2(high:boolean){this.d.setPin(2,high)}
  snapshot(){
    return {cycles:this.cpu.cycles,pc:this.cpu.pc,pins:Array.from({length:20},(_,i)=>{
      const [port,bit]=i<8?[this.d,i] as const:i<14?[this.b,i-8] as const:[this.c,i-14] as const
      const state=port.pinState(bit);return {name:i<14?`D${i}`:`A${i-14}`,state,level:Boolean(this.cpu.data[port.portConfig.PIN]&(1<<bit))}
    })}
  }
}
