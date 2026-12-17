export type Pin = { name: string; x: number; y: number }
export type PartDefinition = { name: string; category: string; prefix: string; value: string; pins: Pin[]; note: string }
const pair = (a='1',b='2'): Pin[] => [{name:a,x:-50,y:0},{name:b,x:50,y:0}]
const transistor: Pin[] = [{name:'B',x:-50,y:0},{name:'C',x:50,y:-20},{name:'E',x:50,y:20}]
const mos: Pin[] = [{name:'G',x:-50,y:0},{name:'D',x:50,y:-20},{name:'S',x:50,y:20}]
const opamp: Pin[] = [{name:'+',x:-50,y:-20},{name:'−',x:-50,y:20},{name:'OUT',x:50,y:0},{name:'V+',x:0,y:-40},{name:'V−',x:0,y:40}]
export const library: PartDefinition[] = [
{name:'DC source',category:'Sources',prefix:'V',value:'5 V',pins:pair('+','−'),note:'Ideal DC source'},
{name:'Ground',category:'Sources',prefix:'GND',value:'0 V',pins:[{name:'0',x:0,y:-40}],note:'Reference node'},
{name:'Resistor',category:'Passive',prefix:'R',value:'1 kΩ',pins:pair(),note:'Resistance'},
{name:'Capacitor',category:'Passive',prefix:'C',value:'100 nF',pins:pair(),note:'Capacitance'},
{name:'Inductor',category:'Passive',prefix:'L',value:'1 mH',pins:pair(),note:'Inductance'},
{name:'Switch',category:'Passive',prefix:'S',value:'Open',pins:pair(),note:'Ideal switch'},
{name:'Diode',category:'Semiconductors',prefix:'D',value:'Generic',pins:pair('A','K'),note:'Anode and cathode'},
{name:'LED',category:'Semiconductors',prefix:'D',value:'Generic red',pins:pair('A','K'),note:'Anode and cathode'},
{name:'NPN BJT',category:'Semiconductors',prefix:'Q',value:'2N3904',pins:transistor,note:'Symbol pins, not package pin numbers'},
{name:'PNP BJT',category:'Semiconductors',prefix:'Q',value:'2N3906',pins:transistor,note:'Symbol pins, not package pin numbers'},
{name:'NMOS',category:'Semiconductors',prefix:'M',value:'2N7000',pins:mos,note:'Symbol pins, not package pin numbers'},
{name:'PMOS',category:'Semiconductors',prefix:'M',value:'Generic',pins:mos,note:'Symbol pins, not package pin numbers'},
{name:'Op-amp',category:'Analog ICs',prefix:'U',value:'Generic single',pins:opamp,note:'Functional symbol; not a physical package pinout'},
{name:'NE555',category:'Analog ICs',prefix:'U',value:'NE555',pins:[...['GND','TRIG','OUT','RESET'].map((name,i)=>({name,x:-50,y:-30+i*20})),...['VCC','DISCH','THRESH','CTRL'].map((name,i)=>({name,x:50,y:-30+i*20}))],note:'Functional pin labels; verify datasheet before physical wiring'},
]

