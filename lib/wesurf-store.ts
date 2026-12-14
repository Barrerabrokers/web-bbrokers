import {caption,phone,title,deadline,classify} from './wesurf-event';
import {getSharedDatabase,releaseSharedDatabase} from './database-pool';
import {firstContactWhatsAppPhoneId} from './whatsapp-inbox-scope';
export async function schema(sql:any){
 await sql`CREATE TABLE IF NOT EXISTS crm_wesurf_17 (phone text primary key,lead_id uuid unique, state text not null, image text, provider text unique, sent_at timestamptz, attendance text, quantity int, reason text, conversation_id text, last_turn text, reply text)`;
 await sql`ALTER TABLE crm_wesurf_17 ENABLE ROW LEVEL SECURITY`;
 await sql`INSERT INTO crm_wesurf_17(phone,state) VALUES('config','draft') ON CONFLICT DO NOTHING`;
}
export async function audience(sql:any){
 const rows=await sql`SELECT l.id,l.phone,l.country_code,l.assigned_agent_id,concat_ws(' ',nullif(trim(l.first_name),'-'),nullif(trim(l.last_name),'-')) AS name
 FROM crm_leads l LEFT JOIN developments d ON l.development_id=d.id
 WHERE lower(trim(CASE WHEN l.development_id IS NULL THEN l.development_name_text ELSE d.name END)) IN ('wesurf','wesurf recoleta')
 AND coalesce(l.meta_properties->'wesurf_17'->>'estado','') <> 'invitación WeSurf enviada'
 AND NOT EXISTS(SELECT 1 FROM crm_whatsapp_messages m JOIN crm_whatsapp_conversations c ON c.id=m.conversation_id WHERE c.lead_id=l.id AND m.direction='outbound' AND m.status NOT IN ('failed','error') AND m.content LIKE '%qU8UWBq31BrzFjTu7%')
 ORDER BY l.created_at,l.id`;
 const seen=new Set<string>();
 return rows.flatMap((r:any)=>{
  const number=phone(r.phone,r.country_code);
  if(!number||seen.has(number))return [];
  seen.add(number);return [{...r,number,content:caption(r.name)}];
 });
}
export async function syncLead(sql:any,number:string){
 await sql`UPDATE crm_leads l SET meta_properties=coalesce(l.meta_properties,'{}'::jsonb)||jsonb_build_object('wesurf_17',jsonb_build_object('campaña',${title}::text,'fecha',w.sent_at,'estado',CASE WHEN w.state='sent' THEN 'invitación WeSurf enviada' ELSE 'fallida' END,'asistencia',w.attendance,'cantidad',w.quantity)) FROM crm_wesurf_17 w WHERE w.phone=${number} AND l.id=w.lead_id`;
}
export async function eventReply(id:string,turn:string,text:string):Promise<string|null|undefined>{
 if(Date.now()>=deadline)return;
 const sql=getSharedDatabase();
 try{
  const [exists]=await sql`SELECT to_regclass('public.crm_wesurf_17') IS NOT NULL ready`;
  if(!exists.ready)return;
  const [row]=await sql`SELECT w.* FROM crm_wesurf_17 w JOIN crm_whatsapp_conversations c ON c.id::text=w.conversation_id AND c.lead_id=w.lead_id
  WHERE w.conversation_id=${id} AND w.state='sent' AND c.business_phone_number_id=${firstContactWhatsAppPhoneId()} AND c.ai_enabled AND c.status='open'
  AND ${turn}=(SELECT m.id::text FROM crm_whatsapp_messages m WHERE m.conversation_id=c.id AND m.direction='inbound' AND m.created_at>=w.sent_at ORDER BY m.created_at DESC,m.id DESC LIMIT 1)`;
  if(!row)return;
  if(row.last_turn===turn)return row.reply;
  const action=classify(text,row.attendance==='confirmada'&&row.quantity==null);
  if(action.kind==='inventory'){
   try{
    const {loadMiaSequenceInventory}=await import('./mia-inventory');
    const {getMiaSources}=await import('./whatsapp-agent-settings');
    const units=await loadMiaSequenceInventory(await getMiaSources(),{neighborhoods:[]});
    const unit=units.find(u=>/^we\s*surf( recoleta)?$/i.test(u.project.trim())&&u.price>0);
    if(unit)return 'WeSurf Recoleta · UF '+unit.unit+' · '+unit.currency+' '+unit.price.toLocaleString('es-AR')+'. ¿Querés más detalles de esta unidad?';
   }catch{console.error('wesurf-inventory-unavailable');}
   return 'No tengo la disponibilidad actualizada de WeSurf Recoleta. ¿Querés que la confirme un asesor?';
  }
  if(action.kind==='other')return row.attendance==='pausada'||row.attendance==='no asiste'?null:undefined;
  const attendance=action.kind==='pause'?'pausada':action.kind==='decline'?'no asiste':'confirmada';
  const quantity=action.kind==='confirm'?action.count??row.quantity:null;
  const reply=action.kind==='pause'?null:action.kind==='decline'?'Gracias por avisarnos.':quantity==null?'¿Con cuántas personas venís?':'¡Gracias por confirmar!';
  return await sql.begin(async tx=>{
   const changed=await tx`UPDATE crm_wesurf_17 SET attendance=${attendance},quantity=${quantity},last_turn=${turn},reply=${reply} WHERE phone=${row.phone} AND last_turn IS NOT DISTINCT FROM ${row.last_turn} RETURNING phone`;
   if(!changed.length)return null;
   await syncLead(tx,row.phone);
   return reply;
  });
 }finally{await releaseSharedDatabase(sql);}
}
