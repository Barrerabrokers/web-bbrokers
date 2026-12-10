import { getSharedDatabase, releaseSharedDatabase } from '@/lib/database-pool';
import { miaActivationDecision, miaResumeOpening } from '@/lib/mia-activation-policy';
import { loadMiaLeadForm } from '@/lib/mia-form-profile';

/** All decisions lock the conversation, just like human takeover and message insertion. */
export async function prepareMiaConversation(id:string,inboundId?:string){
 const sql=getSharedDatabase();
 try{return await sql.begin(async tx=>{
  const [c]=await tx`SELECT * FROM crm_whatsapp_conversations WHERE id=${id} FOR UPDATE`;
  if(!c||c.channel!=='whatsapp'||c.status!=='open')return {allowed:false,resume:false};
  const [runtime]=await tx`SELECT value::jsonb AS value FROM crm_whatsapp_agent_settings WHERE key='mia-runtime-v2'`;
  // Sandbox remains explicit and isolated; production ownership is never inferred from resetAt.
  if(runtime?.value?.testConversationId===id)return {allowed:!!c.ai_enabled,resume:false};
  const [h]=await tx`SELECT max(created_at) FILTER(WHERE direction='outbound' AND sender_type='agent' AND status NOT IN ('failed','error')) AS last_human,
    count(*) FILTER(WHERE direction='outbound' AND status NOT IN ('failed','error')) AS outbound_count,
    min(created_at) AS first_at FROM crm_whatsapp_messages WHERE conversation_id=${id}`;
  const [last]=await tx`SELECT id,whatsapp_message_id,direction,created_at,status FROM crm_whatsapp_messages WHERE conversation_id=${id} AND status NOT IN ('historical','cleared','recovered') ORDER BY created_at DESC,id DESC LIMIT 1`;
  const activated=runtime?.value?.activatedAt;
  const fresh=!!inboundId&&last?.direction==='inbound'&&(last.id===inboundId||last.whatsapp_message_id===inboundId)&&new Date(last.created_at).getTime()>=Date.parse(activated||'')&&new Date(last.created_at).getTime()>Date.now()-23*60*60*1000;
  const hasHistory=Number(h?.outbound_count)>0||!!h?.first_at&&new Date(h.first_at).getTime()<Date.parse(activated||'');
  const decision=miaActivationDecision({state:c.mia_activation||{},enabled:c.ai_enabled,globalActivation:activated,lastHuman:h?.last_human?.toISOString(),hasHistory,freshInbound:fresh});
  await tx`UPDATE crm_whatsapp_conversations SET mia_activation=${tx.json(decision.state)},ai_enabled=${decision.allowed} WHERE id=${id}`;
  return {allowed:decision.allowed,resume:decision.allowed&&decision.state.resumePending===true};
 });}finally{await releaseSharedDatabase(sql);}
}
export async function miaConversationResume(id:string){
 const form=await loadMiaLeadForm(id),sql=getSharedDatabase();
 try{
  const [c]=await sql`SELECT c.contact_name,COALESCE((SELECT a.name FROM crm_whatsapp_messages m JOIN agents a ON a.id=m.sender_agent_id WHERE m.conversation_id=c.id AND m.sender_type='agent' AND m.direction='outbound' AND m.status NOT IN('failed','error') ORDER BY m.created_at DESC LIMIT 1),a.name) AS advisor FROM crm_whatsapp_conversations c LEFT JOIN agents a ON a.id=c.assigned_agent_id WHERE c.id=${id}`;
  return miaResumeOpening(form.name||c?.contact_name,c?.advisor,form.project);
 }finally{await releaseSharedDatabase(sql);}
}

/** Called only by the authenticated per-conversation Activar/Pausar action. */
export async function setMiaManualActivation(tx:any,id:string,enabled:boolean,actor?:string){
 if(enabled)await tx`UPDATE crm_whatsapp_conversations c SET ai_enabled=TRUE,mia_activation=jsonb_build_object('mode','active','activatedAt',NOW(),'actorId',${actor||null}::text,'resumePending',EXISTS(SELECT 1 FROM crm_whatsapp_messages m WHERE m.conversation_id=c.id)),updated_at=NOW() WHERE id=${id}`;
 else await tx`UPDATE crm_whatsapp_conversations SET ai_enabled=FALSE,ai_assist_assigned=FALSE,mia_activation=jsonb_build_object('mode','manual_pause','humanAt',NOW()),updated_at=NOW() WHERE id=${id}`;
}
