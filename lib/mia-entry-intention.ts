import { getSharedDatabase,releaseSharedDatabase } from '@/lib/database-pool';
/** Persist explicit menu choices even when the human-handoff route bypasses the planner. */
export async function recordMiaEntryIntention(conversationId:string,inboundId:string,content:string){
 const intention:Record<string,string>={'Invertir':'invertir','Para vivir':'para_vivir','Hablar con asesor':'hablar_con_asesor'};
 if(!intention[content])return;
 const sql=getSharedDatabase();
 try{await sql`UPDATE crm_leads l SET meta_properties=COALESCE(l.meta_properties,'{}'::jsonb)||${sql.json({intencion:intention[content]})},updated_at=NOW()
 FROM crm_whatsapp_conversations c,crm_whatsapp_messages m
 WHERE c.lead_id=l.id AND c.id=${conversationId} AND m.conversation_id=c.id AND m.whatsapp_message_id=${inboundId}
 AND m.direction='inbound' AND NOT EXISTS(SELECT 1 FROM crm_whatsapp_messages newer WHERE newer.conversation_id=c.id AND newer.direction='inbound'
 AND newer.status NOT IN ('cleared','historical') AND (newer.created_at,newer.id)>(m.created_at,m.id))`;
 }finally{await releaseSharedDatabase(sql);}
}
