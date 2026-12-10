import { randomUUID } from 'crypto';
import { miaLeadForm } from '@/lib/mia-form-profile';
import type { FormContext } from '@/lib/whatsapp-form-context';
import type { AgentMemory } from '@/lib/mia-agent-search';
export function miaHandoffSummary(form:FormContext,memory?:AgentMemory){
 const prefs=memory?.preferences;
 const development=memory?.confirmedProject?.name||prefs?.projects?.[0]||form.project||'Sin informar';
 const rooms=form.apartment||(prefs?.rooms?.length?prefs.rooms.join(' / ')+' ambientes':'Sin informar');
 const budget=form.budget||(prefs?.down?`${prefs.down.currency} ${prefs.down.amount} de anticipo`:prefs?.total?`${prefs.total.currency} ${prefs.total.amount} de presupuesto total`:'Sin informar');
 const timeframe=form.timeline||memory?.salesNeeds?.advance||'Sin informar';
 return `Desarrollo: ${development}\nTipología: ${rooms}\nAnticipo / presupuesto del cliente: ${budget}\nPlazo: ${timeframe}\nContinuar desde el historial; preguntar únicamente los datos pendientes. El presupuesto del cliente no es el precio del proyecto.`;
}
export async function recordMiaHandoffSummary(conversationId:string,sql:any){
 const [lead]=await sql`SELECT l.*,COALESCE(d.name,l.development_name_text) AS project FROM crm_whatsapp_conversations c JOIN crm_leads l ON l.id=c.lead_id LEFT JOIN developments d ON d.id=l.development_id WHERE c.id=${conversationId}`;
 if(!lead)return;
 const [last]=await sql`SELECT id FROM crm_whatsapp_messages WHERE conversation_id=${conversationId} AND direction='inbound' ORDER BY created_at DESC,id DESC LIMIT 1`;
 const [saved]=await sql`SELECT value FROM crm_whatsapp_agent_settings WHERE key=${'mia-agent-memory-v1:'+conversationId}`;
 let memory;try{memory=JSON.parse(saved?.value||'{}').memory;}catch{}
 const body=miaHandoffSummary(miaLeadForm(lead),memory);
 await sql`INSERT INTO crm_activities(id,lead_id,type,title,body,external_source,external_id) VALUES(${randomUUID()},${lead.id},'nota','MIA: resumen para el asesor',${body},'mia_handoff_summary',${conversationId+':'+(last?.id||'handoff')}) ON CONFLICT(external_source,external_id) WHERE external_source IS NOT NULL AND external_id IS NOT NULL DO NOTHING`;
}
