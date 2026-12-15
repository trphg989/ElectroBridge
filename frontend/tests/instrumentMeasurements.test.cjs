const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const loadModule=n=>require(path.resolve(process.argv[2],n+'.js'))
const {difference,finite,generatorSettings,logicRows,logicCsv,meterCsv,spiceMeterCurrents}=loadModule('instrumentMeasurements')
const {measure,phaseRelative}=loadModule('waveformMeasurements')
const {decode}=loadModule('workspaceProject')
const {electricalNodes,buildNetlist}=loadModule('virtualLabNetlist')
const {resetSequence,stepSequence}=loadModule('sequentialLogic')
const dir=process.argv[3];let count=0
function test(name,fn){fn();count++;console.log('PASS',name)}
function load(n){return decode(fs.readFileSync(path.join(dir,n+'.json'),'utf8'))}
function capture(n,steps){const d=load(n);let s=resetSequence(d);for(let i=0;i<steps;i++)s=stepSequence(d,s);return s}
function near(a,b,tol){assert.ok(Math.abs(a-b)<=tol,`${a} not within ${tol} of ${b}`)}
for(const n of ['01_Scope_RC','02_Meter_Divider','03_Meter_LED','04_Meter_Switch','05_Generator_RC','06_Analyzer_Clock','07_Analyzer_Counter','08_Analyzer_High_Impedance','09_Analyzer_DFF'])test(n+' JSON decode / topology',()=>{const d=load(n);assert.ok(d.parts.length);if(n.slice(0,2)<='05')assert.ok(Object.keys(electricalNodes(d.parts,d.wires,d.junctions).pinNodes).length);else assert.ok(capture(n,1).history.length===1)})
test('DMM signed differential',()=>{assert.equal(difference(5,2.5),2.5);assert.equal(difference(2.5,5),-2.5);assert.equal(difference(2.5,2.5),0)})
test('DMM missing/nonfinite unavailable',()=>{for(const x of [undefined,null,NaN,Infinity,'2']){assert.equal(difference(x,0),null);assert.equal(finite(x),null)}})
test('DMM CSV preserves sign and SI unit',()=>{assert.equal(meterCsv('current','D3.A',.002905),'mode,selection,value,unit\ncurrent,"D3.A",0.002905,A');assert.ok(meterCsv('voltage','N1 "red"',-2.5).includes('"N1 ""red"""'))})
test('DMM SPICE terminal mapping (synthetic response)',()=>{const d=load('03_Meter_LED'),p=d.parts.filter(p=>p.kind!==1),i=p.findIndex(x=>x.kind===7);const r={mode:'op',element_currents:[{element_index:i,currents:[.002905,-.002905]}]};const c=spiceMeterCurrents(d,r);assert.equal(c.length,2);assert.ok(c[0].label.includes('.A'));assert.ok(c[1].label.includes('.K'));assert.equal(c[1].value,-.002905);assert.deepEqual(spiceMeterCurrents(d,{...r,mode:'tran'}),[]);assert.deepEqual(spiceMeterCurrents(d,{mode:'op'}),[])})
test('DMM divider network source and resistors',()=>{const d=load('02_Meter_Divider');const {circuit}=buildNetlist(d.parts,d.wires,d.junctions);assert.equal(circuit.components.filter(c=>c.type==='resistor').length,2);assert.equal(circuit.components.find(c=>c.type==='dc_source').parameters.voltage,5)})
test('Generator valid limits',()=>{assert.deepEqual(generatorSettings('2','2000','.005'),{amplitude:2,frequency:2000,duration:.005});assert.equal(generatorSettings('0','.01','.000001').amplitude,0);assert.equal(generatorSettings('1000','1000000','10').duration,10)})
test('Generator rejects invalid inputs',()=>{for(const args of [['','1000','.01'],['-1','1000','.01'],['1001','1000','.01'],['1','0','.01'],['1','1000001','.01'],['1','1000','0'],['1','1000','11'],['1','NaN','.01']])assert.throws(()=>generatorSettings(...args))})
test('Scope sine frequency/RMS (synthetic samples)',()=>{const x=Array.from({length:1001},(_,i)=>i/100000),y=x.map(t=>2*Math.sin(2*Math.PI*1000*t)),m=measure(x,y);near(m.frequency,1000,.1);near(m.vpp,4,.01);near(m.rms,Math.SQRT2,.002)})
test('Scope RC relative phase (synthetic samples)',()=>{const x=Array.from({length:1001},(_,i)=>i/100000),a=x.map(t=>Math.sin(2*Math.PI*1000*t)),b=x.map(t=>.84673*Math.sin(2*Math.PI*1000*t-.561));near(phaseRelative(measure(x,b),measure(x,a)),-32.14,.2)})
test('Scope rejects nonmonotonic samples',()=>assert.equal(measure([0,1,1],[0,1,0]),null))
test('Analyzer clock capture and CSV',()=>{const s=capture('06_Analyzer_Clock',4),id=s.history[0].result.probes[0].id,r=logicRows(s.history,[id]);assert.deepEqual(r.map(x=>x.values[0]),['1','0','1','0']);assert.equal(logicCsv(s.history,[id]),`tick,P${id}\n1,1\n2,0\n3,1\n4,0`)})
test('Analyzer counter overflow capture',()=>{const s=capture('07_Analyzer_Counter',31),ids=s.history[0].result.probes.map(p=>p.id),r=logicRows(s.history,ids);assert.equal(r.at(-2).values.join(''),'1111');assert.equal(r.at(-1).values.join(''),'0000')})
test('Analyzer Z and missing probe preserved',()=>{const s=capture('08_Analyzer_High_Impedance',1),id=s.history[0].result.probes[0].id;assert.deepEqual(logicRows(s.history,[id,999999])[0].values,['Z','X'])})
test('Analyzer bounded history',()=>{const s=capture('06_Analyzer_Clock',150);assert.equal(s.history.length,128);assert.equal(s.history[0].tick,23)})
console.log(`${count} instrument tests PASS`)
