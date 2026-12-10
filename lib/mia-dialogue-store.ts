import { randomUUID } from 'crypto';
import type { AgentMemory } from '@/lib/mia-agent-search';

/** Called inside writeAgentMemory's current-turn transaction. No outbound messages. */
export async function persistMiaDialogueState(tx:any,conversationId:string,inboundId:string,memory:AgentMemory){
 const facts=memory.personalFacts,follow=memory.deferredContact?.followUp;
 if(!facts&&(!follow||follow.modifiedByInboundId!==inboundId))return;
 const [lead]=await tx`SELECT l.id,l.meta_properties FROM crm_leads l JOIN crm_whatsapp_conversations c ON c.lead_id=l.id WHERE c.id=${conversationId} FOR UPDATE OF l`;
 if(!lead)return;
 if(facts){
  const profile={objective:facts.objective||null,objectiveLabel:facts.objective==='segunda_vivienda'?'Uso propio / segunda vivienda':facts.objective==='uso_propio'?'Uso propio':facts.objective==='inversion'?'Inversión':null,residence:facts.residence||null,searchCity:facts.searchCity||null,buyerOrigin:facts.buyerOrigin||null};
  const previous=lead.meta_properties?.mia_dialogue_profile_v1;
  if(!previous||Object.entries(profile).some(([key,value])=>previous[key]!==value)){
   const note=['MIA · Datos informados por el cliente',profile.objectiveLabel?'Objetivo: '+profile.objectiveLabel:'',profile.residence?'Residencia: '+profile.residence:'',profile.searchCity?'Busca en: '+profile.searchCity:'',profile.buyerOrigin==='interior'?'Comprador del interior: ofrecer proceso a distancia y visita virtual.':''].filter(Boolean).join('\n');
   await tx`UPDATE crm_leads SET meta_properties=COALESCE(meta_properties,'{}'::jsonb)||${JSON.stringify({mia_dialogue_profile_v1:{...profile,evidence:facts.evidence,inboundId}})}::jsonb,notes=concat_ws(E'\n\n',NULLIF(notes,''),${note}::text),updated_at=NOW() WHERE id=${lead.id}`;
  }
 }
 if(memory.deferredContact?.active&&follow?.modifiedByInboundId===inboundId){
  const body='El cliente pidió pausar: '+memory.deferredContact.requestedText+'. '+(follow.timeConfirmed?'Horario de seguimiento indicado por el cliente.':'Horario de contacto por confirmar. Las 09:00 son una hora interna de revisión, NO una cita ni autorización para contactar.')+' No enviar seguimiento automático mientras la pausa siga activa.';
  await tx`INSERT INTO crm_activities(id,lead_id,type,title,body,scheduled_at,external_source,external_id)
   VALUES(${randomUUID()},${lead.id},'tarea','MIA: seguimiento solicitado por el cliente',${body},${follow.scheduledAt}::timestamptz,'mia_pause_followup',${conversationId+':'+follow.sourceInboundId})
   ON CONFLICT(external_source,external_id) WHERE external_source IS NOT NULL AND external_id IS NOT NULL
   DO UPDATE SET scheduled_at=EXCLUDED.scheduled_at,body=EXCLUDED.body`;
 }
}
