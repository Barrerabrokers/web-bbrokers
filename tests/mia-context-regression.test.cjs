const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(file,mocks={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:id=>mocks[id]||(id.startsWith('@/')?load(id.slice(2)+'.ts',mocks):require(id)),console,Date,process,Set,Map,Intl});return module.exports;}
const search=load('lib/mia-agent-search.ts');
const formApi=load('lib/mia-form-profile.ts',{'@/lib/database-pool':{}});
const alpha={name:'Alpha Place Libertador',slug:'alpha-place-libertador',neighborhood:'Núñez',months:24,status:'en_construccion'},near={name:'Proyecto de prueba Cañitas',slug:'prueba-canitas',neighborhood:'Cañitas',months:12,status:'en_construccion'};
const form='Full name: Casa Ejemplo\nQue departamento te interesa?: Dos Ambientes\nCual es tu presupuesto?: Anticipo 80.000 + Cuotas de 4.000 (USD)\nPlazo de compra: 1-2 meses\nDesarrollo: Alpha Place Libertador';
const quote=(project=alpha.name)=>({project,unit:'203',currency:'USD',price:138000,rooms:2,down:54000,months:30,installment:2800});
function engine(catalog=[alpha,near],quotes=[quote(),quote(near.name)],extra={}){
 return load('lib/mia-value-first.ts',{'@/lib/database-pool':{},'@/lib/mia-agent-memory':{},'@/lib/mia-learnings':{},'@/lib/mia-reservation-request':{},'@/lib/mia-neighborhood-store':{loadMiaPublishedNeighborhoodProjects:async()=>[]},'@/lib/mia-opportunities':{loadMiaOpportunities:async()=>catalog},'@/lib/mia-entry-financing':{loadMiaFinancingQuotes:async p=>({quotes:quotes.filter(q=>q.project===p.name),text:''})},'@/lib/whatsapp-ai-provider':{generateGroqCustomerReply:async()=>{throw Error('Provider unavailable');}},...extra});
}
test('submitted full name wins against CRM/WhatsApp; stored submissions survive shortened history',()=>{
 const lead=formApi.miaLeadForm({first_name:'jose',last_name:'WhatsApp',meta_properties:{whatsapp_form_submissions:JSON.stringify([{fields:{full_name:'Casa Ejemplo',email:'case@example.test'}}])}});
 assert.equal(lead.name,'Casa Ejemplo');
 let memory=search.emptyAgentMemory();memory.form={name:'Casa'};
 memory=formApi.recoverMiaForm(memory,[],lead,[alpha]);assert.equal(memory.form.name,'Casa Ejemplo');
 assert.match(formApi.miaPersonalizedOpening(memory.form),/^Hola Casa Ejemplo,/);
 assert.doesNotMatch(formApi.miaPersonalizedOpening(memory.form),/^Hola Casa,/);
});
test('trailing USD applies to down and monthly, Spanish room names work, absent/mixed currencies are not guessed',()=>{
 for(const budget of ['Anticipo 80.000 + Cuotas 4.000 USD','Anticipo 80.000 + Cuotas de 4.000 (USD)']){
 const m=formApi.recoverMiaForm(search.emptyAgentMemory(),[],{budget,apartment:'Dos Ambientes'},[]);
 assert.equal(m.preferences.down.amount,80000);assert.equal(m.preferences.monthly.amount,4000);assert.equal(m.preferences.rooms[0],2);assert.equal(m.preferences.total,null);
 }
 assert.equal(formApi.recoverMiaForm(search.emptyAgentMemory(),[],{budget:'Anticipo 80.000 + Cuotas 4.000'},[]).preferences.down,null);
 const mixed=formApi.recoverMiaForm(search.emptyAgentMemory(),[],{budget:'Anticipo USD 80.000 + Cuotas ARS 4.000'},[]);assert.equal(mixed.preferences.down.currency,'USD');assert.equal(mixed.preferences.monthly.currency,'ARS');
});
test('exact sequence survives provider failure and a memory serialize/reload at every turn',async()=>{
 let memory=search.emptyAgentMemory();const messages=[],replies=[];
 for(const content of [form,'Si','Invertir','Si tiene algo en cañitas']){
 messages.push({direction:'inbound',content});const result=await engine().runMiaValueFirst(messages,{},'',{memory,persistProfile:false});
 memory=search.agentMemorySchema.parse(JSON.parse(JSON.stringify(result.memory)));replies.push(result.reply);messages.push({direction:'outbound',content:result.reply});
 assert.equal((result.reply.match(/\?/g)||[]).length,1);assert.doesNotMatch(result.reply,/Hola Casa,|Necesito confirmar a qué desarrollo|Seguimos desde lo que ya me contaste/);
 }
 assert.match(replies[0],/^Hola Casa Ejemplo,/);assert.doesNotMatch(replies[0],/80.000/);assert.match(replies[0],/1-2 meses/);
 assert.match(replies[1],/unidad 203/);assert.match(replies[2],/80.000.*4.000.*54.000.*2.800/s);assert.match(replies[2],/supera ambos/);
 assert.match(replies[3],/Cañitas.*54.000.*2.800/s);assert.equal(memory.confirmedProject.name,alpha.name);assert.equal(memory.preferences.projects.length,0);
 const recovered=formApi.recoverMiaForm(memory,[],{project:alpha.name},[alpha,near]);assert.equal(recovered.preferences.projects.length,0);assert.equal(recovered.preferences.neighborhoods[0],'Las Cañitas');
});
test('no neighborhood inventory offers a concrete nearby option without silently changing zone',async()=>{
 const memory=formApi.recoverMiaForm(search.emptyAgentMemory(),[{direction:'inbound',content:form}],{},[alpha]);
 const result=await engine([alpha,{...near,name:'Alternativa Belgrano',neighborhood:'Belgrano'}],[]).runMiaValueFirst([{direction:'inbound',content:'Si tiene algo en cañitas'}],{},'',{memory,persistProfile:false});
 assert.match(result.reply,/No encontré desarrollos en Las Cañitas/);assert.match(result.reply,/Alternativa Belgrano/);assert.equal(result.memory.preferences.neighborhoods[0],'Las Cañitas');
});
test('missing financing never turns ad copy or the customer budget into a verified price',async()=>{
 const memory=formApi.recoverMiaForm(search.emptyAgentMemory(),[{direction:'inbound',content:form}],{},[alpha]);
 const result=await engine([alpha],[]).runMiaValueFirst([{direction:'inbound',content:'Invertir'}],{},'',{memory,persistProfile:false});assert.match(result.reply,/No tengo el plan de pago vigente/);assert.doesNotMatch(result.reply,/54.000|80.000/);
});
test('unknown name is requested once; a neighborhood reply is not learned as a name',async()=>{
 const first=await engine().runMiaValueFirst([{direction:'inbound',content:'Hola'}],{},'',{persistProfile:false});assert.match(first.reply,/Para qué estás buscando/);
 const second=await engine().runMiaValueFirst([{direction:'outbound',content:first.reply},{direction:'inbound',content:'Si tiene algo en cañitas'}],{},'',{memory:first.memory,persistProfile:false});assert.doesNotMatch(second.reply,/Cómo te llamo/);assert.equal(second.memory.form?.name,undefined);assert.match(second.reply,/Cañitas/);
});
test('neighborhood aliases, broader Palermo, and negation are deterministic',()=>{
 const api=load('lib/mia-context-search.ts',{'@/lib/mia-entry-financing':{}});
 assert.equal(api.miaRequestedNeighborhood('Si tiene algo en Las Cañitas',[near]),'Las Cañitas');
 assert.equal(api.miaRequestedNeighborhood('No quiero en Cañitas',[near]),undefined);
 assert.equal(api.miaSameNeighborhood('Palermo Hollywood','Palermo'),true);
 assert.equal(api.miaSameNeighborhood('Palermo','Palermo Hollywood'),false);
});
test('Alpha-style two-line currency headers, bedroom count and exact installments are verified',()=>{
 const api=load('lib/whatsapp-mia-sources.ts',{'@/lib/mia-source-confirmations':{},'@/lib/whatsapp-sales-catalog':{},'@/lib/whatsapp-sales-offers':{}});
 const table={url:'https://docs.google.com/spreadsheets/d/test/edit',text:'Lista de precios',rows:[['DESIGNACION','ESTADO','CANTIDAD DE DORMITORIOS','PRECIO','ANTICIPO 40%','CUOTAS 30'],['','','','USD','USD','USD'],['203','Disponible',1,147913,57913,3000],['104','Disponible','STUDIO',136842,52842,2800],['103','Vendido',1,147913,57913,3000],['102','Disponible',1,175000,100000,3125]].map(row=>row.map(value=>({value})))};
 const qs=api.verifiedSheetQuotes(table,'Alpha');assert.equal(qs.length,3);assert.equal(qs[0].rooms,2);assert.equal(qs[0].down,57913);assert.equal(qs[0].months,30);assert.equal(qs[1].rooms,1);assert.equal(qs[2].down,undefined);
 table.rows[1][5].value='ARS';assert.equal(api.verifiedSheetQuotes(table,'Alpha')[0].down,undefined);
});

