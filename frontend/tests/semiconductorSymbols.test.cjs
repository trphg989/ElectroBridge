const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const Module=require('node:module');
// Render the JSX tree without requiring a browser or React DOM.
const oldTs=Module._extensions['.ts'],oldTsx=Module._extensions['.tsx'],oldLoad=Module._load;
const compile=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
Module._extensions['.ts']=compile;Module._extensions['.tsx']=compile;
const jsx=(type,props)=>({type,props});
Module._load=function(name,...args){return name==='react/jsx-runtime'?{jsx,jsxs:jsx,Fragment:'fragment'}:oldLoad.call(this,name,...args)};
let library,models,Symbol,Preview;
try {({library,semiconductorModels:models}=require('../src/virtualLabLibrary.ts'));({default:Symbol,ComponentSymbolPreview:Preview}=require('../src/SchematicSymbol.tsx'));}
finally {if(oldTs)Module._extensions['.ts']=oldTs;else delete Module._extensions['.ts'];if(oldTsx)Module._extensions['.tsx']=oldTsx;else delete Module._extensions['.tsx'];Module._load=oldLoad;}
const walk=(n)=>!n||typeof n!=='object'?[]:Array.isArray(n)?n.flatMap(walk):[n,...walk(n.props?.children)];
const paths=k=>walk(Symbol({kind:k})).filter(n=>n.type==='path').map(n=>n.props.d);
test('all semiconductor previews reuse the canvas component',()=>{for(const k of [...Object.keys(models).map(Number),12]){const p=Preview({kind:k,value:library[k].value});assert.equal(p.type,'svg');assert.equal(p.props.children.type,Symbol);assert.equal(p.props.children.props.kind,k);assert.ok(paths(k).length>0)}});
test('generic and named transistor leads preserve existing terminal geometry',()=>{for(const k of [8,9,10,11,21,22,23,24,25,26,27,28]){const [a,b,c]=library[k].pins;assert.deepEqual([a.x,b.x,c.x],k<14?[-50,50,50]:[-90,90,90]);assert.deepEqual([a.y,b.y,c.y],k<14?[0,-20,20]:[0,-10,10]);const d=paths(k)[0];assert.ok(d.includes(`M${a.x} 0H`));assert.equal(d.split(`H${b.x}`).length-1,2);if(k>=21){assert.ok(d.includes(`V${b.y}H${b.x}`));assert.ok(d.includes(`V${c.y}H${c.x}`))}}});
test('polarity variants and diode families have distinct artwork',()=>{for(const [a,b] of [[8,9],[10,11],[17,19],[17,20],[19,20]])assert.notDeepEqual(paths(a),paths(b));for(const [a,b] of [[21,22],[21,23],[24,25],[26,27]])assert.deepEqual(paths(a),paths(b));for(const k of [17,18,19,20]){assert.deepEqual(library[k].pins.map(p=>[p.x,p.y]),[[-90,0],[90,0]]);assert.ok(paths(k)[0].includes('M-90 0H'));assert.ok(paths(k)[0].endsWith('H90'))}});
test('op amp retains five terminals and existing multi-pin ICs retain block artwork',()=>{assert.deepEqual(library[12].pins.map(p=>[p.name,p.x,p.y]),[['+',-50,-20],['−',-50,20],['OUT',50,0],['V+',0,-40],['V−',0,40]]);for(const k of [29,30,31])assert.ok(walk(Symbol({kind:k})).some(n=>n.type==='rect'));assert.equal(Preview({kind:29}),null)});
