const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const ts=require('typescript');const Module=require('node:module');
const old=Module._extensions['.ts'];Module._extensions['.ts']=(mod,file)=>{mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file)};
const {SerialBuffer,SERIAL_LIMIT,RX_LIMIT}=require('../src/arduinoSerial.ts');
if(old)Module._extensions['.ts']=old;else delete Module._extensions['.ts'];
function emit(b,s){for(const c of s)b.push(c.charCodeAt(0),42)}
test('console preserves output and numeric lines have cycle timestamps',()=>{const b=new SerialBuffer();emit(b,'Ready\r\n12\r\n-0.5\n');assert.equal(b.text,'Ready\r\n12\r\n-0.5\n');assert.deepEqual(b.points,[{cycle:42,value:12},{cycle:42,value:-.5}])});
test('partial and invalid lines are not plotted',()=>{const b=new SerialBuffer();emit(b,'1\n2x\n3');assert.equal(b.points.length,1);emit(b,'\n');assert.equal(b.points[1].value,3)});
test('bounded console, plot, and receive queue',()=>{const b=new SerialBuffer();emit(b,'1\n'.repeat(9000));assert.equal(b.text.length,SERIAL_LIMIT);assert.equal(b.points.length,256);b.enqueue('a'.repeat(RX_LIMIT));assert.throws(()=>b.enqueue('b'));assert.throws(()=>b.enqueue('é'));b.clear();assert.equal(b.text,'');assert.equal(b.points.length,0);assert.equal(b.pending.length,RX_LIMIT)});
test('oversized line is not plotted',()=>{const b=new SerialBuffer();emit(b,'0'.repeat(300)+'\n2\n');assert.equal(b.points.length,1);assert.equal(b.points[0].value,2)});
