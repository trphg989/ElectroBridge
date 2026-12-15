const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {resetSequence,stepSequence}=require(path.resolve(process.argv[2],'sequentialLogic.js'));const {solveDigital}=require(path.resolve(process.argv[2],'digitalLogic.js'));const {decode}=require(path.resolve(process.argv[2],'workspaceProject.js'));const dir=process.argv[3];let count=0;
function test(name,fn){fn();console.log('PASS',name);count++}
function load(name){return decode(fs.readFileSync(path.join(dir,name+'.json'),'utf8'))}function steps(d,s,n){for(let i=0;i<n;i++)s=stepSequence(d,s);return s}function probes(d,s){return solveDigital(d,s.bits).probes.map(p=>p.value).join('')}
for(const [name,expected] of [['01_DFF','10'],['02_JK_Toggle','10'],['03_Counter','1000'],['04_74HC595','000000000'],['05_CD4017','01000000001'],['06_DFF_Reset','01'],['07_Counter_Disabled','0000'],['08_74HC595_OE','ZZ'],['09_CD4017_Inhibit','10'],['10_Clock','1']])test(name,()=>{const d=load(name);assert.equal(probes(d,steps(d,resetSequence(d),1)),expected)});
test('DFF holds on falling edge',()=>{const d=load('01_DFF');let s=steps(d,resetSequence(d),1);d.parts[1].value='0';s=steps(d,s,1);assert.equal(probes(d,s),'10');s=steps(d,s,1);assert.equal(probes(d,s),'01')});
test('JK toggles on rising edges',()=>{const d=load('02_JK_Toggle');assert.equal(probes(d,steps(d,resetSequence(d),3)),'01')});
test('Counter wraps after 16 rising edges',()=>{const d=load('03_Counter');assert.equal(probes(d,steps(d,resetSequence(d),31)),'0000')});
test('CD4017 wraps after ten rising edges',()=>{const d=load('05_CD4017');assert.equal(probes(d,steps(d,resetSequence(d),19)),'10000000001')});
test('595 shifts then latches on separate rising edge',()=>{const d=load('04_74HC595');let s=steps(d,resetSequence(d),3);assert.deepEqual(s.shift[1].slice(0,3),['1','1','0']);d.parts[3].value='1';s=steps(d,s,1);assert.equal(probes(d,s),'110000000')});
test('595 clears shift register but holds latch',()=>{const d=load('04_74HC595');let s=steps(d,resetSequence(d),1);d.parts[3].value='1';s=steps(d,s,1);d.parts[4].value='0';s=steps(d,s,1);assert.equal(probes(d,s),'100000000');assert.ok(s.shift[1].every(v=>v==='0'))});
test('Clock alternates and history capped',()=>{const d=load('10_Clock');const s=steps(d,resetSequence(d),150);assert.equal(probes(d,s),'0');assert.equal(s.history.length,128)});
test('DFF reset at sampled falling edge',()=>{const d=load('01_DFF');let s=steps(d,resetSequence(d),1);d.parts[3].value='1';s=steps(d,s,1);assert.equal(probes(d,s),'01')});
test('Counter enable resumes counting',()=>{const d=load('07_Counter_Disabled');let s=steps(d,resetSequence(d),2);d.parts[3].value='1';s=steps(d,s,1);assert.equal(probes(d,s),'1000')});
test('595 output disable preserves storage',()=>{const d=load('04_74HC595');let s=steps(d,resetSequence(d),1);d.parts[3].value='1';s=steps(d,s,1);d.parts[5].value='1';s=steps(d,s,1);assert.equal(probes(d,s).slice(0,8),'ZZZZZZZZ');d.parts[5].value='0';s=steps(d,s,1);assert.equal(probes(d,s).slice(0,8),'10000000')});
test('Unpowered CD4017 unknown',()=>{const d=load('05_CD4017');d.parts[4].value='0';const s=steps(d,resetSequence(d),1);assert.equal(probes(d,s),'XXXXXXXXXXX');assert.ok(s.history[0].result.issues.length)});
console.log(`${count} sequential tests PASS`)
