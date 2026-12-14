import {NextRequest,NextResponse} from 'next/server';
import {campaignAdmin,campaignError} from '@/lib/campaign-message-api';
import {getSharedDatabase,releaseSharedDatabase} from '@/lib/database-pool';
import {schema,audience} from '@/lib/wesurf-store';
import {deadline} from '@/lib/wesurf-event';
import {validateCampaignImage} from '@/lib/campaign-message-image';
export const maxDuration=120;
import {submitTemplates} from '@/lib/wesurf-templates';
import {dispatch} from '@/lib/broadcast-dispatch';
async function handle(req:NextRequest){
 const sql=getSharedDatabase();
 try{
  const actor=await campaignAdmin(req);
  await schema(sql);
  const body=req.method==='GET'?{}:await req.json();
  if(body.action==='image'){
   await validateCampaignImage(body.url);
   await sql`UPDATE crm_wesurf_17 SET reason=null,image=${body.url} WHERE phone='config'`;
  }
  const [config]=await sql`SELECT image,reason FROM crm_wesurf_17 WHERE phone='config'`;
  const leads=await audience(sql);
  const issues=new Set<string>();
  if(!body.action&&config.reason&&!config.reason.startsWith('sync:'))issues.add(config.reason);
  if(body.action==='templates'){
   if(!config.image||Date.now()>=deadline)throw Error('Falta la invitación o terminó el evento.');
   for(const status of await submitTemplates(config.image,leads.some((r:any)=>!r.name.trim())))issues.add(status);
   await sql`UPDATE crm_wesurf_17 SET reason=${[...issues].join(' · ')} WHERE phone='config' AND image=${config.image}`;
  }
  if(['send','retry'].includes(body.action)){
   if(!config.image||Date.now()>=deadline)throw Error('Falta la invitación o terminó el evento.');
   for(const r of leads){
    if(body.action==='send')await sql`INSERT INTO crm_wesurf_17(phone,lead_id,state) VALUES(${r.number},${r.id},'pending') ON CONFLICT DO NOTHING`;
    const [job]=await sql`SELECT state FROM crm_wesurf_17 WHERE phone=${r.number} AND lead_id=${r.id}`;
    if(job?.state!==(body.action==='retry'?'failed':'pending'))continue;
    try{const issue=await dispatch(sql,r,config.image,actor,body.action==='retry');if(issue)issues.add(issue);}
    catch(e){issues.add(e instanceof Error&&/^(Falta |Revisá |Plantilla |Meta |No se pudo consultar Meta)/.test(e.message)?e.message:'Revisá el teléfono o la conexión de WhatsApp.');}
   }
  }
  const jobs=await sql`SELECT phone,lead_id,state FROM crm_wesurf_17 WHERE phone<>'config'`;
  const count=(state:string)=>jobs.filter(j=>j.state===state).length;
  const pending=leads.filter((r:any)=>!jobs.some(j=>(j.phone===r.number||j.lead_id===r.id)&&j.state!=='pending')).length;
  return NextResponse.json({image:config.image,sent:count('sent'),failed:count('failed'),pending,review:count('review')+count('sending'),issues:[...issues]},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return campaignError(e);}finally{await releaseSharedDatabase(sql);}
}
export const GET=handle,POST=handle;
