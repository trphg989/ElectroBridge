const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const ts=require('typescript');const Module=require('node:module');
const old=Module._extensions['.ts'];Module._extensions['.ts']=(mod,file)=>{mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file)};
const {idealADC,sensorVoltage}=require('../src/arduinoAnalog.ts');
if(old)Module._extensions['.ts']=old;else delete Module._extensions['.ts'];
test('10-bit ADC limits and midpoint',()=>{assert.deepEqual([0,1.25,2.5,3.75,5].map(v=>idealADC(v)),[0,256,512,768,1023])});
test('sensor models',()=>{assert.equal(sensorVoltage({mode:'pot',value:50}),2.5);assert.equal(sensorVoltage({mode:'light',value:80}),4);assert.equal(sensorVoltage({mode:'lm35',value:25}),.25);assert.equal(sensorVoltage({mode:'voltage',value:1.2}),1.2)});
test('input validation and reference saturation',()=>{assert.throws(()=>sensorVoltage({mode:'voltage',value:6}));assert.throws(()=>sensorVoltage({mode:'pot',value:NaN}));assert.throws(()=>idealADC(1,0));assert.equal(idealADC(1.1,1.1),1023)});
