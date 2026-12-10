const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),ts=require('typescript');
function load(file,mocks={},extras={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:id=>mocks[id]||require(id),console,Date,AbortSignal,...extras});return module.exports;}
test('133010: one POST, failed record, unchanged banner, no retry until verified CONNECTED',async()=>{
 let post=0,hold=null,failed=[],logs=[],status='DISCONNECTED',checks=0;
 const fetch=async(url,options)=>{if(options.method==='POST'){post++;return Response.json({error:{code:133010,message:'Account not registered',fbtrace_id:'test'}},{status:400});}checks++;return Response.json({status});};
 const send=load('lib/whatsapp-send.ts',{}, {fetch,console:{error:(...v)=>logs.push(v)}});
 const sql=async(strings,...v)=>{const q=strings.join('?');if(q.includes('SELECT value'))return hold?[{value:hold}]:[];if(q.includes('INSERT INTO crm_whatsapp_agent_settings'))hold=v[1];if(q.includes('SELECT id FROM crm_whatsapp_conversations'))return [{id:'conv'}];if(q.includes('INSERT INTO crm_whatsapp_messages'))failed.push({content:v[3],status:'failed'});if(q.includes('DELETE FROM'))hold=null;if(q.includes('SELECT s.key'))return hold?[{key:'held'}]:[];return [];};sql.begin=fn=>fn(sql);
 const registration=load('lib/whatsapp-registration.ts',{'@/lib/database-pool':{getSharedDatabase:()=>sql,releaseSharedDatabase:async()=>{}},'@/lib/whatsapp-send':send},{fetch});
 const sender={phoneNumberId:'123',token:'secret'};
 const attempt=async()=>{await registration.assertWhatsAppRegistered(sender,'v23.0');try{return await send.deliverWhatsAppText(sender,'5491100000000','Dato real. ¿Seguimos?');}catch(error){await registration.recordWhatsAppRegistrationFailure(error,'5491100000000','Dato real. ¿Seguimos?');throw error;}};
 await assert.rejects(attempt(),e=>e.code===133010&&e.message===send.WHATSAPP_REGISTRATION_BANNER);
 assert.equal(post,1);assert.equal(failed.length,1);assert.equal(failed[0].status,'failed');assert.ok(hold);assert.equal(logs[0][1].phone_number_id,'123');assert.equal(logs[0][1].body.error.code,133010);assert.doesNotMatch(JSON.stringify(logs),/secret/);
 for(let i=0;i<3;i++)await assert.rejects(attempt(),e=>e.code===133010&&!e.attempted);
 assert.equal(post,1);assert.equal(failed.length,1);assert.equal((await registration.getWhatsAppRegistrationStatus('conv')).message,send.WHATSAPP_REGISTRATION_BANNER);
 status='CONNECTED';await registration.assertWhatsAppRegistered(sender,'v23.0');assert.equal(hold,null);assert.equal(await registration.getWhatsAppRegistrationStatus('conv'),null);assert.equal(post,1);assert.equal(checks,4);
});
test('asynchronous 133010 receipt also persists channel pause and failed delivery',async()=>{
 let held=false,updated=false;const sql=async(strings,...values)=>{const q=strings.join('?');if(q.includes('INSERT INTO crm_whatsapp_agent_settings'))held=true;if(q.includes('SELECT e.*'))return [{status:'failed',business_phone_number_id:'123',error_code:133010}];if(q.includes('SELECT m.id,m.status'))return [{id:'m',status:'sent',lead_id:'lead'}];if(q.includes('UPDATE crm_whatsapp_messages')){assert.equal(values[0],'failed');updated=true;}return [];};sql.begin=fn=>fn(sql);sql.end=async()=>{};
 const api=load('lib/whatsapp-delivery.ts',{'./mia-sales-store':{miaSalesDb:()=>sql,notifyMiaSales:async()=>{}}},{console:{error(){}}});await api.recordWhatsAppDeliveryStatus({id:'wamid',status:'failed',timestamp:Math.floor(Date.now()/1000),errors:[{code:133010,message:'Not registered'}]},'123');assert.equal(held,true);assert.equal(updated,true);
});
