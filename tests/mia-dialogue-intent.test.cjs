const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(file,mocks={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:id=>mocks[id]||(id.startsWith('@/')?load(id.slice(2)+'.ts',mocks):require(id)),console,Date,process,Set,Map,Intl});return module.exports;}
const search=load('lib/mia-agent-search.ts'),intent=load('lib/mia-dialogue-intent.ts');
const project={name:'Alpha Place Libertador',slug:'alpha-place-libertador',neighborhood:'Núñez',months:24,status:'en_construccion'};
function engine(extra={}){return load('lib/mia-value-first.ts',{'@/lib/database-pool':{},'@/lib/mia-agent-memory':{},'@/lib/mia-learnings':{},'@/lib/mia-reservation-request':{},'@/lib/mia-opportunities':{loadMiaOpportunities:async()=>[project]},'@/lib/mia-entry-financing':{loadMiaFinancingQuotes:async()=>({quotes:[],text:''}),miaEntryFinancing:async()=> 'No tengo ese dato ahora, te lo confirmo.'},'@/lib/whatsapp-ai-provider':{generateGroqCustomerReply:async()=>{throw Error('No model available');}},...extra});}
const form='Full name: Juan Ejemplo\nDesarrollo: Alpha Place Libertador\nQue departamento te interesa?: Dos Ambientes\nCual es tu presupuesto?: Anticipo 80.000 + Cuotas de 4.000 (USD)';
const at='2026-12-10T02:20:24.360Z';
test('four categories: pause, customer data, factual question, contextual answer',()=>{
 for(const text of ['Mañana por favor','después','ahora no puedo','te escribo luego'])assert.equal(intent.classifyMiaDialogue(text,'¿Buscás para vivir o invertir?').kind,'pause');
 assert.equal(intent.classifyMiaDialogue('Soy de Cba').kind,'customer_data');assert.equal(intent.classifyMiaDialogue('¿Qué unidades quedan?').kind,'project_question');assert.equal(intent.classifyMiaDialogue('Si','¿Querés revisar el plan?').kind,'answer');
 assert.equal(intent.miaPauseRequested('¿Mañana entregan las unidades?'),false);
 assert.equal(intent.miaPauseRequested('¿Cuánto cuesta después del anticipo?'),false);
 assert.equal(intent.miaPauseRequested('Mañana','¿Qué horario preferís para la reunión?'),false);
});
test('Argentine abbreviations map own second home and residence, never search neighborhood or investment',()=>{
 const {facts}=intent.classifyMiaDialogue('Para tener Depto en bs as. Soy de Cba');assert.equal(facts.objective,'segunda_vivienda');assert.equal(facts.residence,'Córdoba');assert.equal(facts.searchCity,'Buenos Aires');assert.equal(facts.buyerOrigin,'interior');
 for(const value of ['Bs As','BsAs','Capital'])assert.match(intent.normalizeMiaArgentine(value),/buenos aires/);
 assert.equal(intent.classifyMiaDialogue('rentabilidad').facts.objective,'inversion');
 assert.equal(intent.classifyMiaDialogue('¿Qué rentabilidad tiene?').kind,'project_question');
});
test('Juan sequence pauses before qualification, keeps origin/budget and reflects personal facts even without a model',async()=>{
 let memory=search.emptyAgentMemory();const messages=[],replies=[];
 for(const [i,content] of [form,'Mañana por favor','Para tener Depto en bs as. Soy de Cba'].entries()){
  messages.push({id:'in-'+i,direction:'inbound',content,createdAt:at});const result=await engine().runMiaValueFirst(messages,{},'',{memory,persistProfile:false});memory=search.agentMemorySchema.parse(JSON.parse(JSON.stringify(result.memory)));replies.push(result.reply);messages.push({direction:'outbound',content:result.reply});
 }
 assert.match(replies[0],/^Hola Juan Ejemplo/);assert.match(replies[1],/mañana.*qué hora/s);assert.doesNotMatch(replies[1],/vivir|invertir|presupuesto/);
 assert.match(replies[2],/segunda vivienda.*Córdoba.*distancia.*virtual/s);assert.doesNotMatch(replies[2],/No tengo ese dato|vivir o.*invertir/);
 assert.equal(memory.preferences.purpose,'living');assert.equal(memory.personalFacts.objective,'segunda_vivienda');assert.equal(memory.personalFacts.residence,'Córdoba');assert.equal(memory.deferredContact.active,true);
 assert.equal(memory.deferredContact.followUp.day,'2026-12-10');assert.equal(memory.deferredContact.followUp.scheduledAt,'2026-12-10T12:00:00.000Z');assert.equal(memory.deferredContact.followUp.timeConfirmed,false);
 assert.equal(memory.confirmedProject.name,project.name);assert.equal(memory.preferences.down.amount,80000);assert.equal(memory.preferences.monthly.amount,4000);
});
test('Argentina tomorrow uses the message day, including UTC boundary and month/year changes',()=>{
 assert.equal(intent.miaArgentinaTomorrow(at),'2026-12-10');assert.equal(intent.miaArgentinaTomorrow('2027-01-01T02:30:00Z'),'2027-01-01');assert.equal(intent.miaArgentinaTomorrow('2026-12-10T03:01:00Z'),'2026-12-11');
});
test('a reply with contact time updates the same follow-up without pretending to book a meeting',async()=>{
 let memory=search.emptyAgentMemory();memory.form={name:'Juan Ejemplo'};
 const first=await engine().runMiaValueFirst([{id:'pause',direction:'inbound',content:'Mañana por favor',createdAt:at}],{},'',{memory,persistProfile:false});
 const next=await engine().runMiaValueFirst([{direction:'outbound',content:first.reply},{id:'hour',direction:'inbound',content:'A las 11',createdAt:at}],{},'',{memory:first.memory,persistProfile:false});
 assert.equal(next.memory.deferredContact.followUp.sourceInboundId,'pause');assert.equal(next.memory.deferredContact.followUp.scheduledAt,'2026-12-10T14:00:00.000Z');assert.equal(next.memory.deferredContact.followUp.timeConfirmed,true);assert.doesNotMatch(next.reply,/reunión|reserva|vivir|invertir/);
 assert.equal(intent.miaContactHour('a las 5'),undefined);assert.equal(intent.miaContactHour('a las 5 de la tarde'),'17:00');
});
test('personal data after the original wrong question is still reflected instead of the fallback',async()=>{
 const memory=search.emptyAgentMemory();memory.form={name:'Juan Ejemplo'};
 const result=await engine().runMiaValueFirst([{direction:'outbound',content:'¿Buscás para vivir o para invertir?'},{direction:'inbound',content:'Para tener Depto en bs as. Soy de Cba',createdAt:at}],{},'',{memory,persistProfile:false});assert.match(result.reply,/segunda vivienda.*Córdoba.*visita virtual/s);assert.doesNotMatch(result.reply,/No tengo ese dato/);
});
test('factual questions still search sources; acknowledgements during a pause do not resume qualification',async()=>{
 const memory=search.emptyAgentMemory();memory.form={name:'Juan Ejemplo'};memory.preferences.projects=[project.name];
 const result=await engine().runMiaValueFirst([{direction:'outbound',content:'Hola'},{direction:'inbound',content:'¿Cuánto sale?',createdAt:at}],{},'',{memory,persistProfile:false});assert.match(result.reply,/No tengo ese dato/);
 const pause=await engine().runMiaValueFirst([{direction:'inbound',content:'Mañana por favor',createdAt:at}],{},'',{memory,persistProfile:false});const ack=await engine().runMiaValueFirst([{direction:'outbound',content:pause.reply},{direction:'inbound',content:'Dale',createdAt:at}],{},'',{memory:pause.memory,persistProfile:false});assert.match(ack.reply,/pausa/);assert.doesNotMatch(ack.reply,/vivir|invertir/);
});
test('task and personal profile persist on lead with an idempotent key and no outbound tool',async()=>{
 const calls=[],tx=async(strings,...values)=>{const sql=strings.join('?');calls.push({sql,values});if(sql.includes('SELECT l.id,l.meta_properties'))return [{id:'lead',meta_properties:{}}];return [];};
 tx.json=value=>JSON.stringify(value);
 const store=load('lib/mia-dialogue-store.ts');const memory=search.emptyAgentMemory();memory.personalFacts=intent.classifyMiaDialogue('Para tener depto en BsAs. Soy de Cba').facts;
 memory.deferredContact={active:true,requestedAt:at,requestedText:'Mañana por favor',confirmed:true,followUp:{day:'2026-12-10',scheduledAt:'2026-12-10T12:00:00.000Z',timeConfirmed:false,sourceInboundId:'pause',modifiedByInboundId:'current'}};
 await store.persistMiaDialogueState(tx,'conv','current',memory);
 const saved=JSON.parse(calls.find(c=>c.sql.includes('UPDATE crm_leads')).values[0]).mia_dialogue_profile_v1;
 assert.equal(saved.objective,'segunda_vivienda');assert.equal(saved.residence,'Córdoba');
 const task=calls.find(c=>c.sql.includes('INSERT INTO crm_activities'));assert.match(task.sql,/ON CONFLICT/);assert.ok(task.values.includes('conv:pause'));assert.ok(task.values.includes('2026-12-10T12:00:00.000Z'));assert.match(task.values.find(v=>typeof v==='string'&&v.includes('09:00')),/NO una cita/);
 calls.length=0;await store.persistMiaDialogueState(tx,'conv','later-personal-data',memory);assert.equal(calls.filter(c=>c.sql.includes('INSERT INTO crm_activities')).length,0);
});

test('a failed persistence cannot claim a pause or follow-up was saved',async()=>{
 const memory=search.emptyAgentMemory();memory.form={name:'Juan Ejemplo'};
 const api=engine({'@/lib/mia-agent-memory':{readAgentMemory:async()=>memory,writeAgentMemory:async()=>false},'@/lib/database-pool':{getSharedDatabase:()=>async()=>[],releaseSharedDatabase:async()=>{}},'@/lib/mia-learnings':{miaLearningProfile:()=>({}),readMiaLearnings:async()=>({rules:[],examples:[]})}});
 await assert.rejects(()=>api.runMiaValueFirst([{id:'pause',direction:'inbound',content:'Mañana por favor',createdAt:at}],{},'',{conversationId:'conv',scope:'public'}),/No se pudo guardar/);
});
