import {phoneIdentityVariants} from './whatsapp-contact-identity';
import {randomUUID} from 'node:crypto';
import {audience,syncLead} from '@/lib/wesurf-store';
import {deadline} from '@/lib/wesurf-event';
import {validateCampaignImage} from '@/lib/campaign-message-image';
import {ensurePilotConversation} from '@/lib/mia-sales-worker';
import {firstContactWhatsAppPhoneId} from '@/lib/whatsapp-inbox-scope';
import {saveWhatsAppMessage,sendWhatsAppCampaignImage} from '@/lib/whatsapp-inbox';
import {claimWhatsAppHumanSend,releaseWhatsAppSend} from '@/lib/whatsapp-turn-lock';
import {assertWhatsAppRegistered,recordWhatsAppRegistrationFailure} from '@/lib/whatsapp-registration';
import {checkWhatsAppRegistrationError} from '@/lib/whatsapp-send';
import {reconcileWhatsAppDelivery} from '@/lib/whatsapp-delivery';
import {prepareMiaConversation} from '@/lib/mia-conversation-activation';
import {getMiaAccess,miaAccessAllows} from '@/lib/mia-access';
import {approved} from '@/lib/wesurf-templates';
import {broadcastTemplate} from './broadcast-policy';
import {currentRecipient} from './broadcast-store';
// Only an explicit broadcast can use an unassigned import. Never enable the bot
// or change ownership, message history or routing as a side effect.
export async function broadcastThread(sql:any,r:{id:string;number:string},pid:string){
 const numbers=phoneIdentityVariants(r.number).international;
 const matches=await sql`SELECT c.id,c.lead_id,c.channel,c.business_phone_number_id AS line,
   c.ai_enabled AND c.status='open' AND c.mia_activation->>'mode' IS NULL
   AND NOT EXISTS(SELECT 1 FROM crm_whatsapp_messages m WHERE m.conversation_id=c.id AND
     ((m.direction,m.status,m.sender_type) IS DISTINCT FROM ('unknown','historical','history')
      OR m.content ~* '(baja|stop|no me|no quiero|no contactar|no enviar|no recibir|no escribir|no molestar|no contactar|desuscri|cancelar suscrip)')) AS safe_import
   FROM crm_whatsapp_conversations c WHERE c.phone=ANY(${numbers}::text[])`;
 if(!matches.length)return {kind:'standard'} as const;
 const [c]=matches;
 if(matches.length!==1||c.channel!=='whatsapp'||c.lead_id!==r.id||(c.line!==null&&c.line!==pid))
  return {kind:'conflict'} as const;
 if(c.line===pid)return {kind:'standard'} as const;
 if(!c.safe_import)return {kind:'protected'} as const;
 return {kind:'import',id:String(c.id)} as const;
}

