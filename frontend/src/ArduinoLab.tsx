import { subscribeSketch } from './sharedSketch'
import { useEffect, useRef, useState } from 'react'
import { ArduinoEngine, CLOCK_HZ } from './arduinoEngine'
import { BLINK_HEX, INPUT_HEX } from './arduinoHex'
import './ArduinoLab.css'
import { PWM_PINS, type Drive } from './arduinoSignals'
import AnalogMonitor from './AnalogMonitor'
import { sensorVoltage, type SensorSetting } from './arduinoAnalog'
import SerialMonitor from './SerialMonitor'
import GpioMonitor from './GpioMonitor'
import ArduinoSketchEditor from './ArduinoSketchEditor'
type Status='ready'|'running'|'paused'|'stopped'|'error'
export default function ArduinoLab({active}:{active:boolean}){
 const engine=useRef<ArduinoEngine|null>(null)
 const [hex,setHex]=useState(BLINK_HEX),[loaded,setLoaded]=useState(BLINK_HEX),[name,setName]=useState('Native Blink'),[status,setStatus]=useState<Status>('ready'),[error,setError]=useState(''),[drives,setDrives]=useState<Drive[]>(()=>Array.from({length:20},()=> 'auto'))
 const [sensors,setSensors]=useState<SensorSetting[]>(()=>Array.from({length:6},()=>({mode:'voltage',value:0})))
 function applySensors(next:ArduinoEngine){sensors.forEach((setting,i)=>next.setAnalogVoltage(i,sensorVoltage(setting)))}
 function changeSensor(i:number,setting:SensorSetting){setSensors(old=>old.map((v,j)=>i===j?setting:v));engine.current?.setAnalogVoltage(i,sensorVoltage(setting));if(engine.current)setSnap(engine.current.snapshot())}
 const [compiling,setCompiling]=useState(false)
 const [snap,setSnap]=useState(()=>new ArduinoEngine(BLINK_HEX).snapshot())
 function load(text:string,label:string,autoRun=false,strict=false){try{const next=new ArduinoEngine(text);drives.forEach((drive,i)=>next.setDrive(i,drive));applySensors(next);engine.current=next;setHex(text);setLoaded(text);setName(label);setSnap(next.snapshot());setStatus(autoRun?'running':'ready');setError('')}catch(e){setStatus('error');setError(String(e));if(strict)throw e}}
 function reset(nextStatus:Status='ready'){try{const next=new ArduinoEngine(loaded);drives.forEach((drive,i)=>next.setDrive(i,drive));applySensors(next);engine.current=next;setSnap(next.snapshot());setStatus(nextStatus);setError('')}catch(e){setStatus('error');setError(String(e))}}
 function changeDrive(i:number,drive:Drive){setDrives(old=>old.map((v,j)=>i===j?drive:v));engine.current?.setDrive(i,drive);if(engine.current)setSnap(engine.current.snapshot())}
 function run(){if(!engine.current){const next=new ArduinoEngine(loaded);drives.forEach((drive,i)=>next.setDrive(i,drive));applySensors(next);engine.current=next}setStatus('running');setError('')}
 useEffect(()=>subscribeSketch(()=>setStatus(s=>s==='running'?'paused':s)),[])
 useEffect(()=>{if(!active||status!=='running')return;let id=0,last=performance.now();function frame(now:number){try{const runner=engine.current;if(!runner)return;const budget=Math.min(500000,Math.max(0,Math.floor((now-last)*CLOCK_HZ/1000)));last=now;runner.runCycles(budget);setSnap(runner.snapshot());id=requestAnimationFrame(frame)}catch(e){setError(String(e));setStatus('error')}}id=requestAnimationFrame(frame);return()=>cancelAnimationFrame(id)},[active,status])
 return <section className="arduino-lab"><header><h1>Arduino Lab</h1><p>V1.0 RC4 · Uno R3 · ATmega328P · 16 MHz · AVR8js native instructions</p></header>
 <section className="arduino-simulation-controls" aria-label="Simulation controls"><h2>Simulation controls</h2><div className="arduino-controls"><button disabled={compiling||status==='running'||status==='error'||hex!==loaded} onClick={run}>Run / Resume</button><button disabled={status!=='running'} onClick={()=>setStatus('paused')}>Pause</button><button disabled={compiling} onClick={()=>reset()}>Reset</button><button disabled={compiling} onClick={()=>reset('stopped')}>Stop</button></div><p role="status">{!active&&status==='running'?'Suspended':status} · {(snap.cycles/CLOCK_HZ).toFixed(3)} simulated s · {snap.cycles.toLocaleString()} cycles · PC 0x{snap.pc.toString(16)}</p>{error&&<p role="alert" className="arduino-error">{error}</p>}<p>Standalone MCU preview. No electrical circuit coupling or real-time speed guarantee.</p></section>
 <ArduinoSketchEditor disabled={compiling||status==='running'} onStart={()=>{setCompiling(true);setStatus('paused')}} onFinish={()=>setCompiling(false)} onCompiled={(firmware,autoRun)=>load(firmware,'Compiled C++ sketch',autoRun,true)}/>
 <div className="arduino-controls"><button disabled={compiling} onClick={()=>load(BLINK_HEX,'Native Blink')}>Blink example</button><button disabled={compiling} onClick={()=>load(INPUT_HEX,'D2 → D13')}>Digital input example</button><label>Import .hex <input disabled={compiling} type="file" accept=".hex" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;if(file.size>500000){setError('HEX file too large');return}setStatus('paused');try{load(await file.text(),file.name)}catch(err){setError(String(err))}}}/></label></div>
 <div className="arduino-layout"><article><h2>Firmware</h2><p>{name} · {hex===loaded?'Loaded':'Edited — load before running'}</p><textarea aria-label="Intel HEX firmware" value={hex} onChange={e=>setHex(e.target.value)} disabled={compiling||status==='running'} rows={8} spellCheck={false}/><button onClick={()=>load(hex,'Custom HEX')} disabled={compiling||status==='running'}>Load HEX</button><p>Import compiled AVR firmware or use the C++ editor above.</p></article>
 <article className="arduino-board"><h2>UNO R3 <span className={snap.pins[13].level?'arduino-led on':'arduino-led'}>L / D13</span></h2><p>Pin monitor · A0–A5 digital view; analog values below</p><div className="arduino-pins">{snap.pins.map(p=><div key={p.name} className={p.level?'high':''}><b>{p.name}{PWM_PINS.some(n=>p.name===`D${n}`)?' ~':''}</b><small>{['OUT LOW','OUT HIGH','IN','PULLUP'][p.state]??'?'}</small><span>{p.level?'1':'0'}</span></div>)}</div><label><input disabled={compiling||snap.pins[2].state<2} type="checkbox" checked={drives[2]==='high'} onChange={e=>changeDrive(2,e.target.checked?'high':'low')}/> External D2 HIGH (quick override; see drive mode below)</label><p>~ PWM pins: {PWM_PINS.map(p=>`D${p}`).join(', ')}</p></article></div>
 <AnalogMonitor sensors={sensors} snap={snap} onChange={changeSensor} disabled={compiling}/>
 <GpioMonitor engine={engine.current} snap={snap} drives={drives} onDrive={changeDrive} disabled={compiling}/>
 <SerialMonitor snap={snap} disabled={compiling||status!=='running'||!active} onSend={text=>{if(!engine.current||!engine.current.usart.rxEnable)throw new Error('UART receiver is not enabled');engine.current.serial.enqueue(text);setSnap(engine.current.snapshot())}} onClear={()=>{engine.current?.serial.clear();if(engine.current)setSnap(engine.current.snapshot())}}/>
 </section>
}
