import { quantity } from './virtualLabNetlist'
export const potentiometerKind = 14
// Stored in existing schematic value field; legacy plain resistance means midpoint.
export function parsePotentiometer(value:string) {
  const match=/^(.+?)(?:\s*@\s*(\d+(?:\.\d+)?)\s*%)?$/.exec(value.trim())
  if(!match)throw Error('Invalid potentiometer value.')
  const ohms=quantity(match[1],'Ω'), position=match[2]===undefined?50:Number(match[2])
  if(ohms<1||ohms>1e9||!Number.isFinite(position)||position<0||position>100)throw Error('Potentiometer requires 1–1e9 Ω and 0–100% position.')
  // Terminal 1 = low end, W = wiper, terminal 2 = high end.
  // Keep both segments positive for the DC solver at end stops.
  const lower=Math.max(.001,Math.min(ohms-.001,ohms*position/100))
  return {ohms,position,lower,upper:Math.max(.001,ohms-lower)}
}
export function potentiometerValue(ohms:number,position:number){return `${ohms} Ω @ ${position}%`}

// Display only: keep the solver's signed branch results intact.
export function formatMcuBranchValue(id:string,value:number|null|undefined,scale=1):string {
  if(value==null||!Number.isFinite(value))return '—'
  const scaled=value*scale
  const magnitude=/^RV\d+\.(?:1-W|W-2)$/.test(id)?Math.abs(scaled):scaled
  const text=magnitude.toFixed(3)
  return text==='-0.000'?'0.000':text
}

// UI helpers; the solver continues to use the stored signed circuit values.
export function potentiometerPosition(value:number){return Math.round(Math.max(0,Math.min(100,value))*10)/10}
export function formatPotResistance(ohms:number){const [factor,unit]=ohms>=1e9?[1e9,'GΩ'] as const:ohms>=1e6?[1e6,'MΩ'] as const:ohms>=1e3?[1e3,'kΩ'] as const:[1,'Ω'] as const;return `${Number((ohms/factor).toPrecision(12))} ${unit}`}
