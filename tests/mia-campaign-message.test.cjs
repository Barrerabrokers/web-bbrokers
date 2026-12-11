const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),ts=require('typescript');
function load(file,mocks={},extras={},cache={}){if(cache[file])return cache[file];const module={exports:{}};cache[file]=module.exports;vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,{module,exports:module.exports,require:id=>mocks[id]||(id==='@/lib/meta-ads'?{getActiveMetaMessageCampaigns:async()=>[{id:'ad',name:'Alpha'}]}:null)||(id.startsWith('@/')?load(id.slice(2)+'.ts',mocks,extras,cache):id.startsWith('./')?load('lib/'+id.slice(2)+'.ts',mocks,extras,cache):require(id)),console,Date,process,Set,Map,Buffer,URL,Intl,AbortSignal,fetch,...extras});return cache[file]=module.exports;}
const policy=load('lib/campaign-message-policy.ts');
test('campaign attribution prefers ad id and never invents an id',()=>{
 assert.equal(policy.campaignIdFromLead({meta_properties:{meta_ad_id:'123',meta_campaign_name:'Alpha'}}),'123');
 assert.equal(policy.campaignIdFromLead({meta_properties:{meta_campaign_name:'Alpha'}}),'Alpha');
 assert.equal(policy.campaignIdFromLead({meta_properties:{}}),null);
 assert.equal(policy.campaignIdFromLead({campaign_id:'456',meta_properties:{meta_ad_id:'123'}}),'456');
});
test('full name and variables rendered literally, missing values empty; unicode caption max 1024',()=>{
 assert.equal(policy.renderCampaignText('Hola {{nombre}}, {{desarrollo}} {{barrio}}',{nombre:'Juanjo Liprandi',desarrollo:'Alpha Place Libertador'}),'Hola Juanjo Liprandi, Alpha Place Libertador');
 assert.equal(Array.from(policy.campaignCaption('😀'.repeat(1100),'ad')).length,1024);
 assert.equal(policy.campaignImageMime(Uint8Array.from([137,80,78,71,13,10,26,10])),'image/png');
 assert.throws(()=>policy.campaignImageMime(Buffer.from('<svg>')));
});
test('Meta image is one POST containing link and caption, never separate text',async()=>{
 const calls=[];const sender=load('lib/whatsapp-send.ts',{}, {fetch:async(url,options)=>{calls.push(JSON.parse(options.body));return Response.json({messages:[{id:'wamid.image'}]});}});
 assert.equal(await sender.deliverWhatsAppImageLink({token:'test',phoneNumberId:'123'},'5491100000000','https://example.com/image.jpg','Hola Juanjo Liprandi, gracias por tu consulta sobre Alpha Place Libertador.'),'wamid.image');
 assert.equal(calls.length,1);assert.equal(calls[0].type,'image');assert.equal(calls[0].image.caption,'Hola Juanjo Liprandi, gracias por tu consulta sobre Alpha Place Libertador.');assert.equal(calls[0].text,undefined);
});
test('133010 retains terminal typed error; timeout is not a safe text fallback',async()=>{
 const sender=load('lib/whatsapp-send.ts',{}, {fetch:async()=>Response.json({error:{code:133010}},{status:400})});
 await assert.rejects(sender.deliverWhatsAppImageLink({token:'test',phoneNumberId:'123'},'phone','url','caption'),e=>e.code===133010);
 const uncertain=load('lib/whatsapp-send.ts',{}, {fetch:async()=>{throw Error('timeout');}});
 await assert.rejects(uncertain.deliverWhatsAppImageLink({token:'test',phoneNumberId:'123'},'phone','url','caption'),e=>!(e instanceof uncertain.WhatsAppImageRejectedError));
});
function harness({inquiry=false,opening=true,invalid=false,rejected=false,uncertain=false,registration=false,saveFails=false}={}){
 const calls=[],saved=[];const sending=load('lib/whatsapp-send.ts'),entry=load('lib/mia-entry-opening.ts',{'@/lib/mia-entry-financing':{}});
 const campaign={campaign_id:'ad-alpha',imagen_url:'https://storage/image.jpg',development_name:'Alpha Place Libertador',texto:'Hola {{nombre}}, gracias por tu consulta sobre {{desarrollo}}.'};
 const data={campaign,lead:{first_name:'Incorrecto',last_name:'WhatsApp',meta_properties:{meta_field_full_name:'Juanjo Liprandi'}}};
 const mocks={
 '@/lib/campaign-messages':{getOpeningCampaign:async()=>opening?data:null,getInquiryCampaign:async()=>inquiry?data:null},
 '@/lib/campaign-message-image':{validateCampaignImage:async()=>{if(invalid)throw Error('URL inválida');return {mimeType:'image/jpeg',size:100,filename:'image.jpg'};}},
 '@/lib/database-pool':{},'@/lib/whatsapp-send':sending,'@/lib/mia-entry-opening':entry,
 '@/lib/whatsapp-inbox':{sendWhatsAppCampaignImage:async(...args)=>{calls.push({type:'image',args});if(registration)throw new sending.WhatsAppRegistrationError('123',{});if(rejected)throw new sending.WhatsAppImageRejectedError('rechazo');if(uncertain)throw Error('timeout');return 'wamid.image';},sendWhatsAppText:async(...args)=>{calls.push({type:'text',args});return 'wamid.text';},saveWhatsAppMessage:async row=>{if(saveFails)throw Error('db unavailable');saved.push(row);}}
 };
 return {calls,saved,entry,run:(text=entry.MIA_EMPTY_OPENING)=>load('lib/mia-campaign-delivery.ts',mocks).deliverMiaReply({id:'chat',phone:'test'},text)};
}
test('Juanjo simulated: one image and one CRM message with full name caption',async()=>{
 const h=harness();await h.run();assert.equal(h.calls.length,1);assert.equal(h.calls[0].type,'image');assert.equal(h.saved.length,1);assert.equal(h.saved[0].content,'Hola Juanjo Liprandi, gracias por tu consulta sobre Alpha Place Libertador.');assert.equal(h.saved[0].attachment.url,'https://storage/image.jpg');
});
test('no active image configuration uses original TEXT 1 / TEXT 2 and their buttons',async()=>{
 const h=harness({opening:false});await h.run();assert.equal(h.calls[0].type,'text');assert.equal(h.calls[0].args[1],h.entry.MIA_EMPTY_OPENING);
});
test('invalid image or explicit Meta rejection falls back once to caption text',async()=>{
 for(const options of [{invalid:true},{rejected:true}]){const h=harness(options);await h.run();assert.equal(h.calls.filter(c=>c.type==='text').length,1);assert.equal(h.saved.length,1);assert.match(h.saved[0].content,/Hola Juanjo Liprandi/);}
});
test('133010, unknown delivery and persistence error never send a second message',async()=>{
 for(const options of [{registration:true},{uncertain:true},{saveFails:true}]){const h=harness(options);await assert.rejects(h.run());assert.equal(h.calls.filter(c=>c.type==='text').length,0);assert.equal(h.saved.length,0);}
});
test('resume, pause, factual response and advisor handoff are not replaced with a campaign welcome',async()=>{
 for(const text of ['Hola Juanjo Liprandi, vi que venías hablando con María sobre Alpha. ¿Seguimos por ahí?','Retomamos mañana. ¿A qué hora?','La unidad 203 vale USD 147.913. ¿Coordinamos una visita?','Te derivo a un asesor.']){const h=harness();await h.run(text);assert.equal(h.calls[0].type,'text');assert.equal(h.calls[0].args[1],text);}
});
test('image URL validation blocks private hosts, redirect parameters, external origins and non-image paths',()=>{
 const image=load('lib/campaign-message-image.ts',{}, {process:{env:{NEXT_PUBLIC_SUPABASE_URL:'https://project.supabase.co'}}});
 assert.equal(image.campaignImageUrl('https://project.supabase.co/storage/v1/object/public/properties/marketing-messages/test.jpg').hostname,'project.supabase.co');
 for(const value of ['http://127.0.0.1/a.jpg','https://evil.example/x.png','https://project.supabase.co/storage/v1/object/public/properties/marketing-messages/test.jpg?token=x','https://project.supabase.co/private/a.jpg'])assert.throws(()=>image.campaignImageUrl(value));
});
test('campaign administration denies agents and cross-origin writes before storage or SQL',async()=>{
 const api=load('lib/campaign-message-api.ts',{'next-auth':{getServerSession:async()=>({user:{id:'admin',role:'agent'}})},'@/lib/auth':{},'@/lib/campaign-messages':{},'@/lib/campaign-message-image':{},'@/lib/database-pool':{}});
 await assert.rejects(api.campaignAdmin({method:'GET'}),/administradores/);
 const admin=load('lib/campaign-message-api.ts',{'next-auth':{getServerSession:async()=>({user:{id:'admin',role:'admin'}})},'@/lib/auth':{},'@/lib/campaign-messages':{},'@/lib/campaign-message-image':{},'@/lib/database-pool':{}});
 await assert.rejects(admin.campaignAdmin({method:'POST',headers:new Headers({origin:'https://evil.example'}),nextUrl:{origin:'https://barrerabrokers.com'}}),/Origen/);
 assert.equal(await admin.campaignAdmin({method:'GET'}),'admin');
 const input={campaign_id:'ad',campaign_nombre:'Alpha',desarrollo:'11111111-1111-4111-8111-111111111111',imagen_url:null,texto:'Hola {{nombre}}',activo:false};
 assert.equal(admin.campaignSchema.safeParse(input).success,true);assert.equal(admin.campaignSchema.safeParse({...input,texto:'{{token}}'}).success,false);
});
test('public image is fetched without auth, redirects disabled, binary decoded and 5MB enforced',async()=>{
 const jpeg=await require('sharp')({create:{width:10,height:10,channels:3,background:'white'}}).jpeg().toBuffer();let options;
 const image=load('lib/campaign-message-image.ts',{}, {process:{env:{NEXT_PUBLIC_SUPABASE_URL:'https://project.supabase.co'}},fetch:async(_,init)=>{options=init;return new Response(jpeg,{headers:{'Content-Type':'image/jpeg'}});}});
 const info=await image.validateCampaignImage('https://project.supabase.co/storage/v1/object/public/properties/marketing-messages/test.jpg');
 assert.equal(info.mimeType,'image/jpeg');assert.equal(options.headers,undefined);assert.equal(options.redirect,'error');
 await assert.rejects(image.validateCampaignImageBytes(Buffer.alloc(5*1024*1024+1),'large.jpg'),/5 MB/);
 await assert.rejects(image.validateCampaignImageBytes(Buffer.from('not an image'),'fake.jpg'));
});

