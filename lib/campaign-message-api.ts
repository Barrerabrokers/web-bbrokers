import {validateNodes} from './mia/flows/guiado-2-opciones';
import { getActiveMetaMessageCampaigns } from '@/lib/meta-ads';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { z } from 'zod';
import { ensureCampaignMessagesSchema } from '@/lib/campaign-messages';
import { validateCampaignImage } from '@/lib/campaign-message-image';
import { CAMPAIGN_VARIABLES } from '@/lib/campaign-message-policy';
import { getSharedDatabase, releaseSharedDatabase } from '@/lib/database-pool';
export async function campaignAdmin(request:NextRequest) {
  const session=await getServerSession(authOptions);
  if(!session || session.user.role!=='admin')throw new Error('Acceso exclusivo para administradores.');
  if(request.method!=='GET' && request.headers.get('origin')!==request.nextUrl.origin)throw new Error('Origen no autorizado.');
  return session.user.id;
}
export const campaignSchema=z.object({nodos:z.string().max(40000).nullable().optional(),guiado:z.boolean().nullable().optional(),pool_guiado:z.string().max(3000).nullable().optional(),campaign_id:z.string().trim().min(1).max(200),campaign_nombre:z.string().trim().min(1).max(200),desarrollo:z.string().uuid(),imagen_url:z.string().url().max(2048).nullable(),texto:z.string().trim().min(1).max(8000).refine(t=>[...t.matchAll(/\{\{(.*?)\}\}/g)].every(m=>(CAMPAIGN_VARIABLES as readonly string[]).includes(m[1].trim())), 'Variable desconocida.'),activo:z.boolean().default(true)}).strict();
export function campaignError(error:unknown) {
  const message=error instanceof z.ZodError?'Revisá los campos: '+error.errors.map(e=>e.path.join('.')+': '+e.message).join('; '):error instanceof Error?error.message:'No se pudo guardar el mensaje.';
  const code=(error as any)?.code;
  return NextResponse.json({error:code==='23505'?'Ya existe un mensaje para esta campaña. Editá el existente.':code==='23503'?'El desarrollo seleccionado no existe.':message},{status:/Acceso exclusivo|Origen no/.test(message)?403:400});
}
export async function saveCampaign(request:NextRequest,id?:string) {
  try {
    const actor=await campaignAdmin(request), data=campaignSchema.parse(await request.json());
    if(data.guiado||data.nodos){
     if(!data.nodos||!data.pool_guiado)throw Error('Completá los nodos y el pool.')
     validateNodes(JSON.parse(data.nodos))
    }
    if(id&&!z.string().uuid().safeParse(id).success)throw new Error('Identificador inválido.');
    const active=await getActiveMetaMessageCampaigns();
    if(!active.some(c=>c.id===data.campaign_id))throw new Error('Seleccioná una campaña activa en Meta.');
    if(data.imagen_url)await validateCampaignImage(data.imagen_url);
    await ensureCampaignMessagesSchema(); const sql=getSharedDatabase();
    try {
      if(data.pool_guiado){
        const names=data.pool_guiado.split('|');
        const available=await sql`SELECT name FROM developments`;
        if(names.some(name=>!available.some(d=>d.name===name)))throw Error('Revisá los desarrollos del flujo.');
      }
      const values={...data,updated_by:actor,updated_at:new Date()};
      const rows=id?await sql`UPDATE crm_campaign_messages SET ${sql(values)} WHERE id=${id} RETURNING *`:await sql`INSERT INTO crm_campaign_messages ${sql(values)} RETURNING *`;
      if(!rows.length)return NextResponse.json({error:'Mensaje no encontrado.'},{status:404});
      return NextResponse.json(rows[0],{status:id?200:201});
    } finally {await releaseSharedDatabase(sql);}
  } catch(error) {return campaignError(error);}
}

export async function deleteCampaign(request:NextRequest,id:string) {
 try {
  await campaignAdmin(request);
  if(!z.string().uuid().safeParse(id).success)throw new Error('Identificador inválido.');
  await ensureCampaignMessagesSchema();const sql=getSharedDatabase();
  try {
   const rows=await sql`DELETE FROM crm_campaign_messages WHERE id=${id} RETURNING id`;
   if(!rows.length)return NextResponse.json({error:'Mensaje no encontrado.'},{status:404});
   // Keep storage objects referenced by messages already sent to customers.
   return NextResponse.json({deleted:true,id:rows[0].id});
  }finally{await releaseSharedDatabase(sql);}
 }catch(error){return campaignError(error);}
}
