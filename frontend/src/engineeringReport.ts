export type SnapshotSummary = {compileStatus:string;parts:number|null;wires:number|null;sample:boolean;errors?:number;warnings?:number}
export function summarizeSnapshot(raw:string,compileStatus:string):SnapshotSummary {
 let ctx:Record<string,unknown>={};try{const x=JSON.parse(raw);if(x&&typeof x==='object'&&!Array.isArray(x))ctx=x}catch{/* unavailable */}
 return {compileStatus,parts:Array.isArray(ctx.parts)?ctx.parts.length:null,wires:Array.isArray(ctx.wires)?ctx.wires.length:null,sample:!!ctx.sample,...(Array.isArray(ctx.findings)?{errors:ctx.findings.filter(f=>f?.severity==='error').length,warnings:ctx.findings.filter(f=>f?.severity==='warning').length}:{})}
}
type ReportAnswer={response_source:string;model:string|null;fallback_reason:string|null;attempts?:number;explanation:{summary:string;steps:string[];cautions:string[];category?:string;hardware_findings?:string[];software_findings?:string[]}}
export function buildEngineeringReport(captured:string, snapshot:SnapshotSummary, answer:ReportAnswer):string {
 const e=answer.explanation;const section=(title:string,items:string[])=>[title,...(items.length?items.map((v,i)=>`${i+1}. ${v}`):['No separate findings reported.'])].join('\n')
 return ['ElectroBridge V1.0 RC4 — Engineering report',`Captured: ${captured}`,`Response: ${answer.response_source} · ${answer.model??'local checklist'}`,`API attempts: ${answer.attempts??'not reported'}`,`Fallback: ${answer.fallback_reason??'none'}`,`Category: ${e.category??'undetermined'}`,`Compiler: ${snapshot.compileStatus}`,`Electrical errors: ${snapshot.errors??"unavailable"}; Electrical warnings: ${snapshot.warnings??"unavailable"}`,`Components: ${snapshot.parts??'unavailable'}; Wires: ${snapshot.wires??'unavailable'}; Simulation sample: ${snapshot.sample?'available':'unavailable'}`,'Diagnosis',e.summary,section('Hardware findings',e.hardware_findings??[]),section('Software findings',e.software_findings??[]),section('Recommended steps',e.steps),section('Verification and cautions',e.cautions),'Captured evidence may be stale. Suggestions are unverified; compilation does not verify circuit behavior. Review before sharing.'].join('\n\n')+'\n'
}

export function formatCaptureTime(value:string):string {const d=new Date(value);return Number.isNaN(d.getTime())?value:d.toLocaleString()}
export function countTone(value:number|undefined,severity:"critical"|"warning"):string {return value===undefined?"":value===0?"copilot-success":`copilot-${severity}`}