test('an explicit inquiry in an existing chat sends a single saved image and caption on each new turn',async()=>{
 const h=harness({opening:false,inquiry:true});await h.run('Respuesta habitual sobre el desarrollo.');await h.run('Otra consulta explícita sobre el desarrollo.');
 assert.equal(h.calls.length,2);assert(h.calls.every(c=>c.type==='image'));assert(h.saved.every(m=>m.content.includes('Hola Juanjo Liprandi')));
});
test('DOME aliases select its stored campaign over a different ad attribution; pause and human mode remain protected',async()=>{
 const row={campaign_id:'dome-ad',campaign_nombre:'DOME Suites & Residence - Leads',desarrollo:'dome',development_name:'DOME Suites & Residence',slug:'dome-suites-residence',activo:true,imagen_url:'https://public/image.jpg'};
 for(const text of ['DOME Suites & Residence','Dome Palermo quedan unidades?','Dome','mañana por favor','No quiero Dome','Quiero un asesor por Dome']){
  const sql=async(strings)=>{const q=strings.join('');if(q.includes('SELECT l.*'))return [{campaign_id:'alpha-ad'}];if(q.includes('SELECT content'))return [{content:text}];if(q.includes('SELECT m.*'))return [row];return [];};
  const api=load('lib/campaign-messages.ts',{'@/lib/database-pool':{getSharedDatabase:()=>sql,releaseSharedDatabase:async()=>{}}});
  const result=await api.getInquiryCampaign('chat');if(['DOME Suites & Residence','Dome Palermo quedan unidades?','Dome'].includes(text))assert.equal(result.campaign.campaign_id,'dome-ad');else assert.equal(result,null);
 }
 for(const active of [false,true]){
  const sql=async(strings)=>{const q=strings.join('');if(q.includes('SELECT l.*'))return active?[]:[{campaign_id:'dome-ad'}];if(q.includes('SELECT content'))return [{content:'Dome'}];if(q.includes('SELECT m.*'))return [{...row,activo:false}];return [];};
  const api=load('lib/campaign-messages.ts',{'@/lib/database-pool':{getSharedDatabase:()=>sql,releaseSharedDatabase:async()=>{}}});assert.equal(await api.getInquiryCampaign('chat'),null);
 }
});

