import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {campaignAdmin,campaignError} from '@/lib/campaign-message-api';
import {getSharedDatabase,releaseSharedDatabase} from '@/lib/database-pool';
import {validateCampaignImage} from '@/lib/campaign-message-image';
import {candidates,catalog,ensureBroadcasts} from '@/lib/broadcast-store';
import {personalize,broadcastTemplate} from '@/lib/broadcast-policy';
import {submitTemplates} from '@/lib/wesurf-templates';
import {dispatch} from '@/lib/broadcast-dispatch';
export const maxDuration=180;
const uuid=z.string().uuid();
const input=z.discriminatedUnion('action',[
 z.object({action:z.literal('count'),development:uuid}),
 z.object({action:z.literal('create'),id:uuid,title:z.string().trim().min(1).max(150),development:uuid,image:z.string().url(),text:z.string().trim().min(1).max(1024)}),
 z.object({action:z.enum(['templates','send','retry']),id:uuid,after:z.string().regex(/^\d{0,15}$/).default('')})
]);
async function handle(req:NextRequest){
 const sql=getSharedDatabase();
 try{
  const actor=await campaignAdmin(req);
  await ensureBroadcasts(sql);
  const notices=new Set<string>();
  let next='',resume:string|null=null;
  if(req.method==='POST'){
   const data=input.parse(await req.json());
   if(data.action==='count')return NextResponse.json({count:(await candidates(sql,data.development)).length});
   if(data.action==='create'){
    if(/[{}]/.test(data.text.replace('{{nombre}}',''))||!personalize(data.text,''))throw Error('Usá solo {{nombre}} una vez y agregá un mensaje.');
    await validateCampaignImage(data.image);
    await sql.begin(async tx=>{
     const rows=await candidates(tx,data.development);
     if(!rows.length)throw Error('No hay teléfonos válidos en este desarrollo.');
     if(rows.some((r:any)=>Array.from(personalize(data.text,r.name)).length>1024))throw Error('Acortá el texto para que entre el nombre completo.');
     const created=await tx`INSERT INTO crm_broadcasts(id,development,title,image,body,actor) VALUES(${data.id},${data.development},${data.title},${data.image},${data.text},${actor}) ON CONFLICT DO NOTHING RETURNING id`;
     if(created.length)await tx`INSERT INTO crm_broadcast_recipients ${tx(rows.map((r:any)=>({campaign:data.id,lead_id:r.id,phone:r.number})))}`;
    });
   }else{
    const [c]=await sql`SELECT id,development,body AS text,image FROM crm_broadcasts WHERE id=${data.id}`;
    if(!c)throw Error('Campaña inexistente.');
    const leads=await candidates(sql,c.development);
    if(data.action==='templates'){
     const [claim]=await sql`UPDATE crm_broadcasts SET template_status='Consultando a Meta' WHERE id=${c.id} AND template_status IS DISTINCT FROM 'Consultando a Meta' RETURNING id`;
     if(!claim)throw Error('La consulta ya está en curso. Actualizá en unos segundos.');
     try{
     const anonymous=c.text.includes('{{nombre}}')&&leads.some((r:any)=>!r.name.trim());
     for(const msg of await submitTemplates(c.image,anonymous,true,broadcastTemplate(c.id,c.text)))notices.add(msg);
     await sql`UPDATE crm_broadcasts SET template_status=${[...notices].join(' · ')} WHERE id=${c.id}`;
     }catch(e){
      await sql`UPDATE crm_broadcasts SET template_status='No se pudo consultar la plantilla. Volvé a consultar a Meta.' WHERE id=${c.id}`;
      throw e;
     }
    }else{
     const retry=data.action==='retry';
     const jobs=await sql`SELECT lead_id,phone FROM crm_broadcast_recipients WHERE campaign=${c.id} AND state=${retry?'failed':'pending'} AND phone>${data.after} ORDER BY phone LIMIT 6`;
     const started=Date.now();
     const approvals=new Map();
     let cursor=data.after;
     for(const job of jobs.slice(0,5)){
      const r=leads.find((l:any)=>l.id===job.lead_id&&l.number===job.phone);
      if(!r){
       await sql`UPDATE crm_broadcast_recipients SET state='excluded' WHERE campaign=${c.id} AND phone=${job.phone} AND state IN ('pending','failed')`;
      }else{
       try{
        const content=personalize(c.text,r.name);
        if(Array.from(content).length>1024)throw Error('Texto demasiado largo.');
        const issue=await dispatch(sql,{...r,content},c.image,actor,retry,{id:c.id,text:c.text,development:c.development,approvals});
        if(issue)notices.add(issue);
        if(issue?.startsWith('MIA está pausada'))break;
       }catch(e){
        const message=e instanceof Error?e.message:'';
        notices.add(/^(Plantilla |Meta |Revisá |No se pudo consultar Meta|Falta |Texto demasiado)/.test(message)?message:'Revisá el teléfono y la conexión de WhatsApp.');
        if(!retry&&message.startsWith('No se pudo consultar Meta'))resume=cursor;
        if(/^(Plantilla |Falta |No se encontró |No se pudo consultar Meta|Revisá el resultado)/.test(message))break;
       }
      }
      cursor=job.phone;
      if(Date.now()-started>90000||job===jobs[4]){if(job!==jobs.at(-1))next=job.phone;break;}
     }
    }
   }
  }
  return NextResponse.json({...await catalog(sql),notices:[...notices],next,resume},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return campaignError(e);}finally{await releaseSharedDatabase(sql);}
}
export const GET=handle,POST=handle;