test('text prices use a proven sheet number format, not a guessed separator',()=>{
 const api=load('lib/whatsapp-mia-sources.ts',{'@/lib/mia-source-confirmations':{},'@/lib/whatsapp-sales-catalog':{},'@/lib/whatsapp-sales-offers':{}});
 const table={url:'https://docs.google.com/spreadsheets/d/test/edit',text:'Lista',rows:[['DESIGNACION','ESTADO','DORMITORIOS','PRECIO USD','ANTICIPO USD','CUOTAS 30 USD'],['203','Disponible',1,'147,913','57,913','3,000'],['102','Disponible',1,175000,100000,3.125]].map(row=>row.map(value=>({value})))};
 assert.equal(api.verifiedSheetQuotes(table,'Alpha').length,1);
 table.rows[2][3].formatted='175,000';
 const quotes=api.verifiedSheetQuotes(table,'Alpha');assert.equal(quotes[0].down,57913);assert.equal(quotes[0].installment,3000);assert.equal(quotes[1].installment,undefined);
});

test('public projects missing from the commercial index are acknowledged without invented terms',async()=>{
 const memory=formApi.recoverMiaForm(search.emptyAgentMemory(),[{direction:'inbound',content:form}],{},[alpha]);
 const result=await engine([alpha],[],{'@/lib/mia-neighborhood-store':{loadMiaPublishedNeighborhoodProjects:async zone=>{assert.equal(zone,'Las Cañitas');return [{name:'Publicado Cañitas',slug:'publicado'}]}}}).runMiaValueFirst([{direction:'inbound',content:'Si tiene algo en cañitas'}],{},'',{memory,persistProfile:false});
 assert.match(result.reply,/Publicado Cañitas/);assert.match(result.reply,/no tengo su anticipo y cuotas verificados/);assert.doesNotMatch(result.reply,/No encontré|USD/);
});
test('the name question stays one-time when only the last inbound survives in history',async()=>{
 const memory=search.emptyAgentMemory();memory.nameAsked=true;memory.form={project:alpha.name};
 const result=await engine().runMiaValueFirst([{direction:'inbound',content:'Dale'}],{},'',{memory,persistProfile:false});assert.doesNotMatch(result.reply,/Cómo te llamo/);
});
test('confirmed project persists on the lead only when empty; stale turns and manual assignments are protected',async()=>{
 for(const existing of [null,'11111111-1111-4111-8111-111111111111']){
  let updated=false,saved;
  const tx=async(strings,...values)=>{const sql=strings.join('?');
   if(sql.includes('SELECT m.id'))return [{id:'inbound'}];
   if(sql.includes('FOR UPDATE OF l'))return [{id:'lead',development_id:existing,name:existing?'Human assigned project':null}];
   if(sql.includes('SELECT id,name,slug FROM developments'))return [{id:'22222222-2222-4222-8222-222222222222',name:alpha.name}];
   if(sql.includes('UPDATE crm_leads SET development_id'))updated=true;
   if(sql.includes('INSERT INTO crm_whatsapp_agent_settings'))saved=JSON.parse(values[1]);
   return [];
  };
  const api=load('lib/mia-agent-memory.ts',{'@/lib/database-pool':{getSharedDatabase:()=>({begin:fn=>fn(tx)}),releaseSharedDatabase:async()=>{}},'@/lib/mia-commercial-profile':{persistMiaCommercialProfile:async()=>{}}});
  const memory=search.emptyAgentMemory();memory.confirmedProject={name:alpha.name};memory.searchNeighborhood='Las Cañitas';
  assert.equal(await api.writeAgentMemory('conv','scope','inbound',memory),true);assert.equal(updated,!existing);assert.equal(saved.memory.confirmedProject.name,existing?'Human assigned project':alpha.name);assert.equal(saved.memory.searchNeighborhood,'Las Cañitas');
  assert.equal(await api.writeAgentMemory('conv','scope','obsolete',memory),false);
 }
});