test('campaign delete authorizes admin and same origin, validates id, and deletes only the requested configuration',async()=>{
 const id='11111111-1111-4111-8111-111111111111';let queries=[];
 function api(role='admin',exists=true){return load('lib/campaign-message-api.ts',{'next-auth':{getServerSession:async()=>({user:{id:'admin',role}})},'@/lib/auth':{},'@/lib/campaign-messages':{ensureCampaignMessagesSchema:async()=>{}},'@/lib/campaign-message-image':{},'@/lib/database-pool':{getSharedDatabase:()=>async(strings,...args)=>{queries.push({text:strings.join('?'),args});return exists?[{id}]:[];},releaseSharedDatabase:async()=>{}}});}
 const request={method:'DELETE',headers:new Headers({origin:'https://barrerabrokers.com'}),nextUrl:{origin:'https://barrerabrokers.com'}};
 assert.equal((await api('agent').deleteCampaign(request,id)).status,403);
 assert.equal((await api().deleteCampaign({...request,headers:new Headers({origin:'https://evil.test'})},id)).status,403);
 assert.equal((await api().deleteCampaign(request,'invalid')).status,400);assert.equal(queries.length,0);
 const deleted=await api().deleteCampaign(request,id);assert.equal(deleted.status,200);assert.equal((await deleted.json()).deleted,true);assert.equal(queries.length,1);assert.match(queries[0].text,/DELETE FROM crm_campaign_messages WHERE id=\? RETURNING id/);assert.equal(queries[0].args[0],id);
 assert.equal((await api('admin',false).deleteCampaign(request,id)).status,404);
});
