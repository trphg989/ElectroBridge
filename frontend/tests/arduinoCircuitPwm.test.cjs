const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const ts=require('typescript');const Module=require('node:module');
const old=Module._extensions['.ts'];Module._extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file);
const {wiredPwm,averagedPwm,weighted,pwmAverage}=require('../src/arduinoCircuitPwm.ts');if(old)Module._extensions['.ts']=old;else delete Module._extensions['.ts'];
const pulse={pin:9,kind:'pulse',duty:.5,hz:490};
test('only wired PWM outputs are measured',()=>{const pins=Array.from({length:20},()=>({state:2,level:false}));pins[9]={state:1,level:true};pins[13]={state:1,level:true};assert.deepEqual(wiredPwm(pins,{9:'N',13:'M'},()=>pulse),[pulse]);});
test('slow blink and multiple fast PWM outputs are not averaged',()=>{assert.equal(averagedPwm([{...pulse,hz:1}]),null);assert.equal(averagedPwm([pulse,{...pulse,pin:10}]),null);assert.equal(averagedPwm([pulse]),pulse)});
test('weighted phase currents and power preserve peaks',()=>{const result=(v,i,p)=>({success:true,component_results:[{component_id:'D3',voltage:v,current:i,power:p}]});const a=pwmAverage(result(0,0,0),result(2,.008451,.016902),.5)[0];assert.equal(a.current,.0042255);assert.equal(a.voltage,1);assert.equal(a.power,.008451);assert.equal(a.peakCurrent,.008451)});
test('unknown wire value stays unknown; reject invalid duty or phase',()=>{assert.equal(weighted(null,1,.5),null);assert.throws(()=>weighted(0,1,2));assert.throws(()=>pwmAverage({success:false},{success:true},.5))});
const {jointPwmPhases,jointWeighted,jointPwmAverage}=require('../src/arduinoCircuitPwm.ts');
const trace=(pin,edges)=>({...pulse,pin,edges:edges.map(([cycle,level])=>({cycle,level}))});
test('correlated PWM edges preserve joint occupancy, including simultaneous transitions',()=>{
 const phases=jointPwmPhases([trace(9,[[0,true],[5,false]]),trace(10,[[0,true],[5,false]])],10,10);
 assert.deepEqual(phases,[{levels:{9:true,10:true},weight:.5},{levels:{9:false,10:false},weight:.5}]);
});
test('different duty cycles and three outputs preserve actual overlap',()=>{
 const phases=jointPwmPhases([trace(9,[[0,true],[2,false]]),trace(10,[[0,true],[8,false]]),trace(11,[[0,false],[5,true]])],10,10);
 assert.equal(phases.length,4);assert.ok(Math.abs(phases.reduce((s,p)=>s+p.weight,0)-1)<1e-10);
 assert.ok(Math.abs(jointWeighted(phases.map(p=>p.levels[9]?5:0),phases.map(p=>p.weight))-1)<1e-10);
 assert.ok(Math.abs(jointWeighted(phases.map(p=>p.levels[10]?5:0),phases.map(p=>p.weight))-4)<1e-10);
});
test('missing history is not extrapolated; channel limit is enforced',()=>{
 assert.deepEqual(jointPwmPhases([trace(9,[[1,true]]),trace(10,[[0,false]])],10,10),[]);
 assert.throws(()=>jointPwmPhases([9,10,11,3].map(p=>trace(p,[[0,true]])),10,10));
});
test('joint results retain observed peaks and unknown values',()=>{
 const result=(v,i)=>({success:true,component_results:[{component_id:'R',voltage:v,current:i,power:v*i}]});
 const a=jointPwmAverage([result(0,0),result(2,.01),result(4,.02)],[.2,.3,.5])[0];
 assert.ok(Math.abs(a.current-.013)<1e-10);assert.equal(a.peakCurrent,.02);assert.equal(jointWeighted([null,1],[.5,.5]),null);
});