// Persisted kind indices 0–13 are immutable. Append new models only.
const block = (name:string,category:string,prefix:string,left:string[],right:string[],value=name,note='Functional schematic symbol; verify manufacturer pinout. No simulation model.'):PartDefinition => {
 const rows=Math.max(left.length,right.length), half=Math.max(40,rows*10+12)
 const pins=(names:string[],x:number)=>names.map((name,i)=>({name,x,y:(i-(names.length-1)/2)*20}))
 return {name,category,prefix,value,pins:[...pins(left,-90),...pins(right,90)],note:`${note} Symbol height ${half*2} units.`}
}
const boardNote='Selected functional header signals only, not a complete physical pinout. No firmware or electrical simulation.'
const range=(prefix:string,n:number)=>Array.from({length:n},(_,i)=>prefix+i)
const extra:PartDefinition[]=[
 block('Potentiometer','Passive','RV',['1','W'],['2'],'10 kΩ','Adjustable resistive divider in Arduino MCU mode; verify manufacturer pinout.'),
 block('Transformer','Passive','T',['P1','P2'],['S1','S2']),
 block('AC source','Sources','V',['+'],['−'],'1 V AC','Ideal sinusoidal source for SPICE analysis'),
 block('1N4007','Diodes','D',['A'],['K']),block('1N4148','Diodes','D',['A'],['K']),block('Zener diode','Diodes','D',['A'],['K']),block('Schottky diode','Diodes','D',['A'],['K']),
 ...['2N2222','2N3904','BC547','BC557','2N3906'].map(n=>block(n,'Transistors','Q',['B'],['C','E'])),
 ...['2N7000','IRF540N','IRF9540'].map(n=>block(n,'MOSFETs','M',['G'],['D','S'])),
 block('LM358','Analog ICs','U',['1IN+','1IN−','2IN+','2IN−','V+','V−'],['1OUT','2OUT']),
 block('LM741','Analog ICs','U',['IN+','IN−','V+','V−','OFFSET1','OFFSET2'],['OUT']),
 block('LM393','Analog ICs','U',['1IN+','1IN−','2IN+','2IN−','VCC','GND'],['1OUT','2OUT']),
 block('LM7805','Analog ICs','U',['IN','GND'],['OUT']),block('LM317','Analog ICs','U',['IN','ADJ'],['OUT']),
 ...['74HC00','74HC08','74HC32','74HC86'].map(n=>block(n,'Digital ICs','U',['1A','1B','2A','2B','3A','3B','4A','4B','VCC','GND'],['1Y','2Y','3Y','4Y'])),
 block('74HC04','Digital ICs','U',[...range('A',6).map((_,i)=>`${i+1}A`),'VCC','GND'],range('Y',6).map((_,i)=>`${i+1}Y`)),
 block('74HC595','Digital ICs','U',['SER','SRCLK','RCLK','SRCLR','OE','VCC','GND'],[...range('Q',8),'QH′']),
 block('CD4017','Digital ICs','U',['CLK','CLK INHIBIT','RESET','VDD','VSS'],[...range('Q',10),'CARRY']),
 block('Arduino Uno R3','Development boards','A',['5V','3.3V','GND','VIN','RESET','AREF',...range('A',6)],[...range('D',14)],'ATmega328P',boardNote),
 block('Arduino Nano (classic)','Development boards','A',['5V','3.3V','GND','VIN','RESET',...range('A',8)],range('D',14),'ATmega328P',boardNote),
 block('Arduino Mega 2560','Development boards','A',['5V','3.3V','GND','VIN','RESET',...range('A',6)],[...range('D',14),'D20','D21','D22','D53'],'ATmega2560',boardNote),
 block('ESP32 DevKitC V4','Development boards','A',['5V','3V3','GND','EN','GPIO34','GPIO35','GPIO32','GPIO33'],['GPIO2','GPIO4','GPIO5','GPIO18','GPIO19','GPIO21','GPIO22','GPIO23','GPIO25','GPIO26','GPIO27'],'ESP32',boardNote),
 block('Raspberry Pi Pico','Development boards','A',['VBUS','VSYS','3V3(OUT)','GND','RUN','GP26','GP27','GP28'],range('GP',16),'RP2040',boardNote),
 ...['Raspberry Pi 3 Model B','Raspberry Pi 4 Model B','Raspberry Pi 5'].map(n=>block(n,'Single-board computers','A',['5V','3V3','GND','GPIO2','GPIO3','GPIO4'],['GPIO14','GPIO15','GPIO17','GPIO18','GPIO23','GPIO24','GPIO25','GPIO27'],n,boardNote)),
 block('ATmega328P','Microcontrollers','U',['VCC','AVCC','GND','RESET','XTAL1','XTAL2','AREF'],['PB0','PB1','PB2','PB3','PB4','PB5','PC0','PC1','PD0','PD1','PD2','PD3'],'AVR',boardNote),
 block('PIC16F877A','Microcontrollers','U',['VDD','VSS','MCLR','OSC1','OSC2','RA0','RA1'],['RB0','RB1','RB2','RB3','RC0','RC1','RC2','RC6','RC7'],'PIC',boardNote),
 block('DHT22','Sensors','X',['VCC','GND'],['DATA']),block('HC-SR04','Sensors','X',['VCC','GND','TRIG'],['ECHO']),block('LM35','Sensors','X',['VCC','GND'],['OUT']),block('LDR','Sensors','X',['1'],['2']),
 block('LCD1602','Displays','X',['VSS','VDD','VO','RS','RW','E','D0','D1','D2','D3','D4','D5','D6','D7'],['A','K']),block('SSD1306 I2C module','Displays','X',['VCC','GND','SDA','SCL'],[]),block('7-segment common cathode','Displays','X',['a','b','c','d','e','f','g','dp'],['COM']),
 block('DC motor','Actuators','X',['+'],['−']),block('Servo','Actuators','X',['VCC','GND','PWM'],[]),block('Relay SPDT','Actuators','K',['COIL1','COIL2'],['COM','NO','NC']),block('Stepper bipolar','Actuators','X',['A+','A−'],['B+','B−']),block('Buzzer','Actuators','X',['+'],['−']),
 block('Oscilloscope','Instruments','X',['CH1','CH2','GND'],[]),block('Multimeter','Instruments','X',['+'],['COM']),block('Logic analyzer','Instruments','X',['GND',...range('CH',8)],[])
]
library.push(...extra)
export function symbolBounds(kind:number){const d=library[kind];return kind<14?{w:42,h:40}:{w:72,h:Math.max(40,...d.pins.map(p=>Math.abs(p.y)+12))}}
// Stable indices: preserve existing saved schematic files.
export const semiconductorModels: Record<number,{kind:'D'|'Q'|'M';model:string;order:string[]}> = {
 6:{kind:'D',model:'diode',order:['A','K']},7:{kind:'D',model:'led',order:['A','K']},
 8:{kind:'Q',model:'npn',order:['C','B','E']},9:{kind:'Q',model:'pnp',order:['C','B','E']},
 10:{kind:'M',model:'nmos',order:['D','G','S']},11:{kind:'M',model:'pmos',order:['D','G','S']},
 17:{kind:'D',model:'rectifier',order:['A','K']},18:{kind:'D',model:'signal',order:['A','K']},
 19:{kind:'D',model:'zener',order:['A','K']},20:{kind:'D',model:'schottky',order:['A','K']},
 21:{kind:'Q',model:'npn',order:['C','B','E']},22:{kind:'Q',model:'npn',order:['C','B','E']},23:{kind:'Q',model:'npn',order:['C','B','E']},24:{kind:'Q',model:'pnp',order:['C','B','E']},25:{kind:'Q',model:'pnp',order:['C','B','E']},
 26:{kind:'M',model:'nmos',order:['D','G','S']},27:{kind:'M',model:'nmos',order:['D','G','S']},28:{kind:'M',model:'pmos',order:['D','G','S']}
}
for(const [index, spec] of Object.entries(semiconductorModels)) {
 const d=library[Number(index)]; d.note=`Educational ${spec.model} SPICE approximation; not a manufacturer model or verified rating. Functional pins only. Model label does not change SPICE parameters.`
}
// Analog models retain all existing symbol indices and pin coordinates.
export const analogModels: Record<number,{kind:'U';model:string;order:string[];optional?:string[]}> = {
 12:{kind:'U',model:'opamp',order:['+','−','OUT','V+','V−']},
 29:{kind:'U',model:'lm358',order:['1IN+','1IN−','1OUT','2IN+','2IN−','2OUT','V+','V−']},
 30:{kind:'U',model:'lm741',order:['IN+','IN−','OUT','V+','V−'],optional:['OFFSET1','OFFSET2']},
 31:{kind:'U',model:'lm393',order:['1IN+','1IN−','1OUT','2IN+','2IN−','2OUT','VCC','GND']},
 32:{kind:'U',model:'lm7805',order:['IN','GND','OUT']},
 33:{kind:'U',model:'lm317',order:['IN','ADJ','OUT']}
}
for(const [index,spec] of Object.entries(analogModels)) library[Number(index)].note=`Educational ${spec.model} behavioral SPICE model; functional pins, not a manufacturer model. Supply current, thermal limits and protection are not modeled accurately.${spec.optional?' Leave OFFSET pins unconnected.':''}${spec.model==='lm393'?' External pull-up required.':''}`
export function modelStatus(kind:number){return isDigitalKind(kind)?"Digital logic model":[0,1,2,5].includes(kind)?'Live DC + SPICE':[6,7].includes(kind)?'Live DC + educational SPICE':(semiconductorModels[kind]||analogModels[kind])?'SPICE educational model':kind===3?'SPICE + Arduino RC':kind===14?'Arduino MCU divider':[4,16].includes(kind)?'SPICE ready':'Schematic only'}
export function matchesComponent(d:PartDefinition,query:string){return query.trim().toLowerCase().split(/\s+/).every(word=>`${d.name} ${d.category} ${d.value}`.toLowerCase().includes(word))}
// Append only: existing project kind indices remain stable.
export const digitalModels:Record<number,string>={34:'NAND',35:'AND',36:'OR',37:'XOR',38:'NOT'}
export const digitalInputKind=library.length
library.push(block('Logic input','Digital Logic','I',[],['Y'],'0','Ideal abstract logic source: 0 or 1. Not an electrical voltage source.'))
export const digitalProbeKind=library.length
library.push(block('Logic probe','Digital Logic','P',['A'],[],'Probe','Abstract logic state indicator.'))
for(const gate of ['AND','OR','NOT','NAND','NOR','XOR','XNOR']){digitalModels[library.length]=gate;library.push(block(`${gate} gate`,'Digital Logic','U',gate==='NOT'?['A']:['A','B'],['Y'],gate,'Ideal combinational gate; no physical supply or propagation delay.'))}
for(const k of [34,35,36,37,38])library[k].note='Educational combinational logic IC, all channels modeled. VCC and GND must be driven by logic 1 and 0. Not a physical voltage or timing model.'
export const isDigitalKind=(k:number)=>k===digitalInputKind||k===digitalProbeKind||!!digitalModels[k]||k===clockKind||sequentialKinds.has(k)
export const clockKind=library.length
library.push(block('Clock','Digital Logic','C',[],['Y'],'Clock','One transition per simulation step.'))
export const dffKind=library.length
library.push(block('D Flip-Flop','Digital Logic','U',['D','CLK','RESET'],['Q','QN'],'DFF'))
export const jkKind=library.length
library.push(block('JK Flip-Flop','Digital Logic','U',['J','K','CLK','RESET'],['Q','QN'],'JKFF'))
export const counterKind=library.length
library.push(block('4-bit Counter','Digital Logic','U',['CLK','RESET','EN'],range('Q',4),'Counter'))
export const sequentialKinds=new Set([39,40,dffKind,jkKind,counterKind])
for(const k of sequentialKinds)library[k].note='Ideal stepped sequential model; no physical timing or electrical behavior. Reset simulation initializes state.'
