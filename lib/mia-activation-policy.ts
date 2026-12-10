/** Human ownership is durable. Only legacy, pre-activation history has a 24h opt-in exception. */
export type MiaActivation = {mode?:'active'|'human'|'manual_pause'|'legacy_human';activatedAt?:string;humanAt?:string;resumePending?:boolean;actorId?:string};
export function miaActivationDecision(input:{state:MiaActivation;enabled:boolean;globalActivation?:string;lastHuman?:string;hasHistory:boolean;freshInbound:boolean;now?:number}) {
 const now=input.now??Date.now(),global=Date.parse(input.globalActivation||''),human=Date.parse(input.lastHuman||'');
 let state={...input.state};
 if(!state.mode&&Number.isFinite(human))state={mode:Number.isFinite(global)&&human<global?'legacy_human':'human',humanAt:input.lastHuman};
 if(state.mode==='human'||state.mode==='manual_pause')return {allowed:false,state};
 if(state.mode==='legacy_human'){
  if(!input.freshInbound||!Number.isFinite(global)||!Number.isFinite(human)||now-human<24*60*60*1000)return {allowed:false,state};
  return {allowed:true,state:{...state,mode:'active' as const,activatedAt:new Date(now).toISOString(),resumePending:true}};
 }
 // A newer human message invalidates an earlier activation, including delayed app echoes.
 if(state.mode==='active'&&Number.isFinite(human)&&human>=Date.parse(state.activatedAt||''))return {allowed:false,state:{mode:'human' as const,humanAt:input.lastHuman}};
 if(!input.enabled)return {allowed:false,state};
 if(!state.mode)state={mode:'active',activatedAt:new Date(now).toISOString(),resumePending:input.hasHistory};
 return {allowed:true,state};
}
const clean=(s?:string)=>s?.replace(/[\r\n¿?]/g,' ').replace(/\s+/g,' ').trim();
export function miaResumeOpening(name?:string,advisor?:string,development?:string){
 return `Hola${clean(name)?' '+clean(name):''}, vi que venías hablando con ${clean(advisor)||'el equipo'}${clean(development)?' sobre '+clean(development):''}. ¿Seguimos por ahí?`;
}
export const MIA_RESUME_BUTTONS=[{id:'mia_resume_yes',title:'Sí, seguimos'},{id:'mia_entry_advisor',title:'Hablar con asesor'}];
export const isMiaResumeOpening=(text:string)=>/^Hola(?: [^\n]+)?, vi que venías hablando con /.test(text)&&text.endsWith('¿Seguimos por ahí?');

// Idempotent migration: initialize only conversations without an ownership decision.
export const MIA_ACTIVATION_BACKFILL=`
UPDATE crm_whatsapp_conversations c SET ai_enabled=FALSE,ai_assist_assigned=FALSE,
 mia_activation=jsonb_build_object('mode',CASE WHEN h.last_human<(r.value::jsonb->>'activatedAt')::timestamptz THEN 'legacy_human' ELSE 'human' END,'humanAt',h.last_human),updated_at=NOW()
FROM (SELECT conversation_id,max(created_at) AS last_human FROM crm_whatsapp_messages WHERE direction='outbound' AND sender_type='agent' AND status NOT IN ('failed','error') GROUP BY conversation_id) h,
 crm_whatsapp_agent_settings r
WHERE c.id=h.conversation_id AND c.channel='whatsapp' AND NOT(c.mia_activation ? 'mode')
 AND r.key='mia-runtime-v2' AND r.value::jsonb->>'audience'='all'
 AND c.id::text<>COALESCE(r.value::jsonb->>'testConversationId','');`;
