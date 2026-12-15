const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const {gateValue,solveDigital}=require(path.resolve(process.argv[2],'digitalLogic.js'));const {decode}=require(path.resolve(process.argv[2],'workspaceProject.js'));
let count=0;function test(name,fn){fn();count++;console.log('PASS',name)}
const gates={AND:'0001',OR:'0111',NOT:'1100',NAND:'1110',NOR:'1000',XOR:'0110',XNOR:'1001'};
for(const [gate,table] of Object.entries(gates))for(let i=0;i<4;i++)test(`${gate} ${i>>1}${i&1}`,()=>assert.equal(gateValue(gate,String(i>>1),String(i&1)),table[i]));
for(const [g,a,b,v] of [['AND','0','Z','0'],['OR','1','X','1'],['XOR','1','Z','X'],['NOT','Z','0','X']])test(`${g} unknown ${a}${b}`,()=>assert.equal(gateValue(g,a,b),v));
const dir=process.argv[3];if(dir){const expected=['0','1','0','1','0','1','0','1','0','1','1','0','0','X','X'];for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.json')).sort()){const n=Number(name.slice(0,2));test(name,()=>{const d=decode(fs.readFileSync(path.join(dir,name),'utf8'));if(n===16||n===17){assert.throws(()=>solveDigital(d),n===16?/feedback/:/Mixed analog/);return}const r=solveDigital(d);assert.equal(r.probes[0].value,expected[n-1]);if(n===14||n===15)assert.ok(r.issues.length);else assert.equal(r.issues.length,0);if(n<=12){d.parts[0].value='0';const r2=solveDigital(d);const table=gates[n<=7?['AND','OR','NOT','NAND','NOR','XOR','XNOR'][n-1]:['NAND','AND','OR','XOR','NOT'][n-8]];assert.equal(r2.probes[0].value,table[0]);}})}}
console.log(`${count} tests PASS`)
