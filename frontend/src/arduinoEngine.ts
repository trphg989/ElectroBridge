import { CPU, avrInstruction, AVRUSART, usart0Config, AVRADC, adcConfig, ADCMuxInputType, AVRIOPort, AVRTimer, portBConfig, portCConfig, portDConfig, timer0Config, timer1Config, timer2Config } from 'avr8js'
import { SignalTrace, type Drive } from './arduinoSignals'
import { parseIntelHex } from './arduinoHex'
import { ANALOG_CHANNELS, type ADCReading } from './arduinoAnalog'
import { SerialBuffer } from './arduinoSerial'
export const CLOCK_HZ=16_000_000
export class ArduinoEngine {
  readonly cpu:CPU
  readonly b:AVRIOPort
  readonly c:AVRIOPort
  readonly d:AVRIOPort
  readonly timers:AVRTimer[]
  readonly adc:AVRADC
  readonly usart:AVRUSART
  readonly serial=new SerialBuffer()
  private readings:(ADCReading|null)[]=Array.from({length:ANALOG_CHANNELS},()=>null)
  private drives:Drive[]=Array.from({length:20},()=>'auto')
  private traces=Array.from({length:20},()=>new SignalTrace())
  private modes=Array.from({length:20},()=>false)
  constructor(hex:string){
    this.cpu=new CPU(parseIntelHex(hex),2048)
    this.b=new AVRIOPort(this.cpu,portBConfig);this.c=new AVRIOPort(this.cpu,portCConfig);this.d=new AVRIOPort(this.cpu,portDConfig)
    for(const [port,start,count] of [[this.d,0,8],[this.b,8,6],[this.c,14,6]] as const){
      port.addListener((value)=>{
        for(let bit=0;bit<count;bit++){
          const i=start+bit, output=Boolean(this.cpu.data[port.portConfig.DDR]&(1<<bit))
          const level=output?Boolean(value&(1<<bit)):this.applyInput(i)
          if(output!==this.modes[i]){this.modes[i]=output;this.traces[i].reset(this.cpu.cycles,level)}
          else this.traces[i].record(this.cpu.cycles,level)
        }
      })
    }
    for(const trace of this.traces)trace.reset(0,false)
    this.usart=new AVRUSART(this.cpu,usart0Config,CLOCK_HZ)
    this.usart.onByteTransmit=byte=>{if(this.usart.txEnable)this.serial.push(byte,this.cpu.cycles)}
    this.adc=new AVRADC(this.cpu,adcConfig)
    this.adc.channelValues.fill(0)
    let pending:{channel:number;reference:number}|null=null
    const read=this.adc.onADCRead
    const complete=this.adc.completeADCRead.bind(this.adc)
    this.adc.onADCRead=input=>{
      pending=input.type===ADCMuxInputType.SingleEnded&&input.channel<ANALOG_CHANNELS?{channel:input.channel,reference:this.adc.referenceVoltage}:null
      read(input)
    }
    this.adc.completeADCRead=value=>{
      complete(value)
      if(pending)this.readings[pending.channel]={value,reference:pending.reference,cycle:this.cpu.cycles}
      pending=null
    }
    this.timers=[new AVRTimer(this.cpu,timer0Config),new AVRTimer(this.cpu,timer1Config),new AVRTimer(this.cpu,timer2Config)]
  }
  runCycles(cycles:number){
    if(!Number.isFinite(cycles)||cycles<0||cycles>500000) throw new Error('Invalid cycle budget')
    const end=this.cpu.cycles+cycles
    while(this.cpu.cycles<end){
      if(this.cpu.pc<0||this.cpu.pc>=this.cpu.progMem.length||this.cpu.progMem[this.cpu.pc]===0xffff) throw new Error('Execution reached unprogrammed flash')
      if(this.serial.pending.length&&this.usart.rxEnable&&!this.usart.rxBusy&&!(this.cpu.data[usart0Config.UCSRA]&0x80)){
        if(this.usart.writeByte(this.serial.pending[0]))this.serial.pending.shift()
      }
      avrInstruction(this.cpu);this.cpu.tick()
    }
  }
  private pin(i:number){
    if(!Number.isInteger(i)||i<0||i>=20)throw new Error('Invalid GPIO pin')
    return i<8?[this.d,i] as const:i<14?[this.b,i-8] as const:[this.c,i-14] as const
  }
  private applyInput(i:number){
    const [port,bit]=this.pin(i),drive=this.drives[i]
    const pullup=Boolean(this.cpu.data[port.portConfig.PORT]&(1<<bit))
    const high=drive==='high'||(drive==='auto'&&pullup)
    port.setPin(bit,high);return high
  }
  setDrive(i:number,drive:Drive){
    const [port,bit]=this.pin(i)
    if(!['auto','low','high'].includes(drive))throw new Error('Invalid GPIO drive')
    this.drives[i]=drive
    const level=this.applyInput(i)
    if(!(this.cpu.data[port.portConfig.DDR]&(1<<bit)))this.traces[i].record(this.cpu.cycles,level)
  }
  setAnalogVoltage(channel:number,voltage:number){
    if(!Number.isInteger(channel)||channel<0||channel>=ANALOG_CHANNELS)throw new Error('Invalid analog channel')
    if(!Number.isFinite(voltage)||voltage<0||voltage>5)throw new Error('Analog voltage must be 0–5 V')
    this.adc.channelValues[channel]=voltage
  }
  setD2(high:boolean){this.setDrive(2,high?'high':'low')}
  signal(i:number){this.pin(i);return this.traces[i].measure(this.cpu.cycles,CLOCK_HZ)}
  snapshot(){
    return {cycles:this.cpu.cycles,pc:this.cpu.pc,serial:{text:this.serial.text,points:[...this.serial.points],pending:this.serial.pending.length,rx:this.usart.rxEnable,tx:this.usart.txEnable,baud:this.usart.baudRate},analog:this.readings.map((reading,i)=>({voltage:Number(this.adc.channelValues[i]),reading})),pins:Array.from({length:20},(_,i)=>{
      const [port,bit]=i<8?[this.d,i] as const:i<14?[this.b,i-8] as const:[this.c,i-14] as const
      const state=port.pinState(bit);return {name:i<14?`D${i}`:`A${i-14}`,state,level:Boolean(this.cpu.data[port.portConfig.PIN]&(1<<bit))}
    })}
  }
}
