const {test}=require('node:test'),assert=require('node:assert/strict');
const ts=require('typescript'),fs=require('fs');
function moduleFor(file){const api={};new Function('exports',ts.transpileModule(fs.readFileSync('lib/'+file+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(api);return api}
const {personalize,recipients,broadcastTemplate}=moduleFor('broadcast-policy');
const {phone}=moduleFor('wesurf-event');
test('deduplicate Argentine mobile variants per campaign and omit missing phone',()=>{
 const rows=['541112345678','+54 9 11 12345678','-','011 15 1234 5678',''].map(phone=>({phone,country_code:'+54'}));
 assert.equal(recipients(rows,phone).length,1);
 assert.equal(recipients(rows,phone)[0].number,'5491112345678');
});
test('personalize and isolate campaigns',()=>{
 assert.equal(personalize('Hola, {{nombre}} 🥂','Ana María Ruiz'),'Hola, Ana María Ruiz 🥂');
 assert.equal(personalize('Hola, {{nombre}} 🥂',''),'Hola 🥂');
 assert.equal(personalize('Bienvenidos','Ana'),'Bienvenidos');
 assert.notEqual(broadcastTemplate('abc','Hola').key,broadcastTemplate('def','Hola').key);
});
