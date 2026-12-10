const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),ts=require('typescript');
function load(file,mocks={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:id=>mocks[id]||(id.startsWith('@/')?load(id.slice(2)+'.ts',mocks):require(id)),console,Date,process,Set,Map,Intl,AbortSignal});return module.exports;}
const policy=load('lib/mia-activation-policy.ts'),now=Date.parse('2026-12-10T18:00:00Z');
const base={state:{},enabled:true,globalActivation:'2026-12-10T12:00:00Z',hasHistory:true,freshInbound:false,now};
test('pre-activation human history is paused, never gets welcome or proactive outreach',()=>{
 const d=policy.miaActivationDecision({...base,lastHuman:'2026-12-08T12:00:00Z'});assert.equal(d.allowed,false);assert.equal(d.state.mode,'legacy_human');
});
test('legacy exception needs customer inbound AND 24h without human, never a background tick',()=>{
 for(const [human,fresh,allowed] of [['2026-12-10T11:00:00Z',true,false],['2026-12-08T12:00:00Z',false,false],['2026-12-08T12:00:00Z',true,true]]){
 const d=policy.miaActivationDecision({...base,lastHuman:human,freshInbound:fresh});assert.equal(d.allowed,allowed);if(allowed)assert.equal(d.state.resumePending,true);
 }
});
test('human takeover and manual pause require explicit activation, even after 24h and a request to continue',()=>{
 for(const mode of ['human','manual_pause'])assert.equal(policy.miaActivationDecision({...base,state:{mode},lastHuman:'2026-12-01T12:00:00Z',freshInbound:true}).allowed,false);
});
test('new lead can receive opening; manual activation of old chat resumes; newer human cancels activation',()=>{
 assert.equal(policy.miaActivationDecision({...base,hasHistory:false,freshInbound:true}).state.resumePending,false);
 const state={mode:'active',activatedAt:'2026-12-10T17:00:00Z',resumePending:true,actorId:'advisor'};
 assert.equal(policy.miaActivationDecision({...base,state,lastHuman:'2026-12-09T12:00:00Z',freshInbound:true}).allowed,true);
 assert.equal(policy.miaActivationDecision({...base,state,lastHuman:'2026-12-10T17:30:00Z',freshInbound:true}).allowed,false);
});
test('resume preserves complete name, advisor and development with exactly two real buttons',()=>{
 const text=policy.miaResumeOpening('Juanjo Liprandi','María Asesora','Alpha Place Libertador');
 assert.equal(text,'Hola Juanjo Liprandi, vi que venías hablando con María Asesora sobre Alpha Place Libertador. ¿Seguimos por ahí?');
 const entry=load('lib/mia-entry-opening.ts',{'@/lib/mia-entry-financing':{}});
 assert.equal(entry.miaOpeningButtons(text).map(b=>b.title).join('|'),'Sí, seguimos|Hablar con asesor');assert.equal(entry.miaEntryButtonText('mia_resume_yes'),'Sí, seguimos');
 assert.doesNotMatch(policy.miaResumeOpening(),/undefined|null|soy MIA|para qué/i);
});
const search=load('lib/mia-agent-search.ts'),profile=load('lib/mia-form-profile.ts',{'@/lib/database-pool':{}}),project={name:'Alpha Place Libertador',neighborhood:'Núñez',address:'Libertador',slug:'alpha-place-libertador'};
const mocks={'@/lib/database-pool':{},'@/lib/mia-agent-memory':{},'@/lib/mia-learnings':{},'@/lib/mia-reservation-request':{},'@/lib/mia-opportunities':{loadMiaOpportunities:async()=>[project]},'@/lib/mia-entry-financing':{loadMiaFinancingQuotes:async()=>({quotes:[]})},'@/lib/whatsapp-ai-provider':{generateGroqCustomerReply:async()=>{throw Error('disabled');}}};
test('resume acceptance uses complete CRM fields, skips repeated questions and offers handoff',async()=>{
 const memory=profile.recoverMiaForm(search.emptyAgentMemory(),[],{name:'Juanjo Liprandi',project:project.name,apartment:'Dos Ambientes',budget:'Anticipo 80.000 + Cuotas 4.000 USD',timeline:'1-2 meses'},[project]);
 const reply=await load('lib/mia-value-first.ts',mocks).runMiaValueFirst([{direction:'outbound',content:policy.miaResumeOpening('Juanjo Liprandi','María',project.name)},{direction:'inbound',content:'Sí, seguimos'}],{},'',{memory,persistProfile:false});
 assert.match(reply.reply,/asesor continúe con estos datos/);assert.doesNotMatch(reply.reply,/Qué tipología|qué anticipo|qué plazo|para qué|vivir o invertir/);
 const summary=load('lib/mia-handoff-summary.ts',{'@/lib/database-pool':{}}).miaHandoffSummary(reply.memory.form,reply.memory);
 assert.match(summary,/Alpha Place Libertador/);assert.match(summary,/Dos Ambientes/);assert.match(summary,/80.000/);assert.match(summary,/1-2 meses/);
});
test('guided collection asks only three concrete missing fields and learns each answer',async()=>{
 const api=load('lib/mia-value-first.ts',mocks),messages=[{direction:'outbound',content:'Hola, soy MIA de Barrera Brokers. ¿Para qué estás buscando?'}];let memory=search.emptyAgentMemory();const results=[];
 for(const content of ['Invertir','Alpha Place Libertador','Dos Ambientes','Anticipo USD 80.000, en 1-2 meses']){
 messages.push({direction:'inbound',content});const r=await api.runMiaValueFirst(messages,{},'',{memory,persistProfile:false});memory=r.memory;results.push(r.reply);messages.push({direction:'outbound',content:r.reply});
 }
 assert.match(results[0],/catálogo vigente/);assert.match(results[1],/Qué tipología/);assert.match(results[2],/Con qué anticipo.*en qué plazo/);assert.match(results[3],/asesor continúe con estos datos/);
});

