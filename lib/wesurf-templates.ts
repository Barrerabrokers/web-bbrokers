import {personalize} from './broadcast-policy';
type Spec={key:string;text:string};
function bodyFor(named:boolean,spec?:Spec){
 const value=named?'{{1}}':'';
 return spec?personalize(spec.text,value):caption(value);
}
function keyFor(named:boolean,spec?:Spec){
 return (spec?.key||'wesurf_inauguracion_17_dic')+(named?'':'_sin_nombre');
}
import {getSharedDatabase,releaseSharedDatabase} from '@/lib/database-pool';
import {firstContactWhatsAppPhoneId} from '@/lib/whatsapp-inbox-scope';
import {getWhatsAppChannelCredentials} from '@/lib/whatsapp-credentials';
import {validateCampaignImage} from '@/lib/campaign-message-image';
import {deadline,caption} from '@/lib/wesurf-event';
import {audience} from '@/lib/wesurf-store';

export function templateStatus(templates:any[],name:string,named:boolean,spec?:Spec){
 const rows=templates.filter(t=>t.name===name);
 const label='Plantilla '+name+' · ';
 const matches=(t:any)=>Array.isArray(t.components)&&t.components.length===2&&
  t.components.some((c:any)=>c.type==='HEADER'&&c.format==='IMAGE')&&
  t.components.some((c:any)=>c.type==='BODY'&&c.text===bodyFor(named,spec));
 const template=rows.find(t=>t.status==='APPROVED'&&matches(t));
 if(template)return {present:true,template,message:label+'aprobada con imagen y texto exacto.'};
 const row=rows.find(t=>t.language==='es_AR');
 if(!row)return {present:false,message:label+'sin registro en español de Argentina. Usá Consultar o solicitar aprobación a Meta.'};
 if(row.status==='APPROVED')return {present:true,message:label+'aprobada pero la imagen o el texto no coinciden con la invitación.'};
 const status:Record<string,string>={PENDING:'en revisión por Meta',REJECTED:'rechazada por Meta',PAUSED:'pausada por Meta',DISABLED:'deshabilitada por Meta'};
 return {present:true,message:label+(status[row.status]||row.status)};
}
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
export async function submitTemplates(url:string,anonymous:boolean,allowCreate=true,spec?:Spec){

 const {getWhatsAppAppId}=await import('@/lib/meta-app-config');
 const info=await validateCampaignImage(url);
 const result:string[]=[];
 for(const named of anonymous?[true,false]:[true]){
  const name=keyFor(named,spec);
  const {endpoint,headers,management:token,templates,channelInfo:{base}}=await lookupTemplate(name);
  const check=templateStatus(templates,name,named,spec);
  if(check.present||!allowCreate){result.push(check.message);continue;}
  const media=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000)});
  const bytes=await media.arrayBuffer();
  if(!media.ok||bytes.byteLength!==info.size)throw Error('La imagen cambió. Volvé a cargarla.');
  const session=await fetch(base+getWhatsAppAppId()+'/uploads?file_length='+info.size+'&file_type='+encodeURIComponent(info.mimeType),{method:'POST',headers,signal:AbortSignal.timeout(10000)});
  const upload=await session.json();
  if(!session.ok||!upload.id?.startsWith('upload:'))throw Error('Meta no autorizó la carga de la invitación.');
  const file=await fetch(base+upload.id,{method:'POST',headers:{Authorization:'OAuth '+token,file_offset:'0','Content-Type':'application/octet-stream'},body:bytes,signal:AbortSignal.timeout(15000)});
  const handle=await file.json();
  if(!file.ok||!handle.h)throw Error('Meta no aceptó la imagen de ejemplo.');
  const components=[{type:'HEADER',format:'IMAGE',example:{header_handle:[handle.h]}},{type:'BODY',text:bodyFor(named,spec),...(named&&(!spec||spec.text.includes('{{nombre}}'))?{example:{body_text:[['María González']]}}:{})}];
  const created=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify({name,language:'es_AR',category:'MARKETING',components}),signal:AbortSignal.timeout(15000)});
  const response=await created.json();
  if(!created.ok)throw Error('Meta rechazó la solicitud de plantilla. Código '+String(response.error?.code||'desconocido'));
  result.push(name+' · '+(response.status==='PENDING'?'en revisión por Meta':response.status));
 }
 return result;
}
export async function approved(name:string,spec?:Spec){

 const templateName=keyFor(!!name||!!spec&&!spec.text.includes('{{nombre}}'),spec);
 const {templates,channelInfo:{base,headers,version,token}}=await lookupTemplate(templateName);
 const {template,message}=templateStatus(templates,templateName,!!name,spec);
 if(!template)throw Error(message);
 return {base,headers,version,token,template};
}

// Only an explicitly queued template check may run. This never dispatches invitations.
export async function syncWeSurfTemplate(){
 if(Date.now()>=deadline)return;
 const sql=getSharedDatabase();
 try{
  const [job]=await sql`UPDATE crm_wesurf_17 SET reason='sync:running' WHERE phone='config' AND image IS NOT NULL AND reason='sync:requested' RETURNING image`;
  if(!job)return;
  let reason:string;
  try{
   const leads=await audience(sql);
   reason=(await submitTemplates(job.image,leads.some((r:any)=>!r.name.trim()))).join(' · ');
  }catch(e){
   reason=e instanceof Error&&/^(Meta |Falta |No se pudo consultar Meta|No se encontró una cuenta)/.test(e.message)?e.message:'No se pudo completar la consulta de plantilla.';
  }
  await sql`UPDATE crm_wesurf_17 SET reason=${reason} WHERE phone='config' AND image=${job.image} AND reason='sync:running'`;
 }finally{await releaseSharedDatabase(sql);}
}

export async function syncBroadcastTemplate(){
 const sql=getSharedDatabase();
 try{
  const [ready]=await sql`SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='crm_broadcasts' AND column_name='template_status') AS ok`;
  if(!ready.ok)return;
  const [job]=await sql`UPDATE crm_broadcasts SET template_status='Consultando a Meta' WHERE id=(SELECT id FROM crm_broadcasts WHERE template_status='Solicitud pendiente' ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id,image,body`;
  if(!job)return;
  let status:string;
  try{
   const {broadcastTemplate}=await import('./broadcast-policy');
   const [missing]=await sql`SELECT EXISTS(SELECT 1 FROM crm_broadcast_recipients r JOIN crm_leads l ON l.id=r.lead_id WHERE r.campaign=${job.id} AND trim(concat_ws(' ',nullif(trim(l.first_name),'-'),nullif(trim(l.last_name),'-')))='') AS anonymous`;
   status=(await submitTemplates(job.image,job.body.includes('{{nombre}}')&&missing.anonymous,true,broadcastTemplate(job.id,job.body))).join(' · ');
  }catch(e){
   status=e instanceof Error&&/^(Meta |Falta |No se pudo consultar Meta|No se encontró una cuenta)/.test(e.message)?e.message:'No se pudo consultar la plantilla. Volvé a consultar a Meta.';
  }
  await sql`UPDATE crm_broadcasts SET template_status=${status} WHERE id=${job.id} AND template_status='Consultando a Meta'`;
 }finally{await releaseSharedDatabase(sql);}
}
