import { useState } from 'react'
import type { ArduinoEngine } from './arduinoEngine'
import { SENSOR_RANGES, idealADC, sensorVoltage, type SensorMode, type SensorSetting } from './arduinoAnalog'
type Snapshot=ReturnType<ArduinoEngine['snapshot']>
export default function AnalogMonitor({sensors,snap,onChange,disabled}:{sensors:SensorSetting[];snap:Snapshot;onChange:(i:number,s:SensorSetting)=>void;disabled:boolean}){
  const [channel,setChannel]=useState(0)
  const setting=sensors[channel],range=SENSOR_RANGES[setting.mode],voltage=sensorVoltage(setting)
  const reading=snap.analog[channel].reading
  return <article className="analog-monitor"><h2>Analog &amp; Sensor Monitor</h2>
    <div className="arduino-controls"><label>Analog input <select value={channel} onChange={e=>setChannel(Number(e.target.value))}>{sensors.map((_,i)=><option key={i} value={i}>A{i}</option>)}</select></label>
    <label>Source <select disabled={disabled} value={setting.mode} onChange={e=>{const mode=e.target.value as SensorMode;onChange(channel,{mode,value:mode==='lm35'?25:mode==='voltage'?0:50})}}>{Object.entries(SENSOR_RANGES).map(([mode,r])=><option key={mode} value={mode}>{r.label}</option>)}</select></label></div>
    <label className="analog-slider">{range.label}: {setting.value} {range.unit}<input aria-label="Analog sensor value" type="range" min={0} max={range.max} step={range.step} disabled={disabled} value={setting.value} onChange={e=>onChange(channel,{...setting,value:Number(e.target.value)})}/></label>
    <div className="gpio-metrics"><span>Input: {voltage.toFixed(3)} V</span><span>Expected ADC (Vref = 5.00 V): {idealADC(voltage)} / 1023</span><span>Last firmware ADC: {reading?`${reading.value} / 1023`:'Not sampled'}</span><span>Reference at sample: {reading?`${reading.reference.toFixed(2)} V`:'—'}</span></div>
    <div className="analog-channels">{sensors.map((source,i)=><button key={i} type="button" aria-pressed={i===channel} onClick={()=>setChannel(i)}><b>A{i}</b><span>{sensorVoltage(source).toFixed(3)} V</span><small>ADC: {snap.analog[i].reading?.value??'—'}</small></button>)}</div>
    <aside className="arduino-section-description" aria-label="Analog monitor notes">
      <span className="arduino-note-icon" aria-hidden="true">ⓘ</span>
      <div>
        <p>Last firmware ADC is the completed AVR conversion, not an estimate. It updates only when firmware samples the channel.</p>
        <p>Inputs persist across firmware reload/reset; sampled results reset.</p>
        <p>Ideal voltage sources, independent of digital GPIO drives. No pin contention, resistor network, light calibration or electrical circuit coupling.</p>
        <p>Default AVCC/AREF: 5 V. LM35: 10 mV/°C (0–100 °C).</p>
      </div>
    </aside>
  </article>
}