test('runtime: paused human gets silence; eligible history gets resume; only new lead reaches welcome engine',async()=>{
 const nowIso=new Date().toISOString(),global=new Date(Date.now()-3600000).toISOString();let allowed=false,resume=true,engineCalls=0,seenHistory;
 const sql=async()=>[{value:JSON.stringify({audience:'all',activatedAt:global,resetAt:global})}];
 const runtime=load('lib/mia-reset-runtime.ts',{
 '@/lib/database-pool':{getSharedDatabase:()=>sql,releaseSharedDatabase:async()=>{}},
 '@/lib/mia-conversation-activation':{prepareMiaConversation:async()=>({allowed,resume}),miaConversationResume:async()=>policy.miaResumeOpening('Juanjo Liprandi','María Asesora',project.name)},
 '@/lib/mia-guidance':{getMiaGuidance:async()=>({instructions:'',corrections:[]})},
 '@/lib/mia-project-trial':{getMiaTrialConfig:async()=>({enabled:true}),generateMiaProjectTrial:async(history)=>{engineCalls++;seenHistory=history;return 'new opening';}},
 '@/lib/mia-meetings':{replyMiaMeeting:async()=>null},
 './mia-agent-memory':{readAgentMemory:async()=>({})},'./mia-learnings':{readMiaLearnings:async()=>({rules:[]}),miaLearningProfile:()=>({}),recordMiaLearningTurn:async()=>{}},
 './mia-sales-assignment':{assignedMiaSalesConversationContext:async()=>({})}
 });
 const past={id:'old',direction:'outbound',senderType:'agent',content:'Conversación humana por Alpha',status:'recovered',createdAt:new Date(Date.now()-48*3600000).toISOString()};
 const incoming={id:'new',direction:'inbound',content:'¿Estás disponible para continuar?',status:'received',createdAt:nowIso};
 assert.equal(await runtime.generateMiaResetReply('chat',[past,incoming],async()=>({})),null);assert.equal(engineCalls,0);
 allowed=true;const reply=await runtime.generateMiaResetReply('chat',[past,incoming],async()=>({}));assert.match(reply,/vi que venías hablando/);assert.equal(engineCalls,0);
 resume=false;await runtime.generateMiaResetReply('chat',[past,{direction:'outbound',content:reply,status:'sent',createdAt:nowIso},{...incoming,content:'Sí, seguimos'}],async()=>({}));assert.equal(seenHistory[0].content,past.content);
 await runtime.generateMiaResetReply('new-chat',[{...incoming,content:'Hola'}],async()=>({}));assert.equal(seenHistory.length,1);assert.equal(engineCalls,2);
});
