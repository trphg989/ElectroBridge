// Run after npm install: node --test tests/arduinoEngine.test.cjs
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const ts=require('typescript');const Module=require('node:module');
const old=Module._extensions['.ts'];Module._extensions['.ts']=(mod,file)=>{mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file)};
const {parseIntelHex,BLINK_HEX,INPUT_HEX}=require('../src/arduinoHex.ts');const {ArduinoEngine}=require('../src/arduinoEngine.ts');
if(old)Module._extensions['.ts']=old;else delete Module._extensions['.ts'];
test('HEX sample word order and validation',()=>{assert.equal(parseIntelHex(BLINK_HEX)[0],0x9a25);assert.equal(parseIntelHex(INPUT_HEX)[5],0xcffb);assert.throws(()=>parseIntelHex(':00000001FF'));assert.throws(()=>parseIntelHex(BLINK_HEX.replace('9A','9B')));assert.throws(()=>parseIntelHex(BLINK_HEX.split('\n').slice(0,-1).join('\n')))});
test('native Blink toggles D13 after delay',()=>{const e=new ArduinoEngine(BLINK_HEX);e.runCycles(20);assert.equal(e.snapshot().pins[13].level,true);for(let i=0;i<16;i++)e.runCycles(500000);assert.equal(e.snapshot().pins[13].level,false)});
test('native firmware mirrors external D2 to D13',()=>{const e=new ArduinoEngine(INPUT_HEX);e.setD2(true);e.runCycles(100);assert.equal(e.snapshot().pins[13].level,true);e.setD2(false);e.runCycles(100);assert.equal(e.snapshot().pins[13].level,false)});
test('fresh engine resets cycle and pins',()=>{const e=new ArduinoEngine(BLINK_HEX);e.runCycles(100);const reset=new ArduinoEngine(BLINK_HEX);assert.equal(reset.snapshot().cycles,0);assert.equal(reset.snapshot().pins[13].level,false)});
test('cycle budget is bounded',()=>{const e=new ArduinoEngine(BLINK_HEX);assert.throws(()=>e.runCycles(Infinity));assert.throws(()=>e.runCycles(500001))});
