const {test}=require('node:test'),assert=require('node:assert/strict');
const ts=require('typescript'),fs=require('fs');
const api={};
new Function('exports',ts.transpileModule(fs.readFileSync('lib/wesurf-event.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(api);
test('Nombre completo y alternativa sin nombre',()=>{
 assert.ok(api.caption('Pablo Barrera').startsWith('Hola, Pablo Barrera 🥂'));
 assert.ok(api.caption('').startsWith('Hola 🥂'));
 assert.equal(api.caption('').includes('{{'),false);
 assert.equal(api.caption('').match(/https:/g).length,1);
});
test('Mismo móvil argentino y teléfono ausente',()=>{
 for(const n of ['011 15 1234 5678','+54 9 11 12345678','541112345678','1112345678'])assert.equal(api.phone(n,'+54'),'5491112345678');
 assert.equal(api.phone('-','54'),'');
});
test('Asistencia, cantidad, rechazo, pausa y precios',()=>{
 for(const [s,k] of [['Sí, confirmo','confirm'],['No puedo ir','decline'],['Mañana por favor','pause'],['¿Quedan unidades?','inventory'],['precio','inventory']])assert.equal(api.classify(s).kind,k);
 assert.equal(api.classify('Somos tres').count,3);
 assert.equal(api.classify('2',true).count,2);
 assert.equal(api.classify('Voy solo').count,0);
});
