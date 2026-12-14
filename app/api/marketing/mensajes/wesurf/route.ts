import {NextRequest,NextResponse} from 'next/server';
import {campaignAdmin,campaignError} from '@/lib/campaign-message-api';
import {getSharedDatabase,releaseSharedDatabase} from '@/lib/database-pool';
import {schema,audience,syncLead} from '@/lib/wesurf-store';
import {deadline,caption} from '@/lib/wesurf-event';
import {validateCampaignImage} from '@/lib/campaign-message-image';
import {ensurePilotConversation} from '@/lib/mia-sales-worker';
import {firstContactWhatsAppPhoneId} from '@/lib/whatsapp-inbox-scope';
import {getWhatsAppChannelCredentials} from '@/lib/whatsapp-credentials';
import {saveWhatsAppMessage,sendWhatsAppCampaignImage} from '@/lib/whatsapp-inbox';
import {claimWhatsAppHumanSend,releaseWhatsAppSend} from '@/lib/whatsapp-turn-lock';
import {assertWhatsAppRegistered,recordWhatsAppRegistrationFailure} from '@/lib/whatsapp-registration';
import {checkWhatsAppRegistrationError} from '@/lib/whatsapp-send';
import {reconcileWhatsAppDelivery} from '@/lib/whatsapp-delivery';
import {prepareMiaConversation} from '@/lib/mia-conversation-activation';
import {getMiaAccess,miaAccessAllows} from '@/lib/mia-access';
export const maxDuration=120;
async function channel(){
 const saved=await getWhatsAppChannelCredentials();
 let waba=process.env.WHATSAPP_WABA_ID||process.env.WHATSAPP_BUSINESS_ACCOUNT_ID||saved?.wabaId;
 if(!waba){
  const sql=getSharedDatabase();
  try{
   const [row]=await sql`SELECT value FROM crm_whatsapp_agent_settings WHERE key='mia-sales-waba-v1'`;
   const account=row?JSON.parse(row.value):null;
   if(account?.phoneNumberId===firstContactWhatsAppPhoneId()&&/^\d+$/.test(account.wabaId))waba=account.wabaId;
  }finally{await releaseSharedDatabase(sql);}
 }
 const token=process.env.WHATSAPP_ACCESS_TOKEN||saved?.accessToken||process.env.META_ACCESS_TOKEN;
 if(!waba)throw Error('No se encontró una cuenta de plantillas asociada al número de MIA.');
 if(!token)throw Error('Falta autorizar el envío en WhatsApp Business.');
 const version=process.env.WHATSAPP_GRAPH_VERSION||'v23.0';
 const base='https://graph.facebook.com/'+version+'/';
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 return {base,headers,version,token,waba};
}
async function lookupTemplate(name:string){
 const channelInfo=await channel();
 const {base,waba,token}=channelInfo;
 const endpoint=base+waba+'/message_templates';
 for(const management of new Set([process.env.META_ACCESS_TOKEN,token])){
  if(!management)continue;
  const headers={Authorization:'Bearer '+management,'Content-Type':'application/json'};
  const res=await fetch(endpoint+'?name='+name+'&fields=name,status,language,components',{headers,cache:'no-store',signal:AbortSignal.timeout(10000)});
  const found=await res.json();
  if(res.ok&&Array.isArray(found.data))return {endpoint,headers,management,templates:found.data,channelInfo};
 }
 throw Error('No se pudo consultar Meta. Revisá los permisos de plantillas.');
}
async function submitTemplates(url:string,anonymous:boolean){

 const {getWhatsAppAppId}=await import('@/lib/meta-app-config');
 const info=await validateCampaignImage(url);
 const result:string[]=[];
 for(const named of anonymous?[true,false]:[true]){
  const name=named?'wesurf_inauguracion_17_dic':'wesurf_inauguracion_17_dic_sin_nombre';
  const {endpoint,headers,management:token,templates,channelInfo:{base}}=await lookupTemplate(name);
  const existing=templates.find((t:any)=>t.name===name&&t.language==='es_AR');
  if(existing){result.push(name+' · '+existing.status);continue;}
  const media=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000)});
  const bytes=await media.arrayBuffer();
  if(!media.ok||bytes.byteLength!==info.size)throw Error('La imagen cambió. Volvé a cargarla.');
  const session=await fetch(base+getWhatsAppAppId()+'/uploads?file_length='+info.size+'&file_type='+encodeURIComponent(info.mimeType),{method:'POST',headers,signal:AbortSignal.timeout(10000)});
  const upload=await session.json();
  if(!session.ok||!upload.id?.startsWith('upload:'))throw Error('Meta no autorizó la carga de la invitación.');
  const file=await fetch(base+upload.id,{method:'POST',headers:{Authorization:'OAuth '+token,file_offset:'0','Content-Type':'application/octet-stream'},body:bytes,signal:AbortSignal.timeout(15000)});
  const handle=await file.json();
  if(!file.ok||!handle.h)throw Error('Meta no aceptó la imagen de ejemplo.');
  const components=[{type:'HEADER',format:'IMAGE',example:{header_handle:[handle.h]}},{type:'BODY',text:caption(named?'{{1}}':''),...(named?{example:{body_text:[['María González']]}}:{})}];
  const created=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify({name,language:'es_AR',category:'MARKETING',components}),signal:AbortSignal.timeout(15000)});
  const response=await created.json();
  if(!created.ok)throw Error('Meta rechazó la solicitud de plantilla. Código '+String(response.error?.code||'desconocido'));
  result.push(name+' · '+response.status);
 }
 return result;
}
async function approved(name:string){

 const templateName=name?'wesurf_inauguracion_17_dic':'wesurf_inauguracion_17_dic_sin_nombre';
 const {templates,channelInfo:{base,headers,version,token}}=await lookupTemplate(templateName);
 const template=templates.find((t:any)=>t.name===templateName&&t.status==='APPROVED'&&t.components.length===2&&t.components.some((c:any)=>c.type==='HEADER'&&c.format==='IMAGE')&&t.components.some((c:any)=>c.type==='BODY'&&c.text===caption(name?'{{1}}':'')));
 if(!template)throw Error('Falta plantilla multimedia aprobada con el texto exacto de '+templateName);
 return {base,headers,version,token,template};
}
async function dispatch(sql:any,r:any,url:string,actor:string,retry:boolean){
 const pid=firstContactWhatsAppPhoneId();
 const [prior]=await sql`SELECT id FROM crm_whatsapp_conversations WHERE lead_id=${r.id} AND channel='whatsapp' AND business_phone_number_id=${pid} LIMIT 1`;
 const prepared=prior?null:await approved(r.name);
 const id=await ensurePilotConversation(sql,{id:r.id,phone:r.number,country_code:'',first_name:r.name},{agent_id:r.assigned_agent_id});
 const [chat]=await sql`SELECT c.phone,EXISTS(SELECT 1 FROM crm_whatsapp_messages WHERE conversation_id=c.id AND direction='inbound' AND status NOT IN ('historical','cleared') AND created_at>now()-interval '23 hours') AS recent FROM crm_whatsapp_conversations c WHERE c.id=${id} AND c.ai_enabled AND c.status='open' AND c.lead_id=${r.id} AND NOT EXISTS(SELECT 1 FROM crm_whatsapp_messages WHERE conversation_id=c.id AND ((direction='outbound' AND status NOT IN ('failed','error') AND content LIKE '%qU8UWBq31BrzFjTu7%') OR (direction='inbound' AND content ~* '(no me contactes|no me escribas|^baja$|^stop$|no quiero recibir)')))`;
 if(!chat)return 'Chat pausado, atendido o excluido.';
 const info=await validateCampaignImage(url);
 const auth=chat.recent?null:prepared??await approved(r.name);
 if(!miaAccessAllows(await getMiaAccess(),id))return 'MIA está pausada para este chat.';
 const eligibility=await prepareMiaConversation(id);
 if(!eligibility.allowed||eligibility.resume)return 'Este chat requiere atención humana.';
 const lock=await claimWhatsAppHumanSend(id,actor,true);
 try{
  const live=(await audience(sql)).find((x:any)=>x.id===r.id&&x.number===r.number&&x.content===r.content);
  if(!live||Date.now()>=deadline)return 'La ficha cambió o terminó el evento.';
  const claimed=await sql`UPDATE crm_wesurf_17 SET state='sending',conversation_id=${id},image=${url},provider=null WHERE phone=${r.number} AND lead_id=${r.id} AND state=${retry?'failed':'pending'} AND EXISTS(SELECT 1 FROM crm_wesurf_17 WHERE phone='config' AND image=${url}) RETURNING phone`;
  if(!claimed.length)return;
  let provider:string|undefined;
  try{
   if(!auth)provider=await sendWhatsAppCampaignImage(chat.phone,url,r.content,pid);
   else{
    await assertWhatsAppRegistered({phoneNumberId:pid,token:auth.token},auth.version);
    const components:any[]=[{type:'header',parameters:[{type:'image',image:{link:url}}]}];
    if(r.name)components.push({type:'body',parameters:[{type:'text',text:r.name}]});
    const response=await fetch(auth.base+pid+'/messages',{method:'POST',headers:auth.headers,signal:AbortSignal.timeout(15000),body:JSON.stringify({messaging_product:'whatsapp',to:chat.phone,type:'template',template:{name:auth.template.name,language:{code:auth.template.language},components}})});
    const body=await response.json();
    if(!response.ok&&body.error){
     await sql`UPDATE crm_wesurf_17 SET state='failed',reason=${String(body.error.code)} WHERE phone=${r.number}`;
     try{checkWhatsAppRegistrationError(pid,body);}catch(e){await recordWhatsAppRegistrationFailure(e,chat.phone,r.content);throw e;}
     return 'Meta rechazó el envío.';
    }
    provider=body.messages?.[0]?.id;
   }
   if(!provider)throw Error('Sin confirmación');
   await sql.begin(async(tx:any)=>{
    await tx`UPDATE crm_wesurf_17 SET provider=${provider},state='sent',sent_at=now(),reason=null WHERE phone=${r.number}`;
    await syncLead(tx,r.number);
   });
   await saveWhatsAppMessage({conversationId:id,whatsappMessageId:provider,direction:'outbound',senderType:'ai',content:r.content,attachment:{...info,type:'image',storagePath:'',url}});
   await reconcileWhatsAppDelivery(provider);
  }catch(e){
   const failed=e instanceof Error&&['WhatsAppImageRejectedError','WhatsAppRegistrationError'].includes(e.constructor.name);
   await sql`UPDATE crm_wesurf_17 SET state=${failed?'failed':'review'} WHERE phone=${r.number} AND state='sending'`;
   throw Error('Revisá el resultado del envío en WhatsApp.');
  }
 }finally{await releaseWhatsAppSend(id,lock);}
}
async function handle(req:NextRequest){
 const sql=getSharedDatabase();
 try{
  const actor=await campaignAdmin(req);
  await schema(sql);
  const body=req.method==='GET'?{}:await req.json();
  if(body.action==='image'){
   await validateCampaignImage(body.url);
   await sql`UPDATE crm_wesurf_17 SET image=${body.url} WHERE phone='config'`;
  }
  const [config]=await sql`SELECT image FROM crm_wesurf_17 WHERE phone='config'`;
  const leads=await audience(sql);
  const issues=new Set<string>();
  if(body.action==='templates'){
   if(!config.image||Date.now()>=deadline)throw Error('Falta la invitación o terminó el evento.');
   for(const status of await submitTemplates(config.image,leads.some((r:any)=>!r.name.trim())))issues.add(status);
  }
  if(['send','retry'].includes(body.action)){
   if(!config.image||Date.now()>=deadline)throw Error('Falta la invitación o terminó el evento.');
   for(const r of leads){
    if(body.action==='send')await sql`INSERT INTO crm_wesurf_17(phone,lead_id,state) VALUES(${r.number},${r.id},'pending') ON CONFLICT DO NOTHING`;
    const [job]=await sql`SELECT state FROM crm_wesurf_17 WHERE phone=${r.number} AND lead_id=${r.id}`;
    if(job?.state!==(body.action==='retry'?'failed':'pending'))continue;
    try{const issue=await dispatch(sql,r,config.image,actor,body.action==='retry');if(issue)issues.add(issue);}
    catch(e){issues.add(e instanceof Error&&/^(Falta |Revisá )/.test(e.message)?e.message:'Revisá el teléfono o la conexión de WhatsApp.');}
   }
  }
  const jobs=await sql`SELECT phone,lead_id,state FROM crm_wesurf_17 WHERE phone<>'config'`;
  const count=(state:string)=>jobs.filter(j=>j.state===state).length;
  const pending=leads.filter((r:any)=>!jobs.some(j=>(j.phone===r.number||j.lead_id===r.id)&&j.state!=='pending')).length;
  return NextResponse.json({image:config.image,sent:count('sent'),failed:count('failed'),pending,review:count('review')+count('sending'),issues:[...issues]},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return campaignError(e);}finally{await releaseSharedDatabase(sql);}
}
export const GET=handle,POST=handle;