test('Palermo → Otro → Dome Palermo resolves before qualification, persists reload and beats the old form',async()=>{
 const dome={...alpha,name:'Dome Palermo',slug:'dome-palermo',neighborhood:'Palermo',address:'Dirección de fixture'},beruti={...alpha,name:'Beruti',slug:'beruti',neighborhood:'Palermo'};
 let memory=search.emptyAgentMemory();memory.form={name:'Nombre Completo',project:alpha.name};memory.confirmedProject={name:alpha.name};const messages=[];
 for(const [i,content] of ['Palermo','Otro','Dome Palermo'].entries()){
  messages.push({direction:'inbound',content});const r=await engine([alpha,dome,beruti],[]).runMiaValueFirst(messages,{},'',{memory,persistProfile:false});
  memory=search.agentMemorySchema.parse(JSON.parse(JSON.stringify(r.memory)));messages.push({direction:'outbound',content:r.reply});
  assert.doesNotMatch(r.reply,/Necesito confirmar a qué desarrollo|Seguimos desde lo que ya me contaste|Cómo te llamo/);
  assert.equal((r.reply.match(/\?/g)||[]).length,1);
  if(i===0){assert.match(r.reply,/Palermo/);assert.doesNotMatch(r.reply,/Alpha Place/);}
  if(i===1){assert.match(r.reply,/Alpha Place.*Dome Palermo.*Beruti/s);assert.equal(memory.confirmedProject,undefined);}
  if(i===2){assert.match(r.reply,/Dome Palermo está en Dirección de fixture, Palermo/);assert.equal(memory.confirmedProject.name,dome.name);}
 }
 memory=formApi.recoverMiaForm(memory,[],{project:alpha.name,developmentId:'11111111-1111-4111-8111-111111111111'},[alpha,dome]);assert.equal(memory.confirmedProject.name,dome.name);
 const r=await engine([alpha,dome],[]).runMiaValueFirst([...messages,{direction:'inbound',content:'Sí'}],{},'',{memory,persistProfile:false});assert.equal(r.memory.confirmedProject.name,dome.name);assert.match(r.reply,/Dome Palermo/);
});
test('aliases normalize accents/spaces and reject ambiguous short names',()=>{
 const api=load('lib/mia-project-resolution.ts');const dome={...alpha,name:'Dome Palermo',slug:'dome-palermo'},beruti={...alpha,name:'Beruti',slug:'beruti'};
 assert.equal(api.resolveMiaProject('  DÓME   Palermo ',[dome]).name,dome.name);assert.equal(api.resolveMiaProject('dome',[dome]).name,dome.name);assert.equal(api.resolveMiaProject('Torre Beruti',[beruti]).name,beruti.name);
 assert.equal(api.resolveMiaProject('dome',[dome,{...dome,name:'Dome Belgrano',slug:'dome-belgrano'}]),undefined);
});
test('explicit selection/reset update the lead, while a stale inbound cannot overwrite it',async()=>{
 for(const selection of ['selected','cleared']){
  let saved,updates=[];const tx=async(strings,...values)=>{const q=strings.join('?');if(q.includes('SELECT m.id'))return [{id:'current'}];if(q.includes('FOR UPDATE OF l'))return [{id:'lead',development_id:'old',name:'Old'}];if(q.includes('SELECT id,name,slug'))return [{id:'22222222-2222-4222-8222-222222222222',name:'Dome Palermo',slug:'dome-palermo'}];if(q.includes('UPDATE crm_leads SET development_id'))updates.push(values);if(q.includes('INSERT INTO crm_whatsapp_agent_settings'))saved=JSON.parse(values[1]);return [];};
  const api=load('lib/mia-agent-memory.ts',{'@/lib/database-pool':{getSharedDatabase:()=>({begin:fn=>fn(tx)}),releaseSharedDatabase:async()=>{}},'@/lib/mia-commercial-profile':{persistMiaCommercialProfile:async()=>{}},'@/lib/mia-dialogue-store':{persistMiaDialogueState:async()=>{}}});
  const memory=search.emptyAgentMemory();memory.projectSelection=selection;memory.confirmedProject=selection==='selected'?{name:'Dome Palermo'}:undefined;
  assert.equal(await api.writeAgentMemory('conv','scope','current',memory),true);assert.equal(updates.length,1);assert.equal(saved.memory.projectSelection,selection);if(selection==='selected')assert.equal(saved.memory.confirmedProject.id,'22222222-2222-4222-8222-222222222222');
  assert.equal(await api.writeAgentMemory('conv','scope','stale',memory),false);assert.equal(updates.length,1);
 }
});
test('approved Dome Palermo and Dome aliases resolve Suites, never the other DOME buildings',()=>{
 const api=load('lib/mia-project-resolution.ts');const suites={...alpha,name:'DOME Suites & Residence',slug:'dome-suites-residence',address:'Humboldt 2329'},beruti={...alpha,name:'DOME Beruti',slug:'dome-beruti'};
 for(const text of ['Dome Palermo','DOME','  dóme   palermo '])assert.equal(api.resolveMiaProject(text,[beruti,suites]).name,suites.name);
 assert.equal(api.resolveMiaProject('Torre Beruti',[beruti,suites]).name,beruti.name);
});
test('neighborhood housing options do not quote an accessory unit without a residential typology',async()=>{
 const p={...near,neighborhood:'Palermo'};const m=search.emptyAgentMemory();m.form={name:'Nombre Completo'};
 const r=await engine([p],[{...quote(p.name),unit:'CABANA 03',rooms:undefined,down:1000},quote(p.name)]).runMiaValueFirst([{direction:'inbound',content:'Palermo'}],{},'',{memory:m,persistProfile:false});assert.doesNotMatch(r.reply,/CABANA/);assert.match(r.reply,/203/);
});

test('Dome Palermo general availability reads its unit list and never appends a meeting claim',async()=>{
 const dome={name:'DOME Suites & Residence',slug:'dome-suites-residence',address:'Humboldt 2329',neighborhood:'Palermo Hollywood',months:0};
 for(const quotes of [[{...quote(dome.name),unit:'TEST-204'}],[{...quote(dome.name),unit:'TEST-204',rooms:undefined}],[]]){
  const result=await engine([dome],quotes).runMiaValueFirst([{direction:'outbound',content:'Seguimos por acá.'},{direction:'inbound',content:'Dome Palermo quedan unidades?'}],{},'',{memory:search.emptyAgentMemory(),persistProfile:false,offerMeeting:async()=>{throw Error('must not offer meeting');}});
  assert.match(result.reply,/DOME Suites & Residence/);assert.doesNotMatch(result.reply,/esa tipología|ya está coordinada|vivir o invertir/);assert.equal((result.reply.match(/\?/g)||[]).length,1);
  if(quotes.length)assert.match(result.reply,/TEST-204.*USD 138.000/);else assert.match(result.reply,/No tengo unidades disponibles verificadas/);
 }
});
