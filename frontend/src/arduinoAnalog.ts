export const ANALOG_CHANNELS = 6
export type SensorMode = 'voltage' | 'pot' | 'light' | 'lm35'
export type SensorSetting = { mode: SensorMode; value: number }
export type ADCReading = { value: number; reference: number; cycle: number }
export const SENSOR_RANGES: Record<SensorMode, {max:number;step:number;unit:string;label:string}> = {
  voltage: {max:5,step:0.01,unit:'V',label:'Direct voltage'},
  pot: {max:100,step:1,unit:'%',label:'Potentiometer'},
  light: {max:100,step:1,unit:'%',label:'Light (relative)'},
  lm35: {max:100,step:1,unit:'°C',label:'LM35 (ideal)'},
}
export function sensorVoltage(setting:SensorSetting):number {
  const range=SENSOR_RANGES[setting.mode]
  if(!range||!Number.isFinite(setting.value)||setting.value<0||setting.value>range.max)throw new Error('Invalid sensor setting')
  return setting.mode==='voltage'?setting.value:setting.mode==='lm35'?setting.value*0.01:setting.value/100*5
}
export function idealADC(voltage:number, reference=5):number {
  if(!Number.isFinite(voltage)||!Number.isFinite(reference)||reference<=0)throw new Error('Invalid ADC voltage/reference')
  return Math.max(0,Math.min(1023,Math.floor(voltage/reference*1024)))
}