export async function dispatch(sql:any,r:any,url:string,actor:string,retry:boolean,campaign?:{id:string;text:string;development:string;approvals?:Map<boolean,Awaited<ReturnType<typeof approved>>>}){
 async function exclude(reason:string){
  if(campaign&&!retry)await sql`UPDATE crm_broadcast_recipients SET state='excluded' WHERE campaign=${campaign.id} AND phone=${r.number} AND state='pending'`;
  return reason;
 }
 const spec=campaign?broadcastTemplate(campaign.id,campaign.text):undefined;
 async function authorize(){
  const named=!!r.name;
  const cached=campaign?.approvals?.get(named);
  if(cached)return cached;
  const result=await approved(r.name,spec).catch((error)=>{
   if(error instanceof Error&&/^(Plantilla |Falta |No se encontró)/.test(error.message))throw error;
   throw Error('No se pudo consultar Meta. Se conservan los pendientes.');
  });
  campaign?.approvals?.set(named,result);
  return result;
 }
 const pid=firstContactWhatsAppPhoneId();
 const thread=campaign?await broadcastThread(sql,r,pid):{kind:'standard' as const};
 if(thread.kind==='conflict'){
  if(campaign&&!retry)await sql`UPDATE crm_broadcast_recipients SET state='review' WHERE campaign=${campaign.id} AND phone=${r.number} AND state='pending'`;
  return 'Hay teléfonos con otra ficha o más de un chat. Revisá su identidad.';
 }
 if(thread.kind==='protected')return exclude('Chat importado pausado o con historial que requiere revisión.');
 const [prior]=await sql`SELECT id FROM crm_whatsapp_conversations WHERE lead_id=${r.id} AND channel='whatsapp' AND business_phone_number_id=${pid} LIMIT 1`;
 const prepared=prior?null:await authorize();
 const id=thread.kind==='import'?thread.id:await ensurePilotConversation(sql,{id:r.id,phone:r.number,country_code:'',first_name:r.name},{agent_id:r.assigned_agent_id});
 const [chat]=await sql`SELECT c.phone,EXISTS(SELECT 1 FROM crm_whatsapp_messages WHERE conversation_id=c.id AND direction='inbound' AND status NOT IN ('historical','cleared') AND created_at>now()-interval '23 hours') AS recent FROM crm_whatsapp_conversations c WHERE c.id=${id} AND c.ai_enabled AND c.status='open' AND c.lead_id=${r.id} AND NOT EXISTS(SELECT 1 FROM crm_whatsapp_messages WHERE conversation_id=c.id AND ((${!campaign} AND direction='outbound' AND status NOT IN ('failed','error') AND content LIKE '%qU8UWBq31BrzFjTu7%') OR (direction='inbound' AND content ~* '(no me contactes|no me escribas|^baja$|^stop$|no quiero recibir)')))`;
 if(!chat)return exclude('Chat pausado, atendido o excluido.');
 const info=await validateCampaignImage(url);
 const auth=thread.kind!=='import'&&chat.recent?null:prepared??await authorize();
 if(!miaAccessAllows(await getMiaAccess(),id))return 'MIA está pausada para este chat.';
 let lock:string;
 if(thread.kind==='import'){
  lock=randomUUID();
  const held=await sql`UPDATE crm_whatsapp_conversations SET reply_send_token=${lock},locked_by=${actor},locked_until=now()+interval '2 minutes'
   WHERE id=${id} AND ai_enabled AND status='open' AND business_phone_number_id IS NULL
    AND mia_activation->>'mode' IS NULL AND (reply_send_token IS NULL OR locked_until<now())
    AND (locked_by IS NULL OR locked_until<now()) RETURNING id`;
  if(!held.length)return 'Chat ocupado. Volvé a intentar más tarde.';
 }else{
 const eligibility=await prepareMiaConversation(id);
 if(!eligibility.allowed||eligibility.resume)return exclude('Este chat requiere atención humana.');
 lock=await claimWhatsAppHumanSend(id,actor,true);
 }
 try{
  const live=campaign?await currentRecipient(sql,campaign,r):(await audience(sql)).find((x:any)=>x.id===r.id&&x.number===r.number&&x.content===r.content);
  if(!live||(!campaign&&Date.now()>=deadline))return exclude('La ficha cambió o terminó el evento.');
  if(thread.kind==='import'){
   const check=await broadcastThread(sql,r,pid);
   if(check.kind!=='import'||check.id!==id)return 'El chat cambió. Revisá antes de continuar.';
   chat.phone=r.number;
  }
  const claimed=campaign?await sql`UPDATE crm_broadcast_recipients SET state='sending',provider=null WHERE campaign=${campaign.id} AND phone=${r.number} AND lead_id=${r.id} AND state=${retry?'failed':'pending'} RETURNING phone`:await sql`UPDATE crm_wesurf_17 SET state='sending',conversation_id=${id},image=${url},provider=null WHERE phone=${r.number} AND lead_id=${r.id} AND state=${retry?'failed':'pending'} AND EXISTS(SELECT 1 FROM crm_wesurf_17 WHERE phone='config' AND image=${url}) RETURNING phone`;
  if(!claimed.length)return;
  let provider:string|undefined;
  try{
   if(!auth)provider=await sendWhatsAppCampaignImage(chat.phone,url,r.content,pid);
   else{
    await assertWhatsAppRegistered({phoneNumberId:pid,token:auth.token},auth.version);
    const components:any[]=[{type:'header',parameters:[{type:'image',image:{link:url}}]}];
    if(r.name&&(!campaign||campaign.text.includes('{{nombre}}')))components.push({type:'body',parameters:[{type:'text',text:r.name}]});
    const response=await fetch(auth.base+pid+'/messages',{method:'POST',headers:auth.headers,signal:AbortSignal.timeout(15000),body:JSON.stringify({messaging_product:'whatsapp',to:chat.phone,type:'template',template:{name:auth.template.name,language:{code:auth.template.language},components}})});
    const body=await response.json();
    if(!response.ok&&body.error){
     if(campaign)await sql`UPDATE crm_broadcast_recipients SET state='failed' WHERE campaign=${campaign.id} AND phone=${r.number}`;
     else await sql`UPDATE crm_wesurf_17 SET state='failed',reason=${String(body.error.code)} WHERE phone=${r.number}`;
     try{checkWhatsAppRegistrationError(pid,body);}catch(e){await recordWhatsAppRegistrationFailure(e,chat.phone,r.content);throw e;}
     return 'Meta rechazó el envío.';
    }
    provider=body.messages?.[0]?.id;
   }
   if(!provider)throw Error('Sin confirmación');
   await sql.begin(async(tx:any)=>{
    if(campaign){
     await tx`UPDATE crm_broadcast_recipients SET state='sent',provider=${provider},sent_at=now() WHERE campaign=${campaign.id} AND phone=${r.number}`;
     return;
    }
    await tx`UPDATE crm_wesurf_17 SET provider=${provider},state='sent',sent_at=now(),reason=null WHERE phone=${r.number}`;
    await syncLead(tx,r.number);
   });
   await saveWhatsAppMessage({conversationId:id,whatsappMessageId:provider,direction:'outbound',senderType:'ai',content:r.content,attachment:{...info,type:'image',storagePath:'',url}});
   await reconcileWhatsAppDelivery(provider);
  }catch(e){
   const failed=e instanceof Error&&['WhatsAppImageRejectedError','WhatsAppRegistrationError'].includes(e.constructor.name);
   if(campaign)await sql`UPDATE crm_broadcast_recipients SET state=${failed?'failed':'review'} WHERE campaign=${campaign.id} AND phone=${r.number} AND state='sending'`;
   else await sql`UPDATE crm_wesurf_17 SET state=${failed?'failed':'review'} WHERE phone=${r.number} AND state='sending'`;
   throw Error('Revisá el resultado del envío en WhatsApp.');
  }
 }finally{await releaseWhatsAppSend(id,lock);}
}
