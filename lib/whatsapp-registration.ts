import { randomUUID } from 'crypto';
import { getSharedDatabase, releaseSharedDatabase } from '@/lib/database-pool';
import { WhatsAppRegistrationError, WHATSAPP_REGISTRATION_BANNER } from '@/lib/whatsapp-send';

/** A registration failure is terminal for this attempt. Recovery requires Meta evidence. */
export async function assertWhatsAppRegistered(sender:{phoneNumberId:string;token:string},version:string){
 const sql=getSharedDatabase();
 try{
  const key='whatsapp-registration:'+sender.phoneNumberId;
  const [held]=await sql`SELECT value FROM crm_whatsapp_agent_settings WHERE key=${key}`;
  if(!held)return;
  let connected=false;
  try{
   const response=await fetch(`https://graph.facebook.com/${version}/${sender.phoneNumberId}?fields=status`,{headers:{Authorization:'Bearer '+sender.token},signal:AbortSignal.timeout(10000)});
   const result=await response.json();connected=response.ok&&result.status==='CONNECTED';
  }catch{}
  if(!connected)throw new WhatsAppRegistrationError(sender.phoneNumberId,null,false);
  // Don't erase a newer failure recorded while registration was being checked.
  await sql`DELETE FROM crm_whatsapp_agent_settings WHERE key=${key} AND value=${held.value}`;
 }finally{await releaseSharedDatabase(sql);}
}
export async function recordWhatsAppRegistrationFailure(error:unknown,phone:string,content:string,senderType:"ai"|"agent"="ai"){
 if(!(error instanceof WhatsAppRegistrationError)||!error.attempted)return;
 const sql=getSharedDatabase();
 try{await sql.begin(async tx=>{
  const key='whatsapp-registration:'+error.phoneNumberId;
  const value=JSON.stringify({code:133010,failedAt:new Date().toISOString()});
  await tx`INSERT INTO crm_whatsapp_agent_settings(key,value) VALUES(${key},${value}) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=NOW()`;
  const conversations=await tx`SELECT id FROM crm_whatsapp_conversations WHERE phone=${phone} AND business_phone_number_id=${error.phoneNumberId} AND channel='whatsapp' FOR UPDATE`;
  for(const conversation of conversations){
   await tx`INSERT INTO crm_whatsapp_messages(id,conversation_id,direction,sender_type,content,status) VALUES(${randomUUID()},${conversation.id},'outbound',${senderType},${content},'failed')`;
  }
 });}finally{await releaseSharedDatabase(sql);}
}
export async function getWhatsAppRegistrationStatus(conversationId:string){
 const sql=getSharedDatabase();try{
  const [row]=await sql`SELECT s.key FROM crm_whatsapp_agent_settings s JOIN crm_whatsapp_conversations c ON s.key='whatsapp-registration:'||c.business_phone_number_id WHERE c.id=${conversationId}`;
  return row?{state:'failed',code:'133010',attempts:1,message:WHATSAPP_REGISTRATION_BANNER}:null;
 }finally{await releaseSharedDatabase(sql);}
}
