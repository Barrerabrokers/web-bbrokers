const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),ts=require('typescript');
function load(file,mocks={},extras={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:id=>mocks[id]||(id.startsWith('@/')?load(id.slice(2)+'.ts',mocks,extras):require(id)),console,Date,process,Set,Map,Intl,AbortSignal,...extras});return module.exports;}
const search=load('lib/mia-agent-search.ts'),profile=load('lib/mia-form-profile.ts',{'@/lib/database-pool':{}});
const project={name:'Alpha Place Libertador',neighborhood:'Núñez',address:'Libertador',slug:'alpha-place-libertador'};
const quotes=[{project:project.name,rooms:1,unit:'101',price:90000,currency:'USD'},{project:project.name,rooms:2,unit:'203',price:147913,currency:'USD'},{project:'Otro',rooms:2,unit:'301',price:50000,currency:'USD'}];
const entry=load('lib/mia-entry-opening.ts',{'@/lib/mia-entry-financing':{loadMiaFinancingQuotes:async()=>({quotes})}});
function crm(){return profile.miaLeadForm({first_name:'Juanjo',last_name:'WhatsApp',source:'Meta Lead Ads',project:project.name,meta_properties:{meta_form_submissions:JSON.stringify([{fields:{full_name:'Juanjo Liprandi',tipo_de_departamento:'Dos Ambientes',presupuesto:'Anticipo 80.000 + Cuotas 4.000 USD',plazo_de_compra:'1-2 meses',barrio:'Núñez'}}])}});}
const mocks={'@/lib/database-pool':{},'@/lib/mia-agent-memory':{},'@/lib/mia-learnings':{},'@/lib/mia-reservation-request':{},'@/lib/mia-opportunities':{loadMiaOpportunities:async()=>[project]},'@/lib/mia-entry-financing':{loadMiaFinancingQuotes:async()=>({quotes})},'@/lib/whatsapp-ai-provider':{generateGroqCustomerReply:async()=>{throw Error('disabled');}}};
test('Juanjo CRM form: exact TEXT 1, complete name, known fields, matched real-source fixture price, three buttons',async()=>{
 let memory=profile.recoverMiaForm(search.emptyAgentMemory(),[],crm(),[project]);
 const result=await load('lib/mia-value-first.ts',mocks).runMiaValueFirst([{direction:'inbound',content:'Hola'}],{},'',{memory,persistProfile:false});
 assert.equal(result.reply,'Hola Juanjo Liprandi, soy MIA de Barrera Brokers. Gracias por completar el formulario.\n\nVi que te interesa un Dos Ambientes en Alpha Place Libertador, en Núñez, para avanzar en 1-2 meses.\n\nLa unidad 203 de 2 ambientes figura en lista a USD 147.913. ¿Querés que te pase disponibilidad y valores actualizados?');
 assert.equal(entry.miaOpeningButtons(result.reply).map(b=>b.title).join('|'),'Ver disponibilidad|Coordinar visita|Hablar con asesor');
 assert.equal(result.memory.preferences.down.amount,80000);assert.equal(result.memory.preferences.monthly.amount,4000);assert.equal(result.memory.form.origin,'Meta Lead Ads');
 assert.doesNotMatch(result.reply,/90.000|50.000|80.000|Hola Juanjo,/);
});
test('empty lead: exact TEXT 2; button replies continue the flow without repeating opening',async()=>{
 const api=load('lib/mia-value-first.ts',mocks),messages=[{direction:'inbound',content:'Hola'}];
 const first=await api.runMiaValueFirst(messages,{},'',{persistProfile:false});assert.equal(first.reply,entry.MIA_EMPTY_OPENING);
 assert.equal(entry.miaOpeningButtons(first.reply).map(b=>b.title).join('|'),'Invertir|Para vivir|Hablar con asesor');
 for(const [answer,purpose] of [['Invertir','investment'],['Para vivir','living']]){
  const next=await api.runMiaValueFirst([...messages,{direction:'outbound',content:first.reply},{direction:'inbound',content:answer}],{},'',{memory:first.memory,persistProfile:false});
  assert.equal(next.memory.preferences.purpose,purpose);assert.match(next.reply,/catálogo vigente/);assert.doesNotMatch(next.reply,/Para qué estás buscando|Cómo te llamo/);
 }
});
test('missing or wrong-typology quote is omitted; no empty placeholders or duplicate question',async()=>{
 const memory=profile.recoverMiaForm(search.emptyAgentMemory(),[],crm(),[project]);
 const missing=load('lib/mia-entry-opening.ts',{'@/lib/mia-entry-financing':{loadMiaFinancingQuotes:async()=>({quotes:quotes.filter(q=>q.rooms===1)})}});
 const text=await missing.miaEntryOpening(memory,[project]);assert.doesNotMatch(text,/USD|undefined|null|\{\{/);assert.equal((text.match(/\?/g)||[]).length,1);
 assert.equal(entry.miaHasForm({name:'Nombre WhatsApp'}),false);assert.equal(entry.miaHasForm({hasFormData:false,nameFromForm:true}),false);
});
test('actual Cloud API payload carries buttons and preserves 133010 error semantics',async()=>{
 let payload;let reject=false;const sender=load('lib/whatsapp-send.ts',{}, {fetch:async(_,options)=>{payload=JSON.parse(options.body);return reject?Response.json({error:{code:133010}},{status:400}):Response.json({messages:[{id:'wamid.test'}]});}});
 await sender.deliverWhatsAppText({token:'test',phoneNumberId:'123'},'5491100000000',entry.MIA_EMPTY_OPENING,'v23.0',entry.MIA_ENTRY_BUTTONS.empty);
 assert.equal(payload.type,'interactive');assert.equal(payload.interactive.body.text,entry.MIA_EMPTY_OPENING);assert.equal(payload.interactive.action.buttons.length,3);
 assert.equal(entry.miaEntryButtonText(payload.interactive.action.buttons[0].reply.id),'Invertir');assert.equal(entry.miaEntryButtonText('unknown'),undefined);
 reject=true;await assert.rejects(sender.deliverWhatsAppText({token:'test',phoneNumberId:'123'},'5491100000000',entry.MIA_EMPTY_OPENING,'v23.0',entry.MIA_ENTRY_BUTTONS.empty),e=>e.code===133010);
});
test('all intention buttons persist on the linked lead, with stale-turn guard',async()=>{
 const writes=[];const sql=async(strings,...values)=>writes.push({query:strings.join('?'),values});sql.json=x=>x;
 const store=load('lib/mia-entry-intention.ts',{'@/lib/database-pool':{getSharedDatabase:()=>sql,releaseSharedDatabase:async()=>{}}});
 for(const text of ['Invertir','Para vivir','Hablar con asesor'])await store.recordMiaEntryIntention('conversation','wamid',text);
 assert.equal(writes.map(w=>w.values[0].intencion).join('|'),'invertir|para_vivir|hablar_con_asesor');
 assert.ok(writes.every(w=>/c.lead_id=l.id/.test(w.query)&&/NOT EXISTS/.test(w.query)));await store.recordMiaEntryIntention('c','i','Hola');assert.equal(writes.length,3);
});
test('customer Pablo Barrera is never replaced by the generic commercial-agent label',async()=>{
 const memory=profile.recoverMiaForm(search.emptyAgentMemory(),[],{...crm(),name:'Pablo Barrera'},[project]);
 const result=await load('lib/mia-value-first.ts',mocks).runMiaValueFirst([{direction:'inbound',content:'Hola'}],{},'',{memory,persistProfile:false});
 assert.match(result.reply,/^Hola Pablo Barrera,/);
});
test('availability acceptance uses same typology, with no repeated qualification',async()=>{
 const memory=profile.recoverMiaForm(search.emptyAgentMemory(),[],crm(),[project]),api=load('lib/mia-value-first.ts',mocks);
 const first=await api.runMiaValueFirst([{direction:'inbound',content:'Hola'}],{},'',{memory,persistProfile:false});
 for(const content of ['Ver disponibilidad','Si']){
 const reply=await api.runMiaValueFirst([{direction:'outbound',content:first.reply},{direction:'inbound',content}],{},'',{memory:first.memory,persistProfile:false});
 assert.match(reply.reply,/unidad 203 de 2 ambientes/);assert.doesNotMatch(reply.reply,/vivir o para invertir|presupuesto|90.000|50.000/);
 }
});
test('advisor and visit menu titles enter the existing handoff and scheduling routes',()=>{
 assert.equal(load('lib/whatsapp-sales-policy.ts').requestsHuman('Hablar con asesor'),true);
 assert.equal(load('lib/whatsapp-sales-policy.ts').requestsHuman('No quiero hablar con asesor'),false);
 assert.equal(load('lib/mia-meeting-policy.ts').meetingIntent('Coordinar visita'),true);
});
test('CRM read failure does not pretend the lead has no form data',async()=>{
 const api=load('lib/mia-value-first.ts',{...mocks,'@/lib/database-pool':{getSharedDatabase:()=>async()=>{throw Error('CRM unavailable');},releaseSharedDatabase:async()=>{}}});
 await assert.rejects(()=>api.runMiaValueFirst([{direction:'inbound',content:'Hola'}],{},'',{conversationId:'conv',persistProfile:false}),/CRM unavailable/);
});
